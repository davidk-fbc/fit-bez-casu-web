// Run with: npx tsx --test lib/purchases/purchase-measurement.test.ts
//
// Měření zaplacených objednávek je jediná část webu, kde se chyba projeví
// jako vymyšlené tržby nebo jako nákup, který se nikdy nestal. Testy níž
// jsou proto psané podle toho, co se MUSÍ stát, a hlavně podle toho, co se
// NESMÍ: nezaplacená objednávka, zrušená platba, cizí webhook, jiný
// produkt, jiná částka, testovací objednávka, dvakrát doručený webhook, dvě
// doručení současně, výpadek cílového systému a chybějící souhlas.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";

import {
  isValidWebhookToken,
  resolveEventTime,
  verifySimpleShopPaidEvent,
  type VerifiedPayment,
} from "./verify-payment";
import { parseSimpleShopDocument, parseWhoBoughtCsv, parseCsvLine } from "./simpleshop-client";
import { findProductRuleByExternalProductId, findProductRuleByKey, PRODUCT_RULES } from "./products";
import { buildGa4PurchasePayload } from "./ga4";
import { buildMetaPurchasePayload } from "./meta";
import { buildMetaEventId, dispatchConversion } from "./dispatch";
import { handleSimpleShopPaidWebhook } from "./webhook-handler";
import {
  handleCheckoutAttributionOrder,
  handleCheckoutAttributionStart,
  readCheckoutIdFromCookies,
  CHECKOUT_COOKIE_NAME,
} from "./attribution-handler";
import {
  collectCheckoutIdentifiers,
  parseGaClientId,
  parseGaSessionId,
  gaSessionCookieName,
  readCookie,
} from "./browser-identifiers";
import type { PurchaseConfig } from "./config";
import { GA4_MEASUREMENT_ID, META_PIXEL_ID } from "./measurement-ids";
import type { AttributionRow, Channel, ChannelStatus, PurchaseStore } from "./store";

// ---------------------------------------------------------------------
// Pomůcky

const TOKEN = "t0k3n-pro-webhook-dost-dlouhy";
const EXTERNAL_PRODUCT_ID = "558899";

const CONFIG: PurchaseConfig = {
  simpleShop: {
    apiBaseUrl: "https://api.simpleshop.cz/2.0",
    apiLogin: "ucet@example.com",
    apiKey: "apikey",
    webhookToken: TOKEN,
  },
  store: { url: "https://store.example.com", serviceRoleKey: "service" },
  ga4: { measurementId: GA4_MEASUREMENT_ID, apiSecret: "secret" },
  meta: { pixelId: META_PIXEL_ID, accessToken: "token", testEventCode: null },
};

/** Prostředí, ve kterém je ID produktu ověřené a nastavené. */
const ENV: NodeJS.ProcessEnv = { NODE_ENV: "test", SIMPLESHOP_PRODUCT_VANOCNI_KUCHARKA_ID: EXTERNAL_PRODUCT_ID };

/** Prostředí, ve kterém ID produktu nastavené není. */
const ENV_WITHOUT_PRODUCT: NodeJS.ProcessEnv = { NODE_ENV: "test" };

/** Zaplacený doklad, jak ho vrací GET /invoice/{id}/. */
function paidDocument(overrides: Record<string, unknown> = {}) {
  return {
    id: 777,
    number: "20260042",
    type: 512,
    // 1 = obsahuje DPH, 2 = uhrazeno
    flags: 3,
    storno: false,
    total: "197.00",
    currency: "CZK",
    date_paid: "2026-12-03",
    date_created: "2026-12-03",
    order_number: "",
    test_mode: false,
    mail_to: ["kupujici@example.com"],
    ...overrides,
  };
}

function whoBoughtCsv(rows: string[] = ['1;ks;"Vánoční kuchařka";197;kupujici@example.com;;777;20260042;Uhrazeno;197;CZK;Karta;;;2026-12-03;2026-12-03;;']) {
  const header =
    'Počet;Jednotka;Položka;"Cena položky celkem";E-mail;Telefon;"ID dokladu";"Číslo dokladu";Stav;"Celková cena nákupu";Měna;"Platební metoda";"Slevový kupón";Faktura;Vytvořeno;Uhrazeno;Poznámka;"Odkud mě znáš (vlastní pole)"';
  return [header, ...rows].join("\n");
}

type FakeConversion = Record<string, unknown> & {
  document_id: number;
  ga4_status: ChannelStatus;
  meta_status: ChannelStatus;
};

function createFakeStore() {
  const attributions = new Map<string, AttributionRow>();
  const conversions = new Map<number, FakeConversion>();
  const deliveries: Array<Record<string, unknown>> = [];

  const store = {
    attributions,
    conversions,
    deliveries,

    async createAttribution(row: AttributionRow) {
      attributions.set(row.checkout_id, { ...row });
    },

    async linkDocument(
      checkoutId: string,
      documentId: number,
      reported: { orderUuid: string | null; value: number | null; currency: string | null } = {
        orderUuid: null,
        value: null,
        currency: null,
      },
    ) {
      const row = attributions.get(checkoutId);
      if (!row) return "conflict" as const;
      for (const [key, other] of attributions) {
        if (key !== checkoutId && other.document_id === documentId) return "conflict" as const;
      }
      if (row.document_id === documentId) return "already_linked" as const;
      if (row.document_id !== null) return "conflict" as const;
      row.document_id = documentId;
      row.document_linked_at = new Date().toISOString();
      row.simpleshop_order_uuid = reported.orderUuid;
      row.reported_value = reported.value;
      row.reported_currency = reported.currency;
      return "linked" as const;
    },

    async findAttributionByDocument(documentId: number) {
      for (const row of attributions.values()) if (row.document_id === documentId) return row;
      return null;
    },

    // Primární klíč v databázi: druhý insert pro tentýž doklad neprojde.
    async claimConversionEvent(row: FakeConversion) {
      if (conversions.has(row.document_id)) return { created: false };
      conversions.set(row.document_id, { ...row, ga4_attempts: 0, meta_attempts: 0 });
      return { created: true };
    },

    async findConversionEvent(documentId: number) {
      return (conversions.get(documentId) ?? null) as never;
    },

    async releaseStaleClaims(channel: Channel, olderThan: Date) {
      for (const row of conversions.values()) {
        const claimedAt = row[`${channel}_claimed_at`];
        if (row[`${channel}_status`] !== "sending") continue;
        if (typeof claimedAt === "string" && new Date(claimedAt) < olderThan) {
          row[`${channel}_status`] = "pending";
        }
      }
    },

    // Podmíněný UPDATE: zabrat se dá jen z pending/failed.
    async claimChannel(documentId: number, channel: Channel) {
      const row = conversions.get(documentId);
      if (!row) return false;
      const status = row[`${channel}_status`];
      if (status !== "pending" && status !== "failed") return false;
      row[`${channel}_status`] = "sending";
      row[`${channel}_claimed_at`] = new Date().toISOString();
      return true;
    },

    async completeChannel(documentId: number, channel: Channel, status: ChannelStatus, error: string | null = null) {
      const row = conversions.get(documentId);
      if (!row) return;
      row[`${channel}_status`] = status;
      row[`${channel}_error`] = error;
      if (status === "sent") row[`${channel}_sent_at`] = new Date().toISOString();
    },

    async bumpAttempts(documentId: number, channel: Channel, attempts: number) {
      const row = conversions.get(documentId);
      if (row) row[`${channel}_attempts`] = attempts;
    },

    async completeAttributionLink(documentId: number, checkoutId: string) {
      const row = conversions.get(documentId);
      if (row && row.attribution_checkout_id === null) row.attribution_checkout_id = checkoutId;
    },

    async logDelivery(entry: Record<string, unknown>) {
      deliveries.push(entry);
    },
  };

  return store as typeof store & PurchaseStore;
}

type SentGa4 = { clientId: string; sessionId: string | null; transactionId: string; value: number };
type SentMeta = { eventId: string; email: string | null; fbp: string | null; value: number; testCode: string | null };

function createWebhookHarness(options: {
  document?: Record<string, unknown> | null;
  csv?: string | null;
  ga4?: () => Promise<{ ok: boolean; status: number; error?: string }>;
  meta?: () => Promise<{ ok: boolean; status: number; error?: string }>;
  env?: NodeJS.ProcessEnv;
} = {}) {
  const store = createFakeStore();
  const ga4Sent: SentGa4[] = [];
  const metaSent: SentMeta[] = [];

  const verify: typeof verifySimpleShopPaidEvent = (input, config, env) =>
    verifySimpleShopPaidEvent(input, config, env, {
      fetchDocument: async () => {
        const raw = options.document === undefined ? paidDocument() : options.document;
        return raw === null ? null : parseSimpleShopDocument(raw);
      },
      fetchWhoBoughtCsv: async () => (options.csv === undefined ? whoBoughtCsv() : options.csv),
    });

  const dispatchDependencies = {
    sendGa4: (async (input: Parameters<Parameters<typeof dispatchConversion>[2]["sendGa4"] & object>[0]) => {
      ga4Sent.push({
        clientId: input.clientId,
        sessionId: input.sessionId,
        transactionId: input.transactionId,
        value: input.value,
      });
      return (options.ga4 ? await options.ga4() : { ok: true, status: 204 }) as never;
    }) as never,
    sendMeta: (async (
      input: { eventId: string; email: string | null; fbp: string | null; value: number },
      metaConfig: { testEventCode: string | null },
    ) => {
      metaSent.push({
        eventId: input.eventId,
        email: input.email,
        fbp: input.fbp,
        value: input.value,
        testCode: metaConfig.testEventCode,
      });
      return (options.meta ? await options.meta() : { ok: true, status: 200, eventsReceived: 1 }) as never;
    }) as never,
  };

  async function call(query: Record<string, string> = {}) {
    const params = new URLSearchParams({ token: TOKEN, id: "777", id_product: EXTERNAL_PRODUCT_ID, ...query });
    const request = new Request(`https://web.fitbezcasu.cz/api/webhooks/simpleshop/vanocni-kucharka?${params}`);
    return handleSimpleShopPaidWebhook(request, "vanocni-kucharka", {
      config: CONFIG,
      store,
      verify,
      dispatchDependencies,
      env: options.env ?? ENV,
    });
  }

  return { store, ga4Sent, metaSent, call };
}

/** Nákupní proces s plným souhlasem, už spojený s dokladem 777. */
function attributionFor(store: ReturnType<typeof createFakeStore>, overrides: Partial<AttributionRow> = {}) {
  const row: AttributionRow = {
    checkout_id: "a".repeat(32),
    product_key: "vanocni-kucharka",
    ga_client_id: "1796338011.1796338011",
    ga_session_id: "1796338011",
    fbp: "fb.1.1796338011000.1116263150",
    fbc: null,
    utm_source: "facebook",
    utm_medium: "paid",
    utm_campaign: "vanoce",
    utm_content: null,
    utm_term: null,
    referrer: "https://www.facebook.com/",
    landing_path: "/kucharky/vanocni-kucharka",
    consent_analytics: true,
    consent_marketing: true,
    consent_recorded_at: "2026-12-03T10:00:00.000Z",
    client_user_agent: "Mozilla/5.0",
    client_ip: "203.0.113.9",
    simpleshop_order_uuid: null,
    reported_value: null,
    reported_currency: null,
    document_id: 777,
    document_linked_at: "2026-12-03T10:05:00.000Z",
    ...overrides,
  };
  store.attributions.set(row.checkout_id, row);
  return row;
}

/** Konverze v úložišti ve stavu, v jakém ji webhook zakládá. */
async function pendingConversion(store: ReturnType<typeof createFakeStore>, payment: VerifiedPayment) {
  await store.claimConversionEvent({
    document_id: payment.documentId,
    transaction_id: payment.documentNumber,
    product_key: payment.productKey,
    external_product_id: payment.externalProductId,
    order_number: payment.orderNumber,
    value: payment.value,
    currency: payment.currency,
    paid_at: payment.paidAt,
    is_test: payment.isTest,
    attribution_checkout_id: null,
    ga4_status: "pending",
    meta_status: "pending",
  } as never);
}

function readSource(relativePath: string): string {
  return readFileSync(fileURLToPath(new URL(relativePath, import.meta.url)), "utf8");
}

/** Zdroják bez komentářů - pro kontroly "tohle se tam nesmí objevit". */
function code(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

// ---------------------------------------------------------------------
// 1. Autenticita webhooku

test("PURCHASE 1: bez správného tokenu se nestane nic a endpoint se neprozradí", async () => {
  assert.equal(isValidWebhookToken(TOKEN, TOKEN), true);
  assert.equal(isValidWebhookToken("jiny-token-stejne-delky-xxxxx", TOKEN), false);
  assert.equal(isValidWebhookToken("", TOKEN), false);
  assert.equal(isValidWebhookToken(null, TOKEN), false);
  // Jiná délka nesmí vyhodit výjimku (timingSafeEqual na různých délkách padá).
  assert.equal(isValidWebhookToken("kratky", TOKEN), false);

  const harness = createWebhookHarness();
  const response = await harness.call({ token: "spatny-token-stejne-dlouhy-x" });

  // 404, ne 401: podle odpovědi se nesmí dát poznat, že tu endpoint je.
  assert.equal(response.status, 404);
  assert.equal(harness.store.conversions.size, 0);
  assert.equal(harness.ga4Sent.length, 0);
  assert.equal(harness.metaSent.length, 0);
});

test("PURCHASE 2: nesmyslné ID dokladu se zastaví dřív, než se na něco zeptáme", async () => {
  let documentCalls = 0;
  const store = createFakeStore();
  const verify: typeof verifySimpleShopPaidEvent = (input, config, env) =>
    verifySimpleShopPaidEvent(input, config, env, {
      fetchDocument: async () => {
        documentCalls += 1;
        return parseSimpleShopDocument(paidDocument());
      },
      fetchWhoBoughtCsv: async () => whoBoughtCsv(),
    });

  for (const id of ["", "{id}", "abc", "12a", "-1", "1".repeat(19)]) {
    const params = new URLSearchParams({ token: TOKEN, id });
    const response = await handleSimpleShopPaidWebhook(
      new Request(`https://web.fitbezcasu.cz/api/webhooks/simpleshop/vanocni-kucharka?${params}`),
      "vanocni-kucharka",
      { config: CONFIG, store, verify, env: ENV },
    );
    const body = (await response.json()) as { error?: string };
    assert.equal(body.error, "invalid_document_id", `${id} musí být odmítnuto`);
  }

  assert.equal(documentCalls, 0, "neplatné ID nesmí způsobit ani jedno volání API");
  assert.equal(store.conversions.size, 0);
});

test("PURCHASE 3: stav platby se bere z API, ne z webhooku", async () => {
  // Query string tvrdí, že je uhrazeno a za kolik; doklad v API říká opak.
  const harness = createWebhookHarness({ document: paidDocument({ flags: 1, date_paid: "0000-00-00" }) });
  const response = await harness.call({ flags: "2", total: "197", stav: "uhrazeno" });

  const body = (await response.json()) as { error?: string };
  assert.equal(body.error, "not_paid");
  assert.equal(harness.store.conversions.size, 0);
  assert.equal(harness.ga4Sent.length, 0);
  assert.equal(harness.metaSent.length, 0);
});

// ---------------------------------------------------------------------
// 2. Co nesmí vykázat nákup

test("PURCHASE 4: nezaplacená objednávka nevykáže purchase", async () => {
  const harness = createWebhookHarness({
    document: paidDocument({ flags: 1, date_paid: "0000-00-00" }),
    csv: whoBoughtCsv(['1;ks;"Vánoční kuchařka";197;kupujici@example.com;;777;20260042;Neuhrazeno;197;CZK;Karta;;;2026-12-03;;;']),
  });
  attributionFor(harness.store);

  const response = await harness.call();
  assert.equal((await response.json()).error, "not_paid");
  assert.equal(harness.store.conversions.size, 0);
  assert.equal(harness.ga4Sent.length + harness.metaSent.length, 0);
});

test("PURCHASE 5: stornovaná a zrušená objednávka nevykáže purchase", async () => {
  for (const document of [paidDocument({ storno: true }), paidDocument({ flags: 3 | 8 })]) {
    const harness = createWebhookHarness({ document });
    attributionFor(harness.store);
    const response = await harness.call();
    assert.equal((await response.json()).error, "document_cancelled");
    assert.equal(harness.store.conversions.size, 0);
    assert.equal(harness.ga4Sent.length + harness.metaSent.length, 0);
  }
});

test("PURCHASE 6: opravný doklad je vratka, ne nákup", async () => {
  for (const type of [32, 128]) {
    const harness = createWebhookHarness({ document: paidDocument({ type }) });
    attributionFor(harness.store);
    assert.equal((await (await harness.call()).json()).error, "document_corrective");
    assert.equal(harness.store.conversions.size, 0);
  }
});

test("PURCHASE 7: webhook jiného produktu nevykáže tuhle konverzi", async () => {
  // a) {id_product} nesouhlasí s nastavením
  const mismatch = createWebhookHarness();
  assert.equal((await (await mismatch.call({ id_product: "999999" })).json()).error, "product_mismatch");
  assert.equal(mismatch.store.conversions.size, 0);

  // b) {id_product} vůbec nepřišlo, ale doklad není v exportu tohoto produktu
  const foreign = createWebhookHarness({ csv: whoBoughtCsv([]) });
  const params = new URLSearchParams({ token: TOKEN, id: "777" });
  const response = await handleSimpleShopPaidWebhook(
    new Request(`https://web.fitbezcasu.cz/api/webhooks/simpleshop/vanocni-kucharka?${params}`),
    "vanocni-kucharka",
    { config: CONFIG, store: foreign.store, verify: (i, c, e) => verifySimpleShopPaidEvent(i, c, e, {
      fetchDocument: async () => parseSimpleShopDocument(paidDocument()),
      fetchWhoBoughtCsv: async () => whoBoughtCsv([]),
    }), env: ENV },
  );
  assert.equal((await response.json()).error, "not_in_product_export");

  // c) neznámý produkt v cestě
  const unknown = createWebhookHarness();
  const unknownResponse = await handleSimpleShopPaidWebhook(
    new Request(`https://web.fitbezcasu.cz/api/webhooks/simpleshop/neco?token=${TOKEN}&id=777`),
    "neco-jineho",
    { config: CONFIG, store: unknown.store, env: ENV },
  );
  assert.equal((await unknownResponse.json()).error, "unknown_product");
});

test("PURCHASE 8: jiná částka nebo jiná měna konverzi zastaví", async () => {
  const wrongValue = createWebhookHarness({ document: paidDocument({ total: "1.00" }) });
  attributionFor(wrongValue.store);
  assert.equal((await (await wrongValue.call()).json()).error, "value_mismatch");
  assert.equal(wrongValue.ga4Sent.length, 0);

  const wrongCurrency = createWebhookHarness({ document: paidDocument({ currency: "EUR" }) });
  attributionFor(wrongCurrency.store);
  assert.equal((await (await wrongCurrency.call()).json()).error, "currency_mismatch");
  assert.equal(wrongCurrency.metaSent.length, 0);
});

test("PURCHASE 9: dokud není ID produktu nastavené, nevykáže se za něj nic", async () => {
  const harness = createWebhookHarness({ env: ENV_WITHOUT_PRODUCT });
  const response = await harness.call();
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error, "not_configured");
  assert.equal(harness.store.conversions.size, 0);
});

// ---------------------------------------------------------------------
// 3. Co nákup vykázat má

test("PURCHASE 10: ověřená platba odešle jeden purchase do GA4 i do Mety", async () => {
  const harness = createWebhookHarness();
  attributionFor(harness.store);

  const response = await harness.call();
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, repeat: false });

  const conversion = harness.store.conversions.get(777);
  assert.ok(conversion);
  // transaction_id je číslo dokladu, ne UUID, které si do své konverze dává
  // SimpleShop - to vzniká při objednání, ne při platbě.
  assert.equal(conversion.transaction_id, "20260042");
  assert.equal(conversion.value, 197);
  assert.equal(conversion.currency, "CZK");
  assert.equal(conversion.is_test, false);
  assert.equal(conversion.ga4_status, "sent");
  assert.equal(conversion.meta_status, "sent");
  assert.equal(conversion.attribution_checkout_id, "a".repeat(32));

  assert.equal(harness.ga4Sent.length, 1);
  assert.equal(harness.ga4Sent[0].clientId, "1796338011.1796338011");
  assert.equal(harness.ga4Sent[0].sessionId, "1796338011");
  assert.equal(harness.ga4Sent[0].transactionId, "20260042");
  assert.equal(harness.ga4Sent[0].value, 197);

  assert.equal(harness.metaSent.length, 1);
  assert.equal(harness.metaSent[0].eventId, "simpleshop-purchase-777");
  assert.equal(harness.metaSent[0].email, "kupujici@example.com");
  assert.equal(harness.metaSent[0].fbp, "fb.1.1796338011000.1116263150");
  // Testovací kód do ostré konverze nikdy nepatří.
  assert.equal(harness.metaSent[0].testCode, null);
});

// ---------------------------------------------------------------------
// 4. Duplicity

test("PURCHASE 11: dvakrát doručený webhook odešle konverzi jen jednou", async () => {
  const harness = createWebhookHarness();
  attributionFor(harness.store);

  const first = await harness.call();
  const second = await harness.call();
  const third = await harness.call();

  assert.deepEqual(await first.json(), { ok: true, repeat: false });
  assert.deepEqual(await second.json(), { ok: true, repeat: true });
  assert.deepEqual(await third.json(), { ok: true, repeat: true });

  assert.equal(harness.store.conversions.size, 1);
  assert.equal(harness.ga4Sent.length, 1, "GA4 purchase přesně jednou");
  assert.equal(harness.metaSent.length, 1, "Meta Purchase přesně jednou");
});

test("PURCHASE 12: dvě současná doručení téhož webhooku odešlou konverzi jednou", async () => {
  const harness = createWebhookHarness();
  attributionFor(harness.store);

  const [a, b, c] = await Promise.all([harness.call(), harness.call(), harness.call()]);
  const bodies = await Promise.all([a.json(), b.json(), c.json()]);

  assert.equal(bodies.filter((body) => body.repeat === false).length, 1, "řádku si založí jen jedno doručení");
  assert.equal(harness.store.conversions.size, 1);
  assert.equal(harness.ga4Sent.length, 1);
  assert.equal(harness.metaSent.length, 1);
});

test("PURCHASE 13: ochrana proti duplicitám je v databázi, ne v paměti procesu", async () => {
  // Totéž úložiště, nová "instance" serveru: harness se vytvoří znovu a
  // dostane tentýž store, jako by se mezitím nasadila nová verze.
  const shared = createFakeStore();
  attributionFor(shared);

  const build = () => {
    const ga4Sent: SentGa4[] = [];
    const call = () =>
      handleSimpleShopPaidWebhook(
        new Request(
          `https://web.fitbezcasu.cz/api/webhooks/simpleshop/vanocni-kucharka?token=${TOKEN}&id=777&id_product=${EXTERNAL_PRODUCT_ID}`,
        ),
        "vanocni-kucharka",
        {
          config: CONFIG,
          store: shared,
          verify: (i, c, e) =>
            verifySimpleShopPaidEvent(i, c, e, {
              fetchDocument: async () => parseSimpleShopDocument(paidDocument()),
              fetchWhoBoughtCsv: async () => whoBoughtCsv(),
            }),
          dispatchDependencies: {
            sendGa4: (async (input: { clientId: string; transactionId: string; value: number }) => {
              ga4Sent.push({ clientId: input.clientId, sessionId: null, transactionId: input.transactionId, value: input.value });
              return { ok: true, status: 204 } as never;
            }) as never,
            sendMeta: (async () => ({ ok: true, status: 200, eventsReceived: 1 }) as never) as never,
          },
          env: ENV,
        },
      );
    return { call, ga4Sent };
  };

  const before = build();
  await before.call();
  const afterDeploy = build();
  await afterDeploy.call();

  assert.equal(before.ga4Sent.length, 1);
  assert.equal(afterDeploy.ga4Sent.length, 0, "po restartu se už nic neodesílá znovu");
});

// ---------------------------------------------------------------------
// 5. Výpadky

test("PURCHASE 14: výpadek Mety neodešle GA4 podruhé", async () => {
  let metaFails = true;
  const harness = createWebhookHarness({
    meta: async () => (metaFails ? { ok: false, status: 500, error: "meta_http_500" } : { ok: true, status: 200 }),
  });
  attributionFor(harness.store);

  await harness.call();
  let conversion = harness.store.conversions.get(777);
  assert.equal(conversion?.ga4_status, "sent");
  assert.equal(conversion?.meta_status, "failed");
  assert.equal(harness.ga4Sent.length, 1);
  assert.equal(harness.metaSent.length, 1);

  // Druhé doručení: zkusí se jen kanál, který neuspěl.
  metaFails = false;
  await harness.call();
  conversion = harness.store.conversions.get(777);
  assert.equal(conversion?.ga4_status, "sent");
  assert.equal(conversion?.meta_status, "sent");
  assert.equal(harness.ga4Sent.length, 1, "úspěšný kanál se neodesílá znovu");
  assert.equal(harness.metaSent.length, 2, "neúspěšný kanál ano");
});

test("PURCHASE 15: výjimka v jednom kanálu nezabrání druhému", async () => {
  const store = createFakeStore();
  attributionFor(store);
  const payment = verifiedPayment();
  await pendingConversion(store, payment);

  let metaCalls = 0;
  const outcomes = await dispatchConversion(payment, CONFIG, {
    store,
    // Spadlá síť, ne odmítnutá odpověď: dispatch to musí ustát.
    sendGa4: (async () => {
      throw new TypeError("fetch failed");
    }) as never,
    sendMeta: (async () => {
      metaCalls += 1;
      return { ok: true, status: 200, eventsReceived: 1 } as never;
    }) as never,
  });

  assert.deepEqual(
    outcomes.map((entry) => [entry.channel, entry.status]),
    [
      ["ga4", "failed"],
      ["meta", "sent"],
    ],
  );
  assert.equal(metaCalls, 1, "druhý kanál se odešle i tak");
  assert.equal(store.conversions.get(777)?.ga4_status, "failed");
  assert.equal(store.conversions.get(777)?.meta_status, "sent");
});

// ---------------------------------------------------------------------
// 6. Souhlas

test("PURCHASE 16: bez marketingového souhlasu se Metě neposílá nic", async () => {
  const harness = createWebhookHarness();
  attributionFor(harness.store, { consent_marketing: false, fbp: null, client_ip: null, client_user_agent: null });

  await harness.call();
  const conversion = harness.store.conversions.get(777);
  assert.equal(conversion?.meta_status, "skipped_no_consent");
  assert.equal(harness.metaSent.length, 0, "marketingová konverze bez souhlasu neodejde");
  // Analytika souhlas má, takže GA4 purchase odejde.
  assert.equal(conversion?.ga4_status, "sent");
  assert.equal(harness.ga4Sent.length, 1);
});

test("PURCHASE 17: bez analytického souhlasu se GA4 neposílá nic", async () => {
  const harness = createWebhookHarness();
  attributionFor(harness.store, { consent_analytics: false, ga_client_id: null, ga_session_id: null });

  await harness.call();
  const conversion = harness.store.conversions.get(777);
  assert.equal(conversion?.ga4_status, "skipped_no_consent");
  assert.equal(harness.ga4Sent.length, 0);
  assert.equal(conversion?.meta_status, "sent");
});

test("PURCHASE 18: zaplacení není souhlas - bez atribuce se neodešle nic", async () => {
  const harness = createWebhookHarness();
  // Žádný nákupní proces: kupující se po zaplacení nevrátila na náš web.

  await harness.call();
  const conversion = harness.store.conversions.get(777);
  assert.ok(conversion, "konverze se zapíše, protože platba se prokazatelně stala");
  assert.equal(conversion.ga4_status, "skipped_no_attribution");
  assert.equal(conversion.meta_status, "skipped_no_attribution");
  assert.equal(harness.ga4Sent.length, 0);
  assert.equal(harness.metaSent.length, 0);
});

test("PURCHASE 19: souhlas se zaznamenává, ale GA4 bez client_id neodešle", async () => {
  const harness = createWebhookHarness();
  attributionFor(harness.store, { ga_client_id: null });

  await harness.call();
  const conversion = harness.store.conversions.get(777);
  assert.equal(conversion?.ga4_status, "skipped_no_attribution");
  assert.equal(harness.ga4Sent.length, 0, "client_id se nevyrábí");
  assert.equal(conversion?.meta_status, "sent");
});

// ---------------------------------------------------------------------
// 7. Testovací objednávky

test("PURCHASE 20: testovací objednávka neznečistí ostré statistiky", async () => {
  const harness = createWebhookHarness({ document: paidDocument({ test_mode: true }) });
  attributionFor(harness.store);

  const response = await harness.call();
  assert.equal(response.status, 200);

  const conversion = harness.store.conversions.get(777);
  assert.equal(conversion?.is_test, true);
  assert.equal(conversion?.ga4_status, "skipped_test");
  assert.equal(conversion?.meta_status, "skipped_test");
  assert.equal(harness.ga4Sent.length, 0);
  assert.equal(harness.metaSent.length, 0);
});

test("PURCHASE 21: neznámý tvar odpovědi API se bere jako testovací, ne jako ostrý", () => {
  const document = parseSimpleShopDocument({ ...paidDocument(), test_mode: undefined });
  assert.equal(document?.testMode, true);
});

test("PURCHASE 22: se zapnutým testovacím odesíláním jde Meta jen s test_event_code a GA4 jen na validaci", async () => {
  const store = createFakeStore();
  attributionFor(store);
  const payment = { ...verifiedPayment(), isTest: true };
  await pendingConversion(store, payment);

  let validations = 0;
  let sentToGa4 = 0;
  const testCodes: Array<string | null> = [];

  const outcomes = await dispatchConversion(
    payment,
    { ...CONFIG, meta: { ...CONFIG.meta, testEventCode: "TEST12345" } },
    {
      store,
      // Validační endpoint GA4 nic nezaznamenává - proto se u testovací
      // objednávky použije on, a ne /mp/collect.
      validateGa4: (async () => {
        validations += 1;
        return { status: 200, validationMessages: [] };
      }) as never,
      sendGa4: (async () => {
        sentToGa4 += 1;
        return { ok: true, status: 204 } as never;
      }) as never,
      sendMeta: (async (_input: unknown, metaConfig: { testEventCode: string | null }) => {
        testCodes.push(metaConfig.testEventCode);
        return { ok: true, status: 200, eventsReceived: 1 } as never;
      }) as never,
    },
    { ...ENV, PURCHASE_ALLOW_TEST_DISPATCH: "1" },
  );

  assert.deepEqual(
    outcomes.map((entry) => [entry.channel, entry.status]),
    [
      ["ga4", "test_validated"],
      ["meta", "test_validated"],
    ],
  );
  assert.equal(validations, 1);
  assert.equal(sentToGa4, 0, "do ostrého GA4 se testovací objednávka neposílá");
  assert.deepEqual(testCodes, ["TEST12345"], "Meta jen do záložky Testovací události");
});

test("PURCHASE 22b: bez zapnutého testovacího odesílání se u testovací objednávky nikam nesahá", async () => {
  const store = createFakeStore();
  attributionFor(store);
  const payment = { ...verifiedPayment(), isTest: true };
  await pendingConversion(store, payment);

  let calls = 0;
  const outcomes = await dispatchConversion(
    payment,
    { ...CONFIG, meta: { ...CONFIG.meta, testEventCode: "TEST12345" } },
    {
      store,
      validateGa4: (async () => {
        calls += 1;
        return { status: 200, validationMessages: [] };
      }) as never,
      sendGa4: (async () => {
        calls += 1;
        return { ok: true, status: 204 } as never;
      }) as never,
      sendMeta: (async () => {
        calls += 1;
        return { ok: true, status: 200, eventsReceived: 1 } as never;
      }) as never,
    },
    ENV,
  );

  assert.deepEqual(
    outcomes.map((entry) => entry.status),
    ["skipped_test", "skipped_test"],
  );
  assert.equal(calls, 0);
});

// ---------------------------------------------------------------------
// 8. Tvar odesílaných dat

function verifiedPayment(overrides: Partial<VerifiedPayment> = {}): VerifiedPayment {
  const rule = findProductRuleByKey("vanocni-kucharka");
  assert.ok(rule);
  return {
    documentId: 777,
    documentNumber: "20260042",
    orderNumber: null,
    productKey: "vanocni-kucharka",
    externalProductId: EXTERNAL_PRODUCT_ID,
    value: 197,
    currency: "CZK",
    paidAt: "2026-12-03T00:00:00.000Z",
    eventTime: new Date("2026-12-03T10:15:00.000Z"),
    isTest: false,
    email: "kupujici@example.com",
    item: rule.item,
    ...overrides,
  };
}

test("PURCHASE 23: GA4 payload má to, co zadání požaduje", () => {
  const payload = buildGa4PurchasePayload({
    clientId: "1796338011.1796338011",
    sessionId: "1796338011",
    transactionId: "20260042",
    value: 197,
    currency: "CZK",
    items: [findProductRuleByKey("vanocni-kucharka")!.item],
    eventTime: new Date("2026-12-03T10:15:00.000Z"),
    marketingConsent: true,
  });

  assert.equal(payload.client_id, "1796338011.1796338011");
  assert.equal(payload.events.length, 1);
  assert.equal(payload.events[0].name, "purchase");

  const params = payload.events[0].params as Record<string, unknown>;
  assert.equal(params.transaction_id, "20260042");
  assert.equal(params.value, 197);
  assert.equal(params.currency, "CZK");
  assert.equal(params.session_id, "1796338011");
  // Bez engagement_time_msec GA4 událost nepřipíše k session a funnel se
  // nespáruje s begin_checkout.
  assert.equal(params.engagement_time_msec, 1);

  const items = params.items as Array<Record<string, unknown>>;
  assert.equal(items.length, 1);
  assert.deepEqual(items[0], {
    item_id: "vanocni-kucharka",
    item_name: "Vánoční kuchařka Fit bez času",
    item_category: "kucharky",
    price: 197,
    quantity: 1,
  });

  assert.equal(payload.timestamp_micros, String(new Date("2026-12-03T10:15:00.000Z").getTime() * 1000));
  assert.deepEqual(payload.consent, { ad_user_data: "GRANTED", ad_personalization: "GRANTED" });

  const denied = buildGa4PurchasePayload({
    clientId: "1.1",
    sessionId: null,
    transactionId: "x",
    value: 1,
    currency: "CZK",
    items: [],
    eventTime: new Date(0),
    marketingConsent: false,
  });
  assert.deepEqual(denied.consent, { ad_user_data: "DENIED", ad_personalization: "DENIED" });
  assert.equal(denied.non_personalized_ads, true);
  assert.equal((denied.events[0].params as Record<string, unknown>).session_id, undefined);
});

test("PURCHASE 24: Meta payload má event_id, čas, zdroj a párovací parametry", () => {
  const payload = buildMetaPurchasePayload(
    {
      eventId: buildMetaEventId(777),
      eventTime: new Date("2026-12-03T10:15:00.000Z"),
      eventSourceUrl: "https://web.fitbezcasu.cz/objednavka/vanocni-kucharka",
      transactionId: "20260042",
      value: 197,
      currency: "CZK",
      items: [findProductRuleByKey("vanocni-kucharka")!.item],
      email: "Kupujici@Example.com ",
      fbp: "fb.1.1796338011000.1116263150",
      fbc: "fb.1.1796338011000.abc123",
      clientIpAddress: "203.0.113.9",
      clientUserAgent: "Mozilla/5.0",
    },
    null,
  );

  const event = payload.data[0] as Record<string, unknown>;
  assert.equal(event.event_name, "Purchase");
  assert.equal(event.event_id, "simpleshop-purchase-777");
  assert.equal(event.event_time, Math.floor(new Date("2026-12-03T10:15:00.000Z").getTime() / 1000));
  assert.equal(event.action_source, "website");
  assert.equal(event.event_source_url, "https://web.fitbezcasu.cz/objednavka/vanocni-kucharka");

  const userData = event.user_data as Record<string, unknown>;
  // E-mail jen hashovaný, znormalizovaný na malá písmena a bez mezer.
  assert.deepEqual(userData.em, [createHash("sha256").update("kupujici@example.com").digest("hex")]);
  assert.ok(!JSON.stringify(payload).includes("Kupujici@Example.com"));
  assert.equal(userData.fbp, "fb.1.1796338011000.1116263150");
  assert.equal(userData.fbc, "fb.1.1796338011000.abc123");
  assert.equal(userData.client_ip_address, "203.0.113.9");
  assert.equal(userData.client_user_agent, "Mozilla/5.0");

  const custom = event.custom_data as Record<string, unknown>;
  assert.equal(custom.value, 197);
  assert.equal(custom.currency, "CZK");
  assert.deepEqual(custom.content_ids, ["vanocni-kucharka"]);
  assert.deepEqual(custom.contents, [{ id: "vanocni-kucharka", quantity: 1, item_price: 197 }]);
  assert.equal(custom.order_id, "20260042");
  assert.equal(payload.test_event_code, undefined);

  // Co nemáme, to se nevymýšlí: chybějící parametry v payloadu prostě nejsou.
  const minimal = buildMetaPurchasePayload(
    {
      eventId: "e",
      eventTime: new Date(0),
      eventSourceUrl: "https://web.fitbezcasu.cz/objednavka/x",
      transactionId: "t",
      value: 1,
      currency: "CZK",
      items: [],
      email: null,
      fbp: null,
      fbc: null,
      clientIpAddress: null,
      clientUserAgent: null,
    },
    "TEST1",
  );
  assert.deepEqual((minimal.data[0] as Record<string, unknown>).user_data, {});
  assert.equal(minimal.test_event_code, "TEST1");
});

test("PURCHASE 25: event_id je stabilní a nezávislé na čase ani na pokusu", () => {
  assert.equal(buildMetaEventId(777), buildMetaEventId(777));
  assert.notEqual(buildMetaEventId(777), buildMetaEventId(778));
  assert.ok(!/\d{13}/.test(buildMetaEventId(777)), "žádné časové razítko");
});

// ---------------------------------------------------------------------
// 9. Čtení dokladu a exportu

test("PURCHASE 26: doklad s neočekávaným tvarem se nebere jako platba", () => {
  assert.equal(parseSimpleShopDocument(null), null);
  assert.equal(parseSimpleShopDocument("ok"), null);
  assert.equal(parseSimpleShopDocument({}), null);
  assert.equal(parseSimpleShopDocument({ ...paidDocument(), number: 20260042 }), null);
  assert.equal(parseSimpleShopDocument({ ...paidDocument(), storno: "ne" }), null);

  const document = parseSimpleShopDocument(paidDocument());
  assert.equal(document?.total, 197);
  assert.equal(document?.datePaid, "2026-12-03");
  // "0000-00-00" je prázdno, ne datum.
  assert.equal(parseSimpleShopDocument(paidDocument({ date_paid: "0000-00-00" }))?.datePaid, null);
});

test("PURCHASE 27: export Kdo koupil se čte podle jmen sloupců, ne podle pořadí", () => {
  // Vlastní políčka z formuláře se dopisují za pevné sloupce, takže indexy
  // nejsou stabilní.
  const rows = parseWhoBoughtCsv(whoBoughtCsv());
  assert.equal(rows.length, 1);
  assert.equal(rows[0].documentId, "777");
  assert.equal(rows[0].documentNumber, "20260042");
  assert.equal(rows[0].status, "Uhrazeno");
  assert.equal(rows[0].email, "kupujici@example.com");

  // Středník uvnitř uvozovek nerozděluje sloupec.
  assert.deepEqual(parseCsvLine('a;"b;c";d'), ["a", "b;c", "d"]);
  assert.deepEqual(parseWhoBoughtCsv("jen hlavicka"), []);
});

test("PURCHASE 28: export, který říká neuhrazeno, zastaví konverzi", async () => {
  const harness = createWebhookHarness({
    csv: whoBoughtCsv(['1;ks;"Vánoční kuchařka";197;kupujici@example.com;;777;20260042;Čeká na platbu;197;CZK;Převod;;;2026-12-03;;;']),
  });
  attributionFor(harness.store);
  assert.equal((await (await harness.call()).json()).error, "export_says_unpaid");
  assert.equal(harness.store.conversions.size, 0);
});

test("PURCHASE 29: čas konverze je čas platby, ne čas doručení webhooku", () => {
  // Webhook dorazil tentýž den -> přesnější je čas doručení.
  const sameDay = resolveEventTime("2026-12-03", new Date("2026-12-03T10:15:00.000Z"));
  assert.equal(sameDay.toISOString(), "2026-12-03T10:15:00.000Z");

  // Starší datum (ruční uhrazení, pozdní retry) -> poledne toho dne, aby
  // posun časové zóny nepřehodil událost na jiný den.
  const olderDay = resolveEventTime("2026-12-01", new Date("2026-12-03T10:15:00.000Z"));
  assert.equal(olderDay.toISOString(), "2026-12-01T12:00:00.000Z");

  assert.equal(resolveEventTime("nesmysl", new Date("2026-12-03T10:15:00.000Z")).toISOString(), "2026-12-03T10:15:00.000Z");
});

// ---------------------------------------------------------------------
// 10. Atribuce: co se ukládá a co se spojuje

test("PURCHASE 30: nákupní proces se zakládá se souhlasem a s HttpOnly cookie", async () => {
  const store = createFakeStore();
  const response = await handleCheckoutAttributionStart(
    new Request("https://web.fitbezcasu.cz/api/checkout-attribution", {
      method: "POST",
      headers: { "content-type": "application/json", "user-agent": "Mozilla/5.0", "x-forwarded-for": "203.0.113.9, 10.0.0.1" },
      body: JSON.stringify({
        product_key: "vanocni-kucharka",
        ga_client_id: "1796338011.1796338011",
        ga_session_id: "1796338011",
        fbp: "fb.1.1796338011000.1116263150",
        utm: { source: "facebook", medium: "paid", campaign: "vanoce" },
        referrer: "https://www.facebook.com/",
        landing_path: "/objednavka/vanocni-kucharka",
        consent: { analytics: true, marketing: true },
      }),
    }),
    { store },
  );

  assert.equal(response.status, 200);
  const cookie = response.headers.get("set-cookie") ?? "";
  assert.match(cookie, new RegExp(`^${CHECKOUT_COOKIE_NAME}=[0-9a-f]{32};`));
  assert.ok(cookie.includes("HttpOnly"), "prohlížeč to nemá číst");
  assert.ok(cookie.includes("Secure"));
  // Lax, ne Strict: kupující se vrací navigací z platební brány.
  assert.ok(cookie.includes("SameSite=Lax"));

  assert.equal(store.attributions.size, 1);
  const row = [...store.attributions.values()][0];
  assert.equal(row.ga_client_id, "1796338011.1796338011");
  assert.equal(row.fbp, "fb.1.1796338011000.1116263150");
  assert.equal(row.utm_campaign, "vanoce");
  assert.equal(row.client_ip, "203.0.113.9", "jen první adresa z x-forwarded-for");
  assert.equal(row.consent_marketing, true);
  assert.equal(row.document_id, null);
});

test("PURCHASE 31: bez souhlasu se identifikátory vůbec neukládají", async () => {
  const store = createFakeStore();
  await handleCheckoutAttributionStart(
    new Request("https://web.fitbezcasu.cz/api/checkout-attribution", {
      method: "POST",
      headers: { "content-type": "application/json", "user-agent": "Mozilla/5.0", "x-forwarded-for": "203.0.113.9" },
      body: JSON.stringify({
        product_key: "vanocni-kucharka",
        ga_client_id: "1796338011.1796338011",
        fbp: "fb.1.1796338011000.1116263150",
        consent: { analytics: false, marketing: false },
      }),
    }),
    { store },
  );

  const row = [...store.attributions.values()][0];
  assert.equal(row.ga_client_id, null, "bez analytického souhlasu se GA4 identifikátor neukládá");
  assert.equal(row.fbp, null, "bez marketingového souhlasu se Meta identifikátor neukládá");
  assert.equal(row.client_ip, null, "IP je osobní údaj - bez souhlasu se neukládá");
  assert.equal(row.client_user_agent, null);
  assert.equal(row.consent_analytics, false);
});

test("PURCHASE 32: podvržené nebo neznámé hodnoty se neuloží", async () => {
  const store = createFakeStore();
  const response = await handleCheckoutAttributionStart(
    new Request("https://web.fitbezcasu.cz/api/checkout-attribution", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ product_key: "neznamy-produkt", consent: { analytics: true, marketing: true } }),
    }),
    { store },
  );
  assert.equal(response.status, 400);
  assert.equal(store.attributions.size, 0);

  const store2 = createFakeStore();
  await handleCheckoutAttributionStart(
    new Request("https://web.fitbezcasu.cz/api/checkout-attribution", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        product_key: "vanocni-kucharka",
        ga_client_id: "<script>alert(1)</script>",
        fbp: "neco-uplne-jineho",
        consent: { analytics: true, marketing: true },
      }),
    }),
    { store: store2 },
  );
  const row = [...store2.attributions.values()][0];
  assert.equal(row.ga_client_id, null);
  assert.equal(row.fbp, null);
});

test("PURCHASE 33: doklad se spojí s nákupním procesem jen podle skutečného ID", async () => {
  const store = createFakeStore();
  const checkoutId = "b".repeat(32);
  await store.createAttribution({ ...attributionFor(store, { checkout_id: checkoutId, document_id: null }) });

  const link = (body: unknown, cookie = `${CHECKOUT_COOKIE_NAME}=${checkoutId}`) =>
    handleCheckoutAttributionOrder(
      new Request("https://web.fitbezcasu.cz/api/checkout-attribution/order", {
        method: "POST",
        headers: { "content-type": "application/json", cookie },
        body: JSON.stringify(body),
      }),
      { store },
    );

  // Nedosazená proměnná se nespojí a nic se nedohaduje.
  assert.deepEqual(await (await link({ document_id: "{id}" })).json(), { ok: false, error: "no_document_id" });
  // Bez cookie se nedá spojit nic.
  assert.deepEqual(await (await link({ document_id: "777" }, "")).json(), { ok: false, error: "no_checkout" });

  const linked = await (await link({ document_id: "777", order_uuid: "4c273cc4-a0c4-486c-a447-0d2107f00b3c", value: 197, currency: "czk" })).json();
  assert.deepEqual(linked, { ok: true, outcome: "linked" });

  const row = store.attributions.get(checkoutId);
  assert.equal(row?.document_id, 777);
  assert.equal(row?.simpleshop_order_uuid, "4c273cc4-a0c4-486c-a447-0d2107f00b3c");
  assert.equal(row?.reported_currency, "CZK");

  // Podruhé týž doklad: nic se nepřepíše.
  assert.deepEqual(await (await link({ document_id: "777" })).json(), { ok: true, outcome: "already_linked" });
  // Jiný doklad témuž procesu už nepatří.
  assert.deepEqual(await (await link({ document_id: "778" })).json(), { ok: false, outcome: "conflict" });
});

test("PURCHASE 34: jeden doklad nemůže patřit dvěma nákupním procesům", async () => {
  const store = createFakeStore();
  const first = "c".repeat(32);
  const second = "d".repeat(32);
  attributionFor(store, { checkout_id: first, document_id: 777 });
  attributionFor(store, { checkout_id: second, document_id: null });

  const response = await handleCheckoutAttributionOrder(
    new Request("https://web.fitbezcasu.cz/api/checkout-attribution/order", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: `${CHECKOUT_COOKIE_NAME}=${second}` },
      body: JSON.stringify({ document_id: "777" }),
    }),
    { store },
  );

  assert.deepEqual(await response.json(), { ok: false, outcome: "conflict" });
  assert.equal(store.attributions.get(second)?.document_id, null);
});

test("PURCHASE 35: cookie se čte jen ve správném tvaru", () => {
  assert.equal(readCheckoutIdFromCookies(null), null);
  assert.equal(readCheckoutIdFromCookies("jine=1"), null);
  assert.equal(readCheckoutIdFromCookies(`${CHECKOUT_COOKIE_NAME}=kratke`), null);
  assert.equal(readCheckoutIdFromCookies(`x=1; ${CHECKOUT_COOKIE_NAME}=${"e".repeat(32)}; y=2`), "e".repeat(32));
});

// ---------------------------------------------------------------------
// 11. Čtení identifikátorů v prohlížeči

test("PURCHASE 36: identifikátory se čtou z cookies, nikdy se nevyrábějí", () => {
  assert.equal(readCookie("a=1; _ga=GA1.1.123.456", "_ga"), "GA1.1.123.456");
  assert.equal(parseGaClientId("GA1.1.1796338011.1796338011"), "1796338011.1796338011");
  assert.equal(parseGaClientId("GA1.2.123.456"), "123.456");
  assert.equal(parseGaClientId("nonsense"), null);
  assert.equal(parseGaClientId(null), null);

  assert.equal(gaSessionCookieName("G-FL220KZZ8C"), "_ga_FL220KZZ8C");
  assert.equal(parseGaSessionId("GS1.1.1796338011.3.1.1796338050.0.0.0"), "1796338011");
  assert.equal(parseGaSessionId("GS1.1"), null);

  const withConsent = collectCheckoutIdentifiers({
    cookieHeader: "_ga=GA1.1.111.222; _ga_FL220KZZ8C=GS1.1.333.1.1.0.0.0; _fbp=fb.1.1796338011000.1116263150",
    search: "?utm_source=facebook&utm_medium=paid&fbclid=XYZ123",
    referrer: "https://www.facebook.com/page?secret=1",
    pathname: "/objednavka/vanocni-kucharka",
    measurementId: GA4_MEASUREMENT_ID,
    now: 1796338011000,
  });
  assert.equal(withConsent.gaClientId, "111.222");
  assert.equal(withConsent.gaSessionId, "333");
  assert.equal(withConsent.fbp, "fb.1.1796338011000.1116263150");
  // _fbc se z reálného fbclid skládá v Metou dokumentovaném tvaru.
  assert.equal(withConsent.fbc, "fb.1.1796338011000.XYZ123");
  assert.equal(withConsent.utmSource, "facebook");
  // Referer bez query stringu: cizí parametry do našeho úložiště nepatří.
  assert.equal(withConsent.referrer, "https://www.facebook.com/page");

  const withoutConsent = collectCheckoutIdentifiers({
    cookieHeader: "",
    search: "",
    referrer: "",
    pathname: "/objednavka/vanocni-kucharka",
    measurementId: GA4_MEASUREMENT_ID,
    now: 1796338011000,
  });
  assert.equal(withoutConsent.gaClientId, null);
  assert.equal(withoutConsent.fbp, null);
  assert.equal(withoutConsent.fbc, null);
});

// ---------------------------------------------------------------------
// 12. Produkty: připravené na další kuchařky

test("PURCHASE 37: produkt se pozná podle ID ze SimpleShopu, ne podle klíče formuláře", () => {
  const rule = findProductRuleByKey("vanocni-kucharka");
  assert.ok(rule);
  assert.equal(rule.formKey, "LrpNl");
  assert.equal(rule.expectedValue, 197);
  assert.equal(rule.expectedCurrency, "CZK");
  assert.equal(rule.item.item_id, "vanocni-kucharka");

  // Klíč formuláře není interní ID produktu a nesmí se za něj vydávat.
  assert.equal(findProductRuleByExternalProductId("LrpNl", ENV), null);
  assert.equal(findProductRuleByExternalProductId(EXTERNAL_PRODUCT_ID, ENV)?.productKey, "vanocni-kucharka");
  // Bez nastavené proměnné se produkt nenajde vůbec.
  assert.equal(findProductRuleByExternalProductId(EXTERNAL_PRODUCT_ID, ENV_WITHOUT_PRODUCT), null);

  // Každý produkt má vlastní proměnnou prostředí a vlastní klíč.
  const keys = PRODUCT_RULES.map((entry) => entry.productKey);
  assert.equal(new Set(keys).size, keys.length);
  const envVars = PRODUCT_RULES.map((entry) => entry.externalProductIdEnvVar);
  assert.equal(new Set(envVars).size, envVars.length);
});

// ---------------------------------------------------------------------
// 13. Žádná druhá implementace, žádný druhý pixel

test("PURCHASE 38: purchase vzniká na jediném místě a jen jedna property a jeden dataset", () => {
  assert.equal(GA4_MEASUREMENT_ID, "G-FL220KZZ8C");
  assert.equal(META_PIXEL_ID, "709837008538034");

  const sources = [
    "./config.ts",
    "./dispatch.ts",
    "./ga4.ts",
    "./meta.ts",
    "./webhook-handler.ts",
    "../../components/analytics/checkout-attribution.tsx",
    "../../components/analytics/simpleshop-purchase-guard.tsx",
    "../../components/cookbooks/OrderReturn.tsx",
    "../../app/dekujeme/vanocni-kucharka/page.tsx",
  ].map((path) => code(readSource(path)));

  for (const source of sources) {
    // Žádné jiné měřicí ID a žádný jiný dataset se v kódu neobjeví.
    const ga4Ids = source.match(/G-[A-Z0-9]{8,}/g) ?? [];
    for (const id of ga4Ids) assert.equal(id, "G-FL220KZZ8C");
    const pixelIds = source.match(/\b\d{15,16}\b/g) ?? [];
    for (const id of pixelIds) assert.equal(id, "709837008538034");
  }

  // Klient nikdy nesahá na pixel ani na gtag: o tom rozhoduje GTM.
  for (const path of [
    "../../components/analytics/checkout-attribution.tsx",
    "../../components/cookbooks/OrderReturn.tsx",
    "../../app/dekujeme/vanocni-kucharka/page.tsx",
  ]) {
    const source = code(readSource(path));
    assert.ok(!source.includes("fbq("), `${path} nesmí volat pixel`);
    assert.ok(!source.includes("gtag("), `${path} nesmí volat gtag`);
    assert.ok(!source.includes("dataLayer"), `${path} nesmí psát do dataLayeru`);
  }
});

test("PURCHASE 39: předčasný Purchase ze SimpleShopu se zastaví, a nic jiného ne", () => {
  const guard = readSource("../../components/analytics/simpleshop-purchase-guard.tsx");
  const layout = readSource("../../app/layout.tsx");

  // Musí být v layoutu a před GTM, jinak se nestihne zaregistrovat první.
  assert.ok(layout.includes("<SimpleShopPurchaseGuard />"));
  assert.ok(
    layout.indexOf("<SimpleShopPurchaseGuard />") < layout.indexOf("<GoogleTagManager"),
    "guard se registruje dřív než GTM",
  );
  assert.match(guard, /strategy="beforeInteractive"/);

  // Zastavuje se jen jedna akce a jen z jejich původu.
  assert.match(guard, /event\.origin !== 'https:\/\/form\.simpleshop\.cz'/);
  assert.match(guard, /data\.action !== 'SimpleShop-purchase'/);
  assert.match(guard, /stopImmediatePropagation\(\)/);
  // Dorovnávání výšky iframu ani přesměrování na bránu se neblokuje.
  assert.ok(!code(guard).includes("SimpleShop-setHeight"));
  assert.ok(!code(guard).includes("SimpleShop-redirect"));
  // Guard sám nikdy nic neodesílá.
  assert.ok(!code(guard).includes("fetch("));
  assert.ok(!code(guard).includes("fbq"));
});

test("PURCHASE 40: návratová stránka nic neměří a nedá se indexovat", () => {
  const page = readSource("../../app/dekujeme/vanocni-kucharka/page.tsx");
  const client = readSource("../../components/cookbooks/OrderReturn.tsx");

  assert.match(page, /robots: \{ index: false, follow: false \}/);
  // Nic na téhle stránce nevykazuje nákup: dá se načíst znovu a při platbě
  // převodem se na ni kupující dostane ještě před zaplacením. Kontroluje se
  // to podle toho, co by nákup odeslalo - ne podle výskytu slova, protože
  // tahle stránka o něm legitimně mluví v komentáři a v názvu modulu.
  for (const source of [code(page), code(client)]) {
    assert.ok(!/["'`]purchase["'`]/i.test(source), "žádná událost purchase z prohlížeče");
    assert.ok(!source.includes("fbq"), "žádné volání pixelu");
    assert.ok(!source.includes("gtag("), "žádné volání gtagu");
    assert.ok(!source.includes("dataLayer"), "žádný zápis do dataLayeru");
    assert.ok(!source.includes("mp/collect"), "žádné odeslání do GA4");
    assert.ok(!source.includes("graph.facebook.com"), "žádné odeslání do Mety");
  }
  // Jediné, co odsud odchází, je spojení nákupního procesu s dokladem.
  assert.match(client, /\/api\/checkout-attribution\/order/);
  assert.equal(code(client).match(/fetch\(/g)?.length, 1);
});

test("PURCHASE 41: webhook je GET s produktem v cestě a nikdy necachovaný", () => {
  const route = readSource("../../app/api/webhooks/simpleshop/[product]/route.ts");
  assert.match(route, /export async function GET\(/);
  assert.ok(!/export async function POST\(/.test(route));
  assert.match(route, /export const dynamic = "force-dynamic";/);
  assert.match(route, /export const runtime = "nodejs";/);
  assert.match(route, /await context\.params/);
});

test("PURCHASE 42: v logu webhooku není token, e-mail ani celá adresa", async () => {
  const harness = createWebhookHarness();
  attributionFor(harness.store);

  const lines: string[] = [];
  const original = console.info;
  console.info = (value: unknown) => void lines.push(String(value));
  try {
    await harness.call();
  } finally {
    console.info = original;
  }

  assert.ok(lines.length > 0);
  const joined = lines.join("\n") + JSON.stringify(harness.store.deliveries);
  assert.ok(!joined.includes(TOKEN), "token se neloguje");
  assert.ok(!joined.includes("kupujici@example.com"), "e-mail se neloguje");
  assert.ok(!joined.includes("token="), "query string se neloguje");
  assert.ok(!joined.includes("203.0.113.9"), "IP se neloguje");
  // Hash dotazu ale ano, aby se dala dvě doručení porovnat.
  assert.ok(joined.includes("queryDigest") || joined.includes("query_digest"));
});
