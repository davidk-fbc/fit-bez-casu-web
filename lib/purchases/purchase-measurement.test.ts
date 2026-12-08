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
  verifyPaidDocument,
  verifySimpleShopPaidEvent,
  type VerifiedPayment,
} from "./verify-payment";
import { parseSimpleShopDocument, parseWhoBoughtCsv, parseCsvLine } from "./simpleshop-client";
import { findProductRuleByExternalProductId, findProductRuleByKey, PRODUCT_RULES } from "./products";
import { buildGa4PurchasePayload } from "./ga4";
import { buildMetaPurchasePayload } from "./meta";
import { ATTRIBUTION_GRACE_MS, buildMetaEventId, dispatchConversion } from "./dispatch";
import { sweepPendingConversions } from "./sweep";
import {
  checkPurchaseHealth,
  buildAlertMessage,
  readAlertConfig,
  type AlertMessage,
} from "./health";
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
import {
  mergeLandingParams,
  readLandingParamsFromSearch,
  readRememberedLandingParams,
  rememberLandingParams,
  resetPendingFbclid,
  EMPTY_LANDING_PARAMS,
  LANDING_PARAMS_STORAGE_KEY,
} from "./landing-params";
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

    async createAttribution(row: Omit<AttributionRow, "created_at">) {
      // created_at dává databáze. Je to kotva, proti které se měří, jestli
      // doklad nevznikl dřív než nákupní proces.
      attributions.set(row.checkout_id, { created_at: new Date().toISOString(), ...row });
    },

    // V databázi je to PATCH s filtrem `document_id=is.null`: jakmile proces
    // svůj doklad má, konverze už mohla odejít a atribuce se pod ní nemění.
    async updateAttributionIdentifiers(
      checkoutId: string,
      patch: Partial<Omit<AttributionRow, "checkout_id" | "created_at" | "product_key">>,
    ) {
      const row = attributions.get(checkoutId);
      if (!row || row.document_id !== null) return false;
      Object.assign(row, patch);
      return true;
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

    // V databázi je to PATCH s filtrem `simpleshop_order_uuid=is.null`:
    // první uložené UUID platí a nikdo ho nepřepíše.
    async claimOrderUuid(checkoutId: string, orderUuid: string, value: number | null, currency: string | null) {
      const row = attributions.get(checkoutId);
      if (!row || row.document_id !== null || row.simpleshop_order_uuid !== null) return "not_applied" as const;
      // Unikátní index: jednu objednávku si nenárokují dva procesy.
      for (const [key, other] of attributions) {
        if (key !== checkoutId && other.simpleshop_order_uuid === orderUuid) return "conflict" as const;
      }
      row.simpleshop_order_uuid = orderUuid;
      row.reported_value = value;
      row.reported_currency = currency;
      return "stored" as const;
    },

    async findUnlinkedAttributionByOrderUuid(orderUuid: string) {
      const found = [...attributions.values()].filter(
        (row) => row.simpleshop_order_uuid === orderUuid && row.document_id === null,
      );
      return found.length === 1 ? found[0] : null;
    },

    async countRecentEvents(event: string, correlationId: string, since: Date) {
      return deliveries.filter(
        (entry) =>
          entry.event === event &&
          entry.correlation_id === correlationId &&
          new Date((entry.received_at as string) ?? new Date().toISOString()) >= since,
      ).length;
    },

    async findAttributionByCheckout(checkoutId: string) {
      return attributions.get(checkoutId) ?? null;
    },

    async findAttributionByDocument(documentId: number) {
      for (const row of attributions.values()) if (row.document_id === documentId) return row;
      return null;
    },

    // Primární klíč v databázi: druhý insert pro tentýž doklad neprojde.
    async claimConversionEvent(row: FakeConversion) {
      if (conversions.has(row.document_id)) return { created: false };
      // created_at dává databáze. Je to kotva lhůty na atribuci, takže
      // se na ni testy odvolávají.
      conversions.set(row.document_id, {
        created_at: new Date().toISOString(),
        ...row,
        ga4_attempts: 0,
        meta_attempts: 0,
      });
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

    // Podmíněný UPDATE: zabrat se dá jen z pending/failed/deferred.
    async claimChannel(documentId: number, channel: Channel) {
      const row = conversions.get(documentId);
      if (!row) return false;
      const status = row[`${channel}_status`];
      if (status !== "pending" && status !== "failed" && status !== "deferred") return false;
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

    async countRecentLinkAttempts(checkoutId: string, since: Date) {
      return deliveries.filter(
        (entry) =>
          entry.event === "link" &&
          entry.correlation_id === checkoutId &&
          new Date((entry.received_at as string) ?? new Date().toISOString()) >= since,
      ).length;
    },

    async findStuckConversions(limit: number) {
      const waiting = new Set(["pending", "sending", "deferred", "failed"]);
      return [...conversions.values()]
        .filter((row) => waiting.has(row.ga4_status) || waiting.has(row.meta_status))
        .slice(0, limit) as never;
    },

    async logDelivery(entry: Record<string, unknown>) {
      deliveries.push({ received_at: new Date().toISOString(), ...entry });
    },

    async findRecentDeliveries(events: readonly string[], since: Date) {
      return deliveries
        .filter(
          (entry) =>
            events.includes(entry.event as string) &&
            new Date(entry.received_at as string) >= since,
        )
        .map((entry) => ({
          event: entry.event as string,
          outcome: entry.outcome as string,
          detail: (entry.detail as string | null) ?? null,
          document_id: (entry.document_id as number | null) ?? null,
          received_at: entry.received_at as string,
        }));
    },

    async findTestDocumentIds() {
      return [...conversions.values()].filter((row) => row.is_test === true).map((row) => row.document_id);
    },

    async countFailedDispatches() {
      return [...conversions.values()].filter(
        (row) => row.is_test !== true && (row.ga4_status === "failed" || row.meta_status === "failed"),
      ).length;
    },

    async countRecentAlerts(signature: string, since: Date) {
      return deliveries.filter(
        (entry) =>
          entry.event === "alert" &&
          entry.outcome === "sent" &&
          entry.detail === signature &&
          new Date(entry.received_at as string) >= since,
      ).length;
    },
  };

  return store as typeof store & PurchaseStore;
}

type SentGa4 = { clientId: string; sessionId: string | null; transactionId: string; value: number };
type SentMeta = { eventId: string; email: string | null; fbp: string | null; value: number; testCode: string | null };

type HarnessOptions = {
  document?: Record<string, unknown> | null;
  csv?: string | null;
  ga4?: () => Promise<{ ok: boolean; status: number; error?: string }>;
  meta?: () => Promise<{ ok: boolean; status: number; error?: string }>;
  env?: NodeJS.ProcessEnv;
  /** Sdílené úložiště, když se jedna objednávka prochází víc cestami. */
  store?: ReturnType<typeof createFakeStore>;
  now?: () => Date;
};

/**
 * Fixní "teď" pro cesty, které kontrolují věk dokladu. Vzorový doklad je z
 * 2026-12-03, takže se testy nesmí odvolávat na skutečné datum - jinak by
 * za pár dní začaly padat samy od sebe.
 */
const FIXED_NOW = new Date("2026-12-03T12:00:00.000Z");

/** Co by jinak odešlo do GA4 a do Mety. Nic z toho nejde na síť. */
function createSenderSpies(options: HarnessOptions) {
  const ga4Sent: SentGa4[] = [];
  const metaSent: SentMeta[] = [];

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

  return { ga4Sent, metaSent, dispatchDependencies };
}

/** Doklad a export tak, jak je uvidí ověření platby. */
function documentDependencies(options: HarnessOptions) {
  return {
    fetchDocument: async () => {
      const raw = options.document === undefined ? paidDocument() : options.document;
      return raw === null ? null : parseSimpleShopDocument(raw);
    },
    fetchWhoBoughtCsv: async () => (options.csv === undefined ? whoBoughtCsv() : options.csv),
  };
}

function createWebhookHarness(options: HarnessOptions = {}) {
  const store = options.store ?? createFakeStore();
  const { ga4Sent, metaSent, dispatchDependencies } = createSenderSpies(options);

  const verify: typeof verifySimpleShopPaidEvent = (input, config, env) =>
    verifySimpleShopPaidEvent(input, config, env, documentDependencies(options));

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

/**
 * Návratová stránka: spojení dokladu s nákupním procesem a doslání
 * odložené konverze. Odesílání je odstíněné, ale dispatch i zabírání
 * kanálů jsou skutečné - jinak by se "právě jednou" netestovalo.
 */
function createOrderHarness(options: HarnessOptions = {}) {
  const store = options.store ?? createFakeStore();
  const { ga4Sent, metaSent, dispatchDependencies } = createSenderSpies(options);

  const verify: typeof verifyPaidDocument = (input, config, env) =>
    verifyPaidDocument(input, config, env, documentDependencies(options));

  async function linkRaw(body: unknown, cookie: string) {
    const request = new Request("https://web.fitbezcasu.cz/api/checkout-attribution/order", {
      method: "POST",
      headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(body),
    });

    const response = await handleCheckoutAttributionOrder(request, {
      store,
      config: CONFIG,
      fetchDocument: documentDependencies(options).fetchDocument as never,
      verify,
      dispatchDependencies,
      env: options.env ?? ENV,
      now: options.now ?? (() => FIXED_NOW),
    });

    return { response, body: (await response.json()) as Record<string, unknown> };
  }

  /**
   * Běžný návrat kupující: v sessionStorage má zprávu, kterou jí
   * SimpleShop poslal při vytvoření objednávky. Testy, které zkoumají,
   * co se stane bez ní, volají `linkRaw`.
   */
  async function link(body: unknown, cookie: string) {
    const withProof =
      body && typeof body === "object" ? { ...ORDER_PROOF, ...(body as Record<string, unknown>) } : body;
    return linkRaw(withProof, cookie);
  }

  return { store, ga4Sent, metaSent, link, linkRaw };
}

/** Co o objednávce řekl prohlížeči sám SimpleShop, než odešla na bránu. */
const ORDER_PROOF = {
  order_uuid: "4c273cc4-a0c4-486c-a447-0d2107f00b3c",
  value: 197,
  currency: "CZK",
};

/** Nákupní proces s plným souhlasem, už spojený s dokladem 777. */
function attributionFor(store: ReturnType<typeof createFakeStore>, overrides: Partial<AttributionRow> = {}) {
  const row: AttributionRow = {
    checkout_id: "a".repeat(32),
    // Nákupní proces začal dřív, než vznikl vzorový doklad (2026-12-03).
    created_at: "2026-12-03T10:00:00.000Z",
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
  // Žádný nákupní proces: buď se kupující ještě nevrátila, nebo se
  // nevrátí vůbec. Teď to nelze rozhodnout, a tak se nic neodesílá.

  await harness.call();
  const conversion = harness.store.conversions.get(777);
  assert.ok(conversion, "konverze se zapíše, protože platba se prokazatelně stala");
  assert.equal(conversion.ga4_status, "deferred");
  assert.equal(conversion.meta_status, "deferred");
  assert.equal(harness.ga4Sent.length, 0);
  assert.equal(harness.metaSent.length, 0);
  // Že se z toho po lhůtě stane konečné skipped_no_attribution, hlídá
  // PURCHASE 44.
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
      ["meta", "skipped_test"],
    ],
  );
  assert.equal(validations, 1);
  assert.equal(sentToGa4, 0, "do ostrého GA4 se testovací objednávka neposílá");
  assert.deepEqual(
    testCodes,
    [],
    "na Graph API se u testovacího dokladu nesahá ani s test_event_code: izolaci by pak zaručovala jen Meta",
  );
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
    orderUuid: null,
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
  const checkoutId = "b".repeat(32);
  const order = createOrderHarness();
  attributionFor(order.store, { checkout_id: checkoutId, document_id: null });

  const cookie = `${CHECKOUT_COOKIE_NAME}=${checkoutId}`;
  const link = (body: unknown, withCookie = cookie) => order.link(body, withCookie);

  // Nedosazená proměnná se nespojí a nic se nedohaduje.
  assert.deepEqual((await link({ document_id: "{id}" })).body, {
    ok: false,
    error: "no_document_id",
    state: null,
  });
  // Bez cookie se nedá spojit nic.
  assert.deepEqual((await link({ document_id: "777" }, "")).body, {
    ok: false,
    error: "no_checkout",
    state: null,
  });

  const linked = await link({
    document_id: "777",
    order_uuid: "4c273cc4-a0c4-486c-a447-0d2107f00b3c",
    value: 197,
    currency: "czk",
  });
  assert.deepEqual(linked.body, { ok: true, outcome: "linked", state: "paid" });

  const row = order.store.attributions.get(checkoutId);
  assert.equal(row?.document_id, 777);
  assert.equal(row?.simpleshop_order_uuid, "4c273cc4-a0c4-486c-a447-0d2107f00b3c");
  assert.equal(row?.reported_currency, "CZK");

  // Podruhé týž doklad: nic se nepřepíše.
  assert.deepEqual((await link({ document_id: "777" })).body, {
    ok: true,
    outcome: "already_linked",
    state: "paid",
  });
  // Jiný doklad témuž procesu už nepatří - a o jeho platbě se nic neřekne.
  assert.deepEqual((await link({ document_id: "778" })).body, {
    ok: false,
    error: "checkout_already_linked",
    state: null,
  });
});

test("PURCHASE 34: jeden doklad nemůže patřit dvěma nákupním procesům", async () => {
  const order = createOrderHarness();
  const first = "c".repeat(32);
  const second = "d".repeat(32);
  attributionFor(order.store, { checkout_id: first, document_id: 777 });
  attributionFor(order.store, { checkout_id: second, document_id: null });

  const result = await order.link({ document_id: "777" }, `${CHECKOUT_COOKIE_NAME}=${second}`);

  assert.deepEqual(result.body, { ok: false, outcome: "conflict", state: null });
  assert.equal(order.store.attributions.get(second)?.document_id, null);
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

// ---------------------------------------------------------------------
// 13. Atribuce, která dorazí až po platbě
//
// Spoj mezi objednávkou a nákupním procesem vzniká v prohlížeči kupující,
// zato webhook o úhradě přichází ze serveru SimpleShopu. Při platbě kartou
// se obě zprávy vypraví v tutéž sekundu a jejich pořadí nikdo neřídí.
// Následující testy jsou právě o tom pořadí - a o tom, že ani jedno z nich
// nesmí vést k dvojímu vykázání ani k předčasnému odepsání objednávky.

/** Nákupní proces, který ještě nemá doklad: kupující právě odešla platit. */
const CHECKOUT_IN_PROGRESS = "f".repeat(32);

function unlinkedCheckout(
  store: ReturnType<typeof createFakeStore>,
  overrides: Partial<AttributionRow> = {},
) {
  return attributionFor(store, { checkout_id: CHECKOUT_IN_PROGRESS, document_id: null, ...overrides });
}

const CHECKOUT_COOKIE = `${CHECKOUT_COOKIE_NAME}=${CHECKOUT_IN_PROGRESS}`;

test("PURCHASE 43: webhook, který dorazí dřív než atribuce, objednávku neodepíše", async () => {
  const webhook = createWebhookHarness();
  unlinkedCheckout(webhook.store);

  // 1. Webhook o úhradě. Doklad ještě k žádnému nákupnímu procesu nepatří.
  await webhook.call();
  assert.equal(webhook.store.conversions.get(777)?.ga4_status, "deferred");
  assert.equal(webhook.store.conversions.get(777)?.meta_status, "deferred");
  assert.deepEqual(webhook.ga4Sent, []);
  assert.deepEqual(webhook.metaSent, []);

  // 2. Kupující dorazí na děkovací stránku: doklad se spojí a konverze se
  //    doručí - teď už je podle čeho.
  const order = createOrderHarness({ store: webhook.store });
  const linked = await order.link({ document_id: "777" }, CHECKOUT_COOKIE);
  assert.equal(linked.body.ok, true);
  assert.equal(linked.body.state, "paid");
  assert.equal(order.ga4Sent.length, 1);
  assert.equal(order.metaSent.length, 1);
  assert.equal(webhook.store.conversions.get(777)?.ga4_status, "sent");
  assert.equal(webhook.store.conversions.get(777)?.meta_status, "sent");
  assert.equal(webhook.store.conversions.get(777)?.attribution_checkout_id, CHECKOUT_IN_PROGRESS);

  // 3. Další načtení stránky ani další doručení webhooku už nic neodešlou.
  await order.link({ document_id: "777" }, CHECKOUT_COOKIE);
  await webhook.call();
  assert.equal(order.ga4Sent.length, 1);
  assert.equal(order.metaSent.length, 1);
  assert.deepEqual(webhook.ga4Sent, []);
  assert.deepEqual(webhook.metaSent, []);
});

test("PURCHASE 44: když se kupující nevrátí, konverze se po lhůtě uzavře - a nic se nevymyslí", async () => {
  const webhook = createWebhookHarness();

  await webhook.call();
  const row = webhook.store.conversions.get(777);
  assert.equal(row?.ga4_status, "deferred");

  // Lhůta vypršela: prohlížeč už nepřijde (zavřela ho, platila odjinud).
  row!.created_at = new Date(Date.now() - ATTRIBUTION_GRACE_MS - 60_000).toISOString();
  await webhook.call();

  assert.equal(webhook.store.conversions.get(777)?.ga4_status, "skipped_no_attribution");
  assert.equal(webhook.store.conversions.get(777)?.meta_status, "skipped_no_attribution");
  assert.deepEqual(webhook.ga4Sent, []);
  assert.deepEqual(webhook.metaSent, []);

  // A je to konečné: další doručení už kanál nezabere.
  await webhook.call();
  assert.equal(webhook.store.conversions.get(777)?.ga4_status, "skipped_no_attribution");
  assert.deepEqual(webhook.ga4Sent, []);
});

test("PURCHASE 45: platba převodem - doklad se spojí hned, konverze až po uhrazení", async () => {
  const store = createFakeStore();
  unlinkedCheckout(store);

  // Objednáno, nezaplaceno. Děkovací stránka o platbě netvrdí nic.
  const unpaid = createOrderHarness({
    store,
    document: paidDocument({ flags: 1, date_paid: "0000-00-00" }),
  });
  const link = await unpaid.link({ document_id: "777" }, CHECKOUT_COOKIE);
  assert.equal(link.body.outcome, "linked");
  assert.equal(link.body.state, "awaiting_payment");
  assert.deepEqual(unpaid.ga4Sent, []);
  assert.equal(store.conversions.size, 0, "nezaplacená objednávka nemá v outboxu co dělat");

  // Za dva dny platba dorazí a s ní webhook. Atribuce na doklad čeká.
  const webhook = createWebhookHarness({ store });
  await webhook.call();

  assert.equal(webhook.ga4Sent.length, 1);
  assert.equal(webhook.metaSent.length, 1);
  assert.equal(store.conversions.get(777)?.ga4_status, "sent");
  assert.equal(store.conversions.get(777)?.meta_status, "sent");
});

test("PURCHASE 46: návrat bez cookie (jiné zařízení) nic nespojí a o platbě nic neprozradí", async () => {
  const webhook = createWebhookHarness();
  unlinkedCheckout(webhook.store);
  await webhook.call();

  const order = createOrderHarness({ store: webhook.store });
  const result = await order.link({ document_id: "777" }, "");

  assert.deepEqual(result.body, { ok: false, error: "no_checkout", state: null });
  assert.deepEqual(order.ga4Sent, []);
  assert.deepEqual(order.metaSent, []);
  // Atribuce zůstala nespojená a konverze dál čeká - nic se nepřiřadilo
  // podle času ani podle částky.
  assert.equal(webhook.store.attributions.get(CHECKOUT_IN_PROGRESS)?.document_id, null);
  assert.equal(webhook.store.conversions.get(777)?.ga4_status, "deferred");
});

test("PURCHASE 47: několikrát obnovená děkovací stránka spojí doklad i odešle konverzi jen jednou", async () => {
  const webhook = createWebhookHarness();
  unlinkedCheckout(webhook.store);
  await webhook.call();

  const order = createOrderHarness({ store: webhook.store });
  const first = await order.link({ document_id: "777" }, CHECKOUT_COOKIE);
  const second = await order.link({ document_id: "777" }, CHECKOUT_COOKIE);
  const third = await order.link({ document_id: "777" }, CHECKOUT_COOKIE);

  assert.equal(first.body.outcome, "linked");
  assert.equal(second.body.outcome, "already_linked");
  assert.equal(third.body.outcome, "already_linked");
  // Stav platby se přitom vypíše pokaždé - je to její doklad.
  assert.equal(third.body.state, "paid");
  assert.equal(order.ga4Sent.length, 1);
  assert.equal(order.metaSent.length, 1);
});

test("PURCHASE 48: cizí, neexistující ani starý doklad si prohlížeč nepřihlásí", async () => {
  const cases: Array<[string, HarnessOptions, string]> = [
    ["doklad, který v SimpleShopu není", { document: null }, "unknown_document"],
    ["doklad s jinou částkou", { document: paidDocument({ total: "1490.00" }) }, "document_mismatch"],
    ["doklad v jiné měně", { document: paidDocument({ currency: "EUR" }) }, "document_mismatch"],
    ["stornovaný doklad", { document: paidDocument({ storno: true }) }, "document_not_an_order"],
    ["opravný daňový doklad", { document: paidDocument({ type: 32 }) }, "document_not_an_order"],
    ["doklad z minulého měsíce", { document: paidDocument({ date_created: "2026-11-01" }) }, "document_too_old"],
  ];

  for (const [label, options, expected] of cases) {
    const order = createOrderHarness(options);
    unlinkedCheckout(order.store);

    const result = await order.link({ document_id: "777" }, CHECKOUT_COOKIE);
    assert.deepEqual(result.body, { ok: false, error: expected, state: null }, label);
    // Ani v jednom případě se nic nespojilo a nic neodeslalo.
    assert.equal(order.store.attributions.get(CHECKOUT_IN_PROGRESS)?.document_id, null, label);
    assert.deepEqual(order.ga4Sent, [], label);
  }
});

test("PURCHASE 49: stav platby se řekne jen prohlížeči, kterému doklad patří", async () => {
  const order = createOrderHarness();
  attributionFor(order.store, { checkout_id: "1".repeat(32), document_id: 777 });
  attributionFor(order.store, { checkout_id: "2".repeat(32), document_id: null });

  const stranger = await order.link({ document_id: "777" }, `${CHECKOUT_COOKIE_NAME}=${"2".repeat(32)}`);
  assert.deepEqual(stranger.body, { ok: false, outcome: "conflict", state: null });

  const owner = await order.link({ document_id: "777" }, `${CHECKOUT_COOKIE_NAME}=${"1".repeat(32)}`);
  assert.equal(owner.body.outcome, "already_linked");
  assert.equal(owner.body.state, "paid");

  // Cookie, ke které v databázi nic není (vymyšlená, nebo po úklidu).
  const nobody = await order.link({ document_id: "777" }, `${CHECKOUT_COOKIE_NAME}=${"9".repeat(32)}`);
  assert.deepEqual(nobody.body, { ok: false, error: "unknown_checkout", state: null });
});

test("PURCHASE 50: odložená konverze bez souhlasu se po spojení neodešle, jen uzavře", async () => {
  const webhook = createWebhookHarness();
  unlinkedCheckout(webhook.store, {
    consent_analytics: false,
    consent_marketing: false,
    ga_client_id: null,
    ga_session_id: null,
    fbp: null,
    client_ip: null,
    client_user_agent: null,
  });

  await webhook.call();
  assert.equal(webhook.store.conversions.get(777)?.ga4_status, "deferred");

  const order = createOrderHarness({ store: webhook.store });
  await order.link({ document_id: "777" }, CHECKOUT_COOKIE);

  assert.deepEqual(order.ga4Sent, [], "zaplacení není analytický souhlas");
  assert.deepEqual(order.metaSent, [], "zaplacení není marketingový souhlas");
  assert.equal(webhook.store.conversions.get(777)?.ga4_status, "skipped_no_consent");
  assert.equal(webhook.store.conversions.get(777)?.meta_status, "skipped_no_consent");
});

test("PURCHASE 51: webhook a návratová stránka současně neodešlou konverzi dvakrát", async () => {
  const store = createFakeStore();
  unlinkedCheckout(store);
  const webhook = createWebhookHarness({ store });
  const order = createOrderHarness({ store });

  // Konverze už existuje a čeká na atribuci.
  await webhook.call();
  assert.equal(store.conversions.get(777)?.ga4_status, "deferred");

  // Spoj a další doručení webhooku ve stejném okamžiku.
  await Promise.all([order.link({ document_id: "777" }, CHECKOUT_COOKIE), webhook.call()]);

  const duringRace = order.ga4Sent.length + webhook.ga4Sent.length;
  assert.ok(duringRace <= 1, `nikdy dvakrát, odesláno ${duringRace}`);

  // Co v souběhu nestihlo odejít, odejde při dalším doručení - a právě
  // jednou. Nic se neztratí a nic se nezdvojí.
  await webhook.call();
  assert.equal(order.ga4Sent.length + webhook.ga4Sent.length, 1);
  assert.equal(order.metaSent.length + webhook.metaSent.length, 1);
  assert.equal(store.conversions.get(777)?.ga4_status, "sent");
  assert.equal(store.conversions.get(777)?.meta_status, "sent");
});

test("PURCHASE 52: děkovací stránka tvrdí zaplaceno jedině podle odpovědi serveru", () => {
  const component = code(readSource("../../components/cookbooks/OrderReturn.tsx"));
  const page = code(readSource("../../app/dekujeme/vanocni-kucharka/page.tsx"));

  // Věta o potvrzené platbě je v komponentě právě jednou a až za
  // podmínkou na stav, který přišel ze serveru.
  assert.equal((component.match(/Platba je potvrzená/g) ?? []).length, 1);
  assert.ok(component.includes('state === "paid"'));
  assert.ok(component.indexOf('state === "paid"') < component.indexOf("Platba je potvrzená"));

  // Nadpis stránky mluví o objednávce, ne o platbě, a sama stránka o
  // platbě netvrdí nic - ani když se na ni přijde z platební brány.
  assert.ok(page.includes("Děkujeme, objednávka je přijatá"));
  assert.ok(!/zaplaceno|zaplacen[áé]|Platba je potvrzená/i.test(page));

  // A pořád tam není nic, co by mohlo vykázat konverzi, ani odkaz na PDF.
  for (const needle of ["fbq", "gtag(", "dataLayer", "mp/collect", "graph.facebook.com", ".pdf"]) {
    assert.ok(!component.includes(needle), needle);
    assert.ok(!page.includes(needle), needle);
  }
});

// ---------------------------------------------------------------------
// 14. Vlastnictví dokladu, strop na zkoušení a doprocesování

test("PURCHASE 53: bez důkazu o objednání se nespojí nic a SimpleShopu se ani nevolá", async () => {
  const order = createOrderHarness();
  unlinkedCheckout(order.store);

  const cases: Array<[string, Record<string, unknown>]> = [
    ["úplně bez zprávy od SimpleShopu", {}],
    ["bez UUID objednávky", { value: 197, currency: "CZK" }],
    ["s cizí částkou", { ...ORDER_PROOF, value: 1490 }],
    ["s cizí měnou", { ...ORDER_PROOF, currency: "EUR" }],
    ["s nesmyslným UUID", { ...ORDER_PROOF, order_uuid: "x" }],
  ];

  for (const [label, extra] of cases) {
    const result = await order.linkRaw({ document_id: "777", ...extra }, CHECKOUT_COOKIE);
    assert.deepEqual(result.body, { ok: false, error: "no_order_proof", state: null }, label);
    assert.equal(order.store.attributions.get(CHECKOUT_IN_PROGRESS)?.document_id, null, label);
  }

  // A hlavně: ani jeden takový požadavek se SimpleShopu na nic nezeptal,
  // takže se přes něj nedá jejich API ani vytěžovat.
  assert.equal(order.store.deliveries.filter((entry) => entry.event === "link").length, 0);
});

test("PURCHASE 54: doklad starší než nákupní proces si prohlížeč nepřihlásí", async () => {
  // Útočník otevře formulář až potom, co kupující objednala. Má platnou
  // cookie, má vlastní objednávku - a přesto se k cizímu dokladu nedostane.
  const order = createOrderHarness({ document: paidDocument({ date_created: "2026-12-02 09:15:00" }) });
  unlinkedCheckout(order.store, { created_at: "2026-12-03T10:00:00.000Z" });

  const result = await order.link({ document_id: "777" }, CHECKOUT_COOKIE);

  assert.deepEqual(result.body, { ok: false, error: "document_predates_checkout", state: null });
  assert.equal(order.store.attributions.get(CHECKOUT_IN_PROGRESS)?.document_id, null);
  assert.deepEqual(order.ga4Sent, []);

  // Doklad bez data vzniku se nepřihlásí taky: neznámý původ není důvod.
  const unknown = createOrderHarness({ document: paidDocument({ date_created: "0000-00-00" }) });
  unlinkedCheckout(unknown.store);
  const blind = await unknown.link({ document_id: "777" }, CHECKOUT_COOKIE);
  assert.deepEqual(blind.body, { ok: false, error: "document_predates_checkout", state: null });
});

test("PURCHASE 55: zkoušení čísel dokladů dojde po třech pokusech", async () => {
  const order = createOrderHarness({ document: null });
  unlinkedCheckout(order.store);

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const result = await order.link({ document_id: String(700 + attempt) }, CHECKOUT_COOKIE);
    assert.deepEqual(result.body, { ok: false, error: "unknown_document", state: null }, `pokus ${attempt}`);
  }

  // Čtvrtý pokus se na SimpleShop už neptá a neřekne ani "neexistuje".
  const stopped = await order.link({ document_id: "704" }, CHECKOUT_COOKIE);
  assert.deepEqual(stopped.body, { ok: false, error: "too_many_attempts", state: null });
  assert.equal(order.store.deliveries.filter((entry) => entry.event === "link").length, 3);

  // Jiný nákupní proces má svůj vlastní strop - strop je na proces, ne na web.
  const second = "b".repeat(32);
  attributionFor(order.store, { checkout_id: second, document_id: null });
  const fresh = await order.link({ document_id: "705" }, `${CHECKOUT_COOKIE_NAME}=${second}`);
  assert.deepEqual(fresh.body, { ok: false, error: "unknown_document", state: null });
});

test("PURCHASE 56: denní doprocesování doručí odloženou konverzi a po lhůtě ji uzavře", async () => {
  const store = createFakeStore();
  const webhook = createWebhookHarness({ store });

  // Zaplaceno, ale kupující se zatím nevrátila.
  await webhook.call();
  assert.equal(store.conversions.get(777)?.ga4_status, "deferred");

  const ga4Sent: unknown[] = [];
  const metaSent: unknown[] = [];
  const sweepDependencies = {
    store,
    config: CONFIG,
    verify: ((input: never, config: never, env: never) =>
      verifyPaidDocument(input, config, env, documentDependencies({}))) as never,
    dispatchDependencies: {
      sendGa4: (async () => {
        ga4Sent.push(1);
        return { ok: true, status: 204 } as never;
      }) as never,
      sendMeta: (async () => {
        metaSent.push(1);
        return { ok: true, status: 200, eventsReceived: 1 } as never;
      }) as never,
    },
    env: ENV,
  };

  // 1. Atribuce mezitím dorazila (spoj vznikl z návratové stránky).
  attributionFor(store, { document_id: 777 });
  const first = await sweepPendingConversions(sweepDependencies);
  assert.equal(first.examined, 1);
  assert.equal(first.dispatched, 1);
  assert.equal(ga4Sent.length, 1);
  assert.equal(store.conversions.get(777)?.ga4_status, "sent");

  // 2. Hotovou konverzi už další běh nevezme - není co doručovat.
  assert.equal((await sweepPendingConversions(sweepDependencies)).examined, 0);
  assert.equal(ga4Sent.length, 1);

  // 3. Konverze, ke které atribuce nikdy nedorazila, se po lhůtě uzavře.
  const orphan = createFakeStore();
  const orphanWebhook = createWebhookHarness({ store: orphan });
  await orphanWebhook.call();
  orphan.conversions.get(777)!.created_at = new Date(Date.now() - ATTRIBUTION_GRACE_MS - 60_000).toISOString();

  await sweepPendingConversions({ ...sweepDependencies, store: orphan });

  assert.equal(orphan.conversions.get(777)?.ga4_status, "skipped_no_attribution");
  assert.equal(orphan.conversions.get(777)?.meta_status, "skipped_no_attribution");
  assert.equal(ga4Sent.length, 1, "nic se nevymyslelo a nic neodeslalo");
});

test("PURCHASE 57: testovací objednávka se na Graph API nedostane žádnou cestou", async () => {
  const dispatchSource = code(readSource("./dispatch.ts"));

  // V kódu Mety není žádná větev, která by u testovacího dokladu volala
  // odesílání - ani s test_event_code.
  assert.ok(dispatchSource.includes('if (payment.isTest) return { status: "skipped_test" };'));

  const store = createFakeStore();
  attributionFor(store);
  const payment = { ...verifiedPayment(), isTest: true };
  await pendingConversion(store, payment);

  let metaCalls = 0;
  const outcomes = await dispatchConversion(
    payment,
    { ...CONFIG, meta: { ...CONFIG.meta, testEventCode: "TEST12345" } },
    {
      store,
      validateGa4: (async () => ({ status: 200, validationMessages: [] })) as never,
      sendGa4: (async () => {
        throw new Error("ostré GA4 se u testovací objednávky volat nesmí");
      }) as never,
      sendMeta: (async () => {
        metaCalls += 1;
        return { ok: true, status: 200, eventsReceived: 1 } as never;
      }) as never,
    },
    { ...ENV, PURCHASE_ALLOW_TEST_DISPATCH: "1" },
  );

  assert.equal(metaCalls, 0);
  assert.equal(outcomes.find((entry) => entry.channel === "meta")?.status, "skipped_test");
});

// ---------------------------------------------------------------------
// 17. Tvary cookies Mety
//
// Meta mezitím připojila k `_fbp` pátou část (appendix) a `fbclid` je dnes
// dlouhý base64url řetězec. Čtyřdílný vzor takovou cookie zahodil, takže
// atribuce vedla `fbp: null`, přestože cookie v prohlížeči byla.

async function storedAttribution(body: Record<string, unknown>): Promise<AttributionRow> {
  const store = createFakeStore();
  await handleCheckoutAttributionStart(
    new Request("https://web.fitbezcasu.cz/api/checkout-attribution", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        product_key: "vanocni-kucharka",
        consent: { analytics: true, marketing: true },
        ...body,
      }),
    }),
    { store },
  );
  return [...store.attributions.values()][0];
}

test("PURCHASE 58: přijímají se čtyřdílné i dnešní pětidílné _fbp a _fbc, a to beze změny", async () => {
  // Skutečný tvar z prohlížeče na web.fitbezcasu.cz (2026-12-04):
  // fb.<subdomainIndex>.<čas>.<náhodné číslo>.<appendix>.
  const peticlenne = "fb.1.1796381326258.1116263150.AQEAAQMB";
  assert.equal((await storedAttribution({ fbp: peticlenne })).fbp, peticlenne);

  // Starší čtyřdílný tvar platí dál - tohle je ta regrese, kterou nesmíme udělat.
  const ctyrclenne = "fb.1.1796338011000.1116263150";
  assert.equal((await storedAttribution({ fbp: ctyrclenne })).fbp, ctyrclenne);

  // Dokumentace Mety mapuje `com` na 0 a `www.example.com` na 2, takže
  // subdomainIndex není jen 1 nebo 2.
  assert.equal((await storedAttribution({ fbp: "fb.0.1796338011000.1116263150" })).fbp, "fb.0.1796338011000.1116263150");
  assert.equal((await storedAttribution({ fbp: "fb.2.1796338011000.1116263150.AQEAAQMB" })).fbp, "fb.2.1796338011000.1116263150.AQEAAQMB");

  // _fbc s dnešním dlouhým fbclid i s připojeným appendixem.
  const fbclid = "IwZXh0bgNhZW0CMTEAAR1-aBcDeF_gHiJkLmNoPqRsTuVwXyZ0123456789abcdefghijklmnop";
  const fbc = `fb.1.1796381326258.${fbclid}`;
  assert.equal((await storedAttribution({ fbc })).fbc, fbc);
  assert.equal((await storedAttribution({ fbc: `${fbc}.AQEAAQMB` })).fbc, `${fbc}.AQEAAQMB`);

  // Co není v Metou dokumentovaném tvaru, se neukládá.
  assert.equal((await storedAttribution({ fbp: "neco-uplne-jineho" })).fbp, null);
  assert.equal((await storedAttribution({ fbp: "fb.1.123.1116263150" })).fbp, null, "čas musí být v milisekundách");
  assert.equal((await storedAttribution({ fbp: "fb.1.1796338011000.a.b.c.d" })).fbp, null, "šest částí není tvar Mety");

  // Příliš dlouhá hodnota se NEUSEKNE - uloží se null. Useknuté click ID
  // není kratší verze téhož, je to jiná hodnota, kterou by Meta nespárovala.
  const prilisDlouhe = `fb.1.1796338011000.${"a".repeat(600)}`;
  assert.equal((await storedAttribution({ fbc: prilisDlouhe })).fbc, null);
  assert.equal((await storedAttribution({ fbp: `fb.1.1796338011000.${"a".repeat(200)}` })).fbp, null);

  // Podmínka marketingového souhlasu platí dál i pro nový tvar.
  const store = createFakeStore();
  await handleCheckoutAttributionStart(
    new Request("https://web.fitbezcasu.cz/api/checkout-attribution", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        product_key: "vanocni-kucharka",
        fbp: peticlenne,
        fbc,
        consent: { analytics: true, marketing: false },
      }),
    }),
    { store },
  );
  const bezSouhlasu = [...store.attributions.values()][0];
  assert.equal(bezSouhlasu.fbp, null, "bez marketingového souhlasu se _fbp neukládá ani v novém tvaru");
  assert.equal(bezSouhlasu.fbc, null);
});

test("PURCHASE 59: pětidílné _fbp projde z cookie až do payloadu pro Metu beze změny", async () => {
  const peticlenne = "fb.1.1796381326258.1116263150.AQEAAQMB";

  // 1. Prohlížeč: cookie se přečte celá, nic se neuřízne.
  const identifiers = collectCheckoutIdentifiers({
    cookieHeader: `_ga=GA1.1.111.222; _fbp=${peticlenne}`,
    search: "",
    referrer: "",
    pathname: "/objednavka/vanocni-kucharka",
    measurementId: GA4_MEASUREMENT_ID,
    now: 1796381326258,
  });
  assert.equal(identifiers.fbp, peticlenne);

  // 2. Server: uloží se přesně to, co přišlo.
  const row = await storedAttribution({ fbp: identifiers.fbp });
  assert.equal(row.fbp, peticlenne);

  // 3. Meta: tatáž hodnota, nehashovaná, v user_data.
  const payload = buildMetaPurchasePayload(
    {
      eventId: buildMetaEventId(13523743),
      eventTime: new Date("2026-12-04T10:51:00.000Z"),
      eventSourceUrl: "https://web.fitbezcasu.cz/objednavka/vanocni-kucharka",
      transactionId: "20260042",
      value: 197,
      currency: "CZK",
      items: [findProductRuleByKey("vanocni-kucharka")!.item],
      email: null,
      fbp: row.fbp,
      fbc: null,
      clientIpAddress: null,
      clientUserAgent: null,
    },
    null,
  );
  const userData = (payload.data[0] as Record<string, unknown>).user_data as Record<string, unknown>;
  assert.equal(userData.fbp, peticlenne);
});

// ---------------------------------------------------------------------
// 18. Průběžné doplňování atribuce
//
// Doklad 13525438 (první zákaznice z čistého prohlížeče) skončil s
// procesem, ve kterém nebyl ani jeden identifikátor: souhlas padl těsně
// před snímkem a GA4 ani pixel ještě nestihly založit cookies. Snímek se
// proto pořizuje opakovaně a tahle sekce hlídá, že doplňování nic
// nerozbije.

async function startCall(
  store: ReturnType<typeof createFakeStore>,
  body: Record<string, unknown>,
  cookie?: string,
) {
  const response = await handleCheckoutAttributionStart(
    new Request("https://web.fitbezcasu.cz/api/checkout-attribution", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "user-agent": "Mozilla/5.0",
        "x-forwarded-for": "203.0.113.9",
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify({
        product_key: "vanocni-kucharka",
        consent: { analytics: true, marketing: true },
        ...body,
      }),
    }),
    { store },
  );

  const setCookie = response.headers.get("set-cookie");
  const match = setCookie ? new RegExp(`${CHECKOUT_COOKIE_NAME}=([0-9a-f]{32})`).exec(setCookie) : null;
  return {
    response,
    payload: (await response.json()) as Record<string, unknown>,
    checkoutId: match ? match[1] : null,
    setCookie,
  };
}

test("PURCHASE 60: cookies, které vzniknou až po založení procesu, se do něj doplní", async () => {
  const store = createFakeStore();

  // 1. První snímek z čistého prohlížeče: souhlas je, ale GA4 ani pixel
  //    ještě žádnou cookie nezaložily. Přesně tahle chvíle připravila
  //    doklad 13525438 o obě konverze.
  const first = await startCall(store, {});
  assert.equal(first.payload.outcome, "created");
  assert.ok(first.checkoutId, "první snímek zakládá proces a vrací cookie");
  assert.equal(store.attributions.size, 1);

  const created = store.attributions.get(first.checkoutId!)!;
  assert.equal(created.ga_client_id, null);
  assert.equal(created.fbp, null);

  // 2. O chvíli později cookies existují. Prohlížeč pošle snímek znovu, a
  //    to i s cookie procesu.
  const second = await startCall(
    store,
    {
      ga_client_id: "1796338011.1796338011",
      ga_session_id: "1796338011",
      fbp: "fb.1.1796381326258.1116263150.AQEAAQMB",
    },
    `${CHECKOUT_COOKIE_NAME}=${first.checkoutId}`,
  );

  assert.equal(second.payload.outcome, "updated");
  assert.equal(second.setCookie, null, "tentýž proces nedostává novou cookie");
  assert.equal(store.attributions.size, 1, "doplnění nesmí založit druhý proces");

  const filled = store.attributions.get(first.checkoutId!)!;
  assert.equal(filled.ga_client_id, "1796338011.1796338011");
  assert.equal(filled.ga_session_id, "1796338011");
  assert.equal(filled.fbp, "fb.1.1796381326258.1116263150.AQEAAQMB");
  assert.equal(filled.client_ip, "203.0.113.9");
  assert.equal(filled.document_id, null);
});

test("PURCHASE 61: pozdější prázdný snímek nepřepíše, co už víme", async () => {
  const store = createFakeStore();
  const first = await startCall(store, {
    ga_client_id: "1796338011.1796338011",
    fbp: "fb.1.1796338011000.1116263150",
    utm: { source: "facebook", medium: "paid" },
  });
  const cookie = `${CHECKOUT_COOKIE_NAME}=${first.checkoutId}`;

  // Jiný tab, chvilkové selhání čtení cookies - prostě přijde prázdno.
  // Useknutá atribuce je horší než žádný další snímek.
  await startCall(store, { ga_client_id: null, fbp: null, utm: {} }, cookie);

  const row = store.attributions.get(first.checkoutId!)!;
  assert.equal(row.ga_client_id, "1796338011.1796338011");
  assert.equal(row.fbp, "fb.1.1796338011000.1116263150");
  assert.equal(row.utm_source, "facebook");

  // Hodnota, která doteď chyběla, se ale doplnit smí.
  await startCall(store, { ga_session_id: "1796338011" }, cookie);
  assert.equal(store.attributions.get(first.checkoutId!)!.ga_session_id, "1796338011");
});

test("PURCHASE 62: odvolaný souhlas identifikátory smaže, i když jsou platné", async () => {
  const store = createFakeStore();
  const first = await startCall(store, {
    ga_client_id: "1796338011.1796338011",
    ga_session_id: "1796338011",
    fbp: "fb.1.1796338011000.1116263150",
    fbc: "fb.1.1796338011000.AbCdEf-123_456",
  });
  const cookie = `${CHECKOUT_COOKIE_NAME}=${first.checkoutId}`;
  assert.equal(store.attributions.get(first.checkoutId!)!.client_ip, "203.0.113.9");

  // Kupující otevře nastavení a marketing odvolá. Souhlas je silnější než
  // úplnost dat: Meta nesmí dostat nic, čím by ji spárovala.
  await startCall(store, { consent: { analytics: true, marketing: false } }, cookie);

  const afterMarketing = store.attributions.get(first.checkoutId!)!;
  assert.equal(afterMarketing.fbp, null);
  assert.equal(afterMarketing.fbc, null);
  assert.equal(afterMarketing.client_ip, null, "IP je osobní údaj");
  assert.equal(afterMarketing.client_user_agent, null);
  assert.equal(afterMarketing.consent_marketing, false);
  assert.equal(afterMarketing.ga_client_id, "1796338011.1796338011", "analytika souhlas má dál");

  await startCall(store, { consent: { analytics: false, marketing: false } }, cookie);
  const afterAnalytics = store.attributions.get(first.checkoutId!)!;
  assert.equal(afterAnalytics.ga_client_id, null);
  assert.equal(afterAnalytics.ga_session_id, null);
  assert.equal(afterAnalytics.consent_analytics, false);
  assert.equal(store.attributions.size, 1, "odvolání souhlasu nezakládá nový proces");
});

test("PURCHASE 63: proces, který už má doklad, se nedoplňuje - další nákup dostane vlastní", async () => {
  const store = createFakeStore();
  const linked = attributionFor(store, { fbp: null });
  const cookie = `${CHECKOUT_COOKIE_NAME}=${linked.checkout_id}`;

  const again = await startCall(store, { fbp: "fb.1.1796381326258.1116263150.AQEAAQMB" }, cookie);

  assert.equal(again.payload.outcome, "created");
  assert.ok(again.checkoutId, "nový nákup potřebuje vlastní proces");
  assert.notEqual(again.checkoutId, linked.checkout_id);
  assert.equal(
    store.attributions.get(linked.checkout_id)!.fbp,
    null,
    "pod odeslanou konverzí se atribuce nemění",
  );
  assert.equal(store.attributions.size, 2);
});

test("PURCHASE 64: fbclid a UTM ze vstupní stránky dojdou až k objednávce", async () => {
  // Reklama přistane na prodejní stránce; na /objednavka/… už v adrese nic není.
  const landing = readLandingParamsFromSearch(
    "?fbclid=IwAR2abcDEF-ghi_JKL.mno&utm_source=facebook&utm_medium=paid&utm_campaign=vanoce",
  );
  assert.equal(landing.fbclid, "IwAR2abcDEF-ghi_JKL.mno");
  assert.equal(landing.utmSource, "facebook");

  const identifiers = collectCheckoutIdentifiers({
    cookieHeader: "",
    search: "",
    referrer: "https://web.fitbezcasu.cz/kucharky/vanocni-kucharka",
    pathname: "/objednavka/vanocni-kucharka",
    measurementId: GA4_MEASUREMENT_ID,
    now: 1796381326258,
    landing,
  });

  // Přesně tvar, který Meta dokumentuje: fb.1.<čas>.<fbclid>.
  assert.equal(identifiers.fbc, "fb.1.1796381326258.IwAR2abcDEF-ghi_JKL.mno");
  assert.equal(identifiers.utmSource, "facebook");
  assert.equal(identifiers.utmCampaign, "vanoce");

  // Cookie pixelu má přednost před skládáním z fbclid.
  const withCookie = collectCheckoutIdentifiers({
    cookieHeader: "_fbc=fb.1.1796338011000.zCookie_123",
    search: "",
    referrer: "",
    pathname: "/objednavka/vanocni-kucharka",
    measurementId: GA4_MEASUREMENT_ID,
    now: 1796381326258,
    landing,
  });
  assert.equal(withCookie.fbc, "fb.1.1796338011000.zCookie_123");

  // Adresa téhle stránky přebíjí zapamatovanou kampaň.
  const direct = collectCheckoutIdentifiers({
    cookieHeader: "",
    search: "?utm_source=newsletter",
    referrer: "",
    pathname: "/objednavka/vanocni-kucharka",
    measurementId: GA4_MEASUREMENT_ID,
    now: 1796381326258,
    landing,
  });
  assert.equal(direct.utmSource, "newsletter");
  assert.equal(direct.utmCampaign, "vanoce", "co v adrese není, zůstává ze vstupu");

  // Nesmysl v adrese se nepřenáší a nic se nedoplňuje.
  assert.equal(readLandingParamsFromSearch("?fbclid=" + "x".repeat(401)).fbclid, null);
  assert.equal(readLandingParamsFromSearch("").fbclid, null);
  assert.deepEqual(mergeLandingParams(landing, EMPTY_LANDING_PARAMS), landing);
});

test("PURCHASE 65: doplněná atribuce doručí konverzi právě jednou", async () => {
  const webhook = createWebhookHarness();
  // Proces prvního návštěvníka: souhlas má, identifikátory zatím ne.
  unlinkedCheckout(webhook.store, {
    ga_client_id: null,
    ga_session_id: null,
    fbp: null,
    client_ip: null,
    client_user_agent: null,
  });

  // 1. Webhook o úhradě dorazí dřív, než se kupující vrátí.
  await webhook.call();
  assert.equal(webhook.store.conversions.get(777)?.ga4_status, "deferred");

  // 2. Mezitím se v prohlížeči objeví cookies a snímek je doplní.
  const updated = await startCall(
    webhook.store,
    { ga_client_id: "1796338011.1796338011", fbp: "fb.1.1796381326258.1116263150.AQEAAQMB" },
    CHECKOUT_COOKIE,
  );
  assert.equal(updated.payload.outcome, "updated");
  assert.equal(webhook.store.attributions.size, 1);

  // 3. Návrat na děkovací stránku: konverze odejde, a to s tím, co se
  //    doplnilo - právě o tohle celé doplňování jde.
  const order = createOrderHarness({ store: webhook.store });
  const linked = await order.link({ document_id: "777" }, CHECKOUT_COOKIE);
  assert.equal(linked.body.ok, true);
  assert.equal(order.ga4Sent.length, 1);
  assert.equal(order.metaSent.length, 1);
  assert.equal(order.ga4Sent[0].clientId, "1796338011.1796338011");
  assert.equal(order.metaSent[0].fbp, "fb.1.1796381326258.1116263150.AQEAAQMB");

  // 4. Další snímek, další načtení stránky ani další webhook nic nepřidají.
  await startCall(
    webhook.store,
    { ga_client_id: "1796338011.1796338011", fbp: "fb.1.1796381326258.1116263150.AQEAAQMB" },
    CHECKOUT_COOKIE,
  );
  await order.link({ document_id: "777" }, CHECKOUT_COOKIE);
  await webhook.call();
  assert.equal(order.ga4Sent.length, 1, "právě jedna konverze v GA4");
  assert.equal(order.metaSent.length, 1, "právě jedna konverze v Metě");
  assert.deepEqual(webhook.ga4Sent, []);
  assert.equal(webhook.store.conversions.size, 1);
});

test("PURCHASE 66: poslední snímek odchází tak, aby přežil odchod na platební bránu", async () => {
  const guard = code(readSource("../../components/analytics/simpleshop-purchase-guard.tsx"));
  const component = code(readSource("../../components/analytics/checkout-attribution.tsx"));

  // Pojistka musí zprávu přeposlat DŘÍV, než umlčí ostatní posluchače -
  // po `stopImmediatePropagation()` už se k ní nikdo jiný nedostane.
  const dispatchAt = guard.indexOf("dispatchEvent");
  const stopAt = guard.indexOf("stopImmediatePropagation");
  assert.ok(dispatchAt > 0, "pojistka musí zprávu přeposlat vlastní událostí");
  assert.ok(stopAt > 0, "blokace předčasného Purchase musí zůstat");
  assert.ok(dispatchAt < stopAt, "přeposlat se musí dřív, než se ostatní umlčí");

  // Běžný fetch se při odchodu na bránu zruší; beacon ne.
  assert.match(component, /navigator\.sendBeacon/);
  assert.match(component, /application\/json/, "endpoint jiný content type odmítne (415)");
  assert.match(component, /keepalive: true/, "záloha, když beacon selže");
});

test("PURCHASE 67: session_id se přečte i z dnešního tvaru GS2", async () => {
  // Starší tvar platí dál - tohle je regrese, kterou nesmíme udělat.
  assert.equal(parseGaSessionId("GS1.1.1796338011.3.1.1796338050.0.0.0"), "1796338011");

  // Skutečný tvar z prohlížeče 4. 12. 2026: tři části, třetí je `$`-seznam.
  assert.equal(parseGaSessionId("GS2.1.s1796393054$o1$g0$t1796393054$j60$l0$h0"), "1796393054");
  assert.equal(parseGaSessionId("GS2.1.s1796393054"), "1796393054");

  // Nesmysly se nedoplňují.
  assert.equal(parseGaSessionId("GS2.1.o1$g0"), null);
  assert.equal(parseGaSessionId("GS2.1.s$o1"), null);
  assert.equal(parseGaSessionId("GS2.1"), null);
  assert.equal(parseGaSessionId(null), null);

  // A projde to celou cestou až do uloženého procesu.
  const identifiers = collectCheckoutIdentifiers({
    cookieHeader: "_ga=GA1.1.397770357.1796393054; _ga_FL220KZZ8C=GS2.1.s1796393054$o1$g0$t1796393054$j60$l0$h0",
    search: "",
    referrer: "",
    pathname: "/objednavka/vanocni-kucharka",
    measurementId: GA4_MEASUREMENT_ID,
    now: 1796393054000,
  });
  assert.equal(identifiers.gaClientId, "397770357.1796393054");
  assert.equal(identifiers.gaSessionId, "1796393054");

  const row = await storedAttribution({
    ga_client_id: identifiers.gaClientId,
    ga_session_id: identifiers.gaSessionId,
  });
  assert.equal(row.ga_session_id, "1796393054");
});

// ---------------------------------------------------------------------
// 18. Diagnostika: proč se spoj nepovedl

test("PURCHASE 68: každé odmítnuté přihlášení dokladu nechá v logu důvod", async () => {
  const createdAt = new Date(FIXED_NOW.getTime() - 5 * 60 * 1000).toISOString();

  // Každá větev zvlášť, protože každá odpadá v jiném místě obsluhy a
  // právě to je ta informace, která nám u ztracených objednávek chyběla.
  const cases: Array<{ duvod: string; doklad: number | null; pripravit: () => Promise<Record<string, unknown>> }> = [
    {
      duvod: "no_checkout",
      doklad: null,
      pripravit: async () => {
        const order = createOrderHarness();
        unlinkedCheckout(order.store, { created_at: createdAt });
        await order.link({ document_id: "777" }, "");
        return { deliveries: order.store.deliveries };
      },
    },
    {
      duvod: "no_document_id",
      doklad: null,
      pripravit: async () => {
        const order = createOrderHarness();
        unlinkedCheckout(order.store, { created_at: createdAt });
        // Přesně to, co SimpleShop pošle, když do adresy nic nedosadí.
        await order.link({ document_id: "{id}" }, CHECKOUT_COOKIE);
        return { deliveries: order.store.deliveries };
      },
    },
    {
      duvod: "unknown_checkout",
      doklad: 777,
      pripravit: async () => {
        const order = createOrderHarness();
        await order.link({ document_id: "777" }, `${CHECKOUT_COOKIE_NAME}=${"c".repeat(32)}`);
        return { deliveries: order.store.deliveries };
      },
    },
    {
      duvod: "no_order_proof",
      doklad: 777,
      pripravit: async () => {
        const order = createOrderHarness();
        unlinkedCheckout(order.store, { created_at: createdAt });
        // Vrátila se, ale sessionStorage cestou zmizelo - tohle je ta
        // větev, kterou jsme doteď neuměli odlišit od "nevrátila se".
        await order.linkRaw({ document_id: "777" }, CHECKOUT_COOKIE);
        return { deliveries: order.store.deliveries };
      },
    },
    {
      duvod: "unknown_document",
      doklad: 777,
      pripravit: async () => {
        const order = createOrderHarness({ document: null });
        unlinkedCheckout(order.store, { created_at: createdAt });
        await order.link({ document_id: "777" }, CHECKOUT_COOKIE);
        return { deliveries: order.store.deliveries };
      },
    },
    {
      duvod: "document_predates_checkout",
      doklad: 777,
      pripravit: async () => {
        const order = createOrderHarness({ document: paidDocument({ date_created: "2026-12-02 09:15:00" }) });
        unlinkedCheckout(order.store, { created_at: "2026-12-03T10:00:00.000Z" });
        await order.link({ document_id: "777" }, CHECKOUT_COOKIE);
        return { deliveries: order.store.deliveries };
      },
    },
  ];

  for (const { duvod, doklad, pripravit } of cases) {
    const { deliveries } = (await pripravit()) as { deliveries: Array<Record<string, unknown>> };
    const rejected = deliveries.filter((entry) => entry.event === "link_rejected");

    assert.equal(rejected.length, 1, duvod);
    assert.equal(rejected[0].detail, duvod, duvod);
    assert.equal(rejected[0].outcome, "rejected", duvod);
    assert.equal(rejected[0].document_id, doklad, duvod);

    // Žádná hodnota v logu není cookie, e-mail ani celá adresa.
    const zapsano = JSON.stringify(rejected[0]);
    assert.ok(!zapsano.includes(CHECKOUT_IN_PROGRESS), `${duvod}: cookie se neloguje`);
    assert.ok(!zapsano.includes("@"), `${duvod}: žádný e-mail`);
    assert.ok(!zapsano.includes("https://"), `${duvod}: žádná adresa`);

    // Otisk ano, hodnota ne: podle něj se řádek dá spárovat s procesem.
    // U `unknown_checkout` nese prohlížeč cizí ID, a i to se jen otiskne.
    const cookieId = duvod === "unknown_checkout" ? "c".repeat(32) : CHECKOUT_IN_PROGRESS;
    if (duvod !== "no_checkout") {
      assert.equal(rejected[0].correlation_id, createHash("sha256").update(cookieId).digest("hex"), duvod);
    } else {
      assert.notEqual(rejected[0].correlation_id, null, duvod);
    }
  }
});

test("PURCHASE 69: diagnostika nesnižuje strop na zkoušení čísel dokladů", async () => {
  const order = createOrderHarness({ document: null });
  unlinkedCheckout(order.store);

  // Nejdřív tři odmítnutí, která se stropu netýkají: bez důkazu o
  // objednání se SimpleShopu nic neptáme, takže to není pokus.
  for (let index = 0; index < 3; index += 1) {
    await order.linkRaw({ document_id: String(800 + index) }, CHECKOUT_COOKIE);
  }
  assert.equal(order.store.deliveries.filter((entry) => entry.event === "link_rejected").length, 3);

  // A teprve teď tři skutečné pokusy. Kdyby se odmítnutí počítala do
  // stropu, tenhle by už byl vyčerpaný a kupující by se nepřihlásila.
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const result = await order.link({ document_id: String(700 + attempt) }, CHECKOUT_COOKIE);
    assert.deepEqual(result.body, { ok: false, error: "unknown_document", state: null }, `pokus ${attempt}`);
  }

  const stopped = await order.link({ document_id: "704" }, CHECKOUT_COOKIE);
  assert.deepEqual(stopped.body, { ok: false, error: "too_many_attempts", state: null });
  assert.equal(order.store.deliveries.filter((entry) => entry.event === "link").length, 3);
});

// ---------------------------------------------------------------------
// 19. UUID objednávky: spoj, který nepotřebuje návrat kupující

const ORDER_UUID = "9d1f4c2a-7b53-4e18-9a60-2f8c1d4e7b05";
const OTHER_UUID = "11112222-3333-4444-5555-666677778888";

async function startCheckout(
  store: ReturnType<typeof createFakeStore>,
  body: Record<string, unknown>,
  cookie?: string,
) {
  return handleCheckoutAttributionStart(
    new Request("https://web.fitbezcasu.cz/api/checkout-attribution", {
      method: "POST",
      headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
      body: JSON.stringify({ product_key: "vanocni-kucharka", consent: { analytics: true, marketing: true }, ...body }),
    }),
    { store },
  );
}

test("PURCHASE 70: UUID objednávky se uloží k procesu a první hodnota už se nepřepíše", async () => {
  const store = createFakeStore();

  // Formulář se vykreslil: proces vznikne a prohlížeč dostane cookie.
  const created = await startCheckout(store, {});
  const checkoutId = (created.headers.get("set-cookie") ?? "").split("=")[1]?.split(";")[0] ?? "";
  assert.match(checkoutId, /^[0-9a-f]{32}$/);
  const cookie = `${CHECKOUT_COOKIE_NAME}=${checkoutId}`;

  // Objednala: poslední snímek nese UUID objednávky.
  await startCheckout(store, { order: { uuid: ORDER_UUID, value: 197, currency: "CZK" } }, cookie);

  const row = store.attributions.get(checkoutId);
  assert.equal(row?.simpleshop_order_uuid, ORDER_UUID);
  assert.equal(row?.reported_value, 197);
  assert.equal(row?.reported_currency, "CZK");
  assert.equal(row?.document_id, null, "o zaplacení se tím netvrdí nic");

  // Druhé UUID z téhož procesu platí ta první hodnota.
  await startCheckout(store, { order: { uuid: OTHER_UUID, value: 197, currency: "CZK" } }, cookie);
  assert.equal(store.attributions.get(checkoutId)?.simpleshop_order_uuid, ORDER_UUID);
  assert.ok(
    store.deliveries.some((entry) => entry.event === "order_uuid" && entry.outcome === "kept_first"),
    "a je to vidět v logu",
  );

  // Nikde v logu není samotná cookie.
  const zapsano = JSON.stringify(store.deliveries);
  assert.ok(!zapsano.includes(checkoutId), "do logu jde otisk, ne cookie");
});

test("PURCHASE 71: zpráva o cizí nebo podvržené objednávce se neuloží", async () => {
  const cases: Array<[string, unknown]> = [
    ["bez UUID", { value: 197, currency: "CZK" }],
    ["UUID zkomolené", { uuid: "neco-uplne-jineho", value: 197, currency: "CZK" }],
    ["UUID delší, než má být", { uuid: `${ORDER_UUID}aaaa`, value: 197, currency: "CZK" }],
    ["cizí částka", { uuid: ORDER_UUID, value: 1490, currency: "CZK" }],
    ["cizí měna", { uuid: ORDER_UUID, value: 197, currency: "EUR" }],
    ["vůbec ne objekt", "9d1f4c2a-7b53-4e18-9a60-2f8c1d4e7b05"],
  ];

  for (const [label, order] of cases) {
    const store = createFakeStore();
    const created = await startCheckout(store, {});
    const checkoutId = (created.headers.get("set-cookie") ?? "").split("=")[1]?.split(";")[0] ?? "";
    await startCheckout(store, { order }, `${CHECKOUT_COOKIE_NAME}=${checkoutId}`);
    assert.equal(store.attributions.get(checkoutId)?.simpleshop_order_uuid, null, label);
  }
});

test("PURCHASE 72: jednu objednávku si nenárokují dva nákupní procesy", async () => {
  const store = createFakeStore();

  const first = await startCheckout(store, {});
  const firstId = (first.headers.get("set-cookie") ?? "").split("=")[1]?.split(";")[0] ?? "";
  await startCheckout(store, { order: { uuid: ORDER_UUID, value: 197, currency: "CZK" } }, `${CHECKOUT_COOKIE_NAME}=${firstId}`);

  // Jiný prohlížeč zkusí totéž UUID. Unikátní index ho odmítne a atribuce
  // zůstane u toho, kdo objednávku skutečně vytvořil.
  const second = await startCheckout(store, {});
  const secondId = (second.headers.get("set-cookie") ?? "").split("=")[1]?.split(";")[0] ?? "";
  await startCheckout(store, { order: { uuid: ORDER_UUID, value: 197, currency: "CZK" } }, `${CHECKOUT_COOKIE_NAME}=${secondId}`);

  assert.equal(store.attributions.get(firstId)?.simpleshop_order_uuid, ORDER_UUID);
  assert.equal(store.attributions.get(secondId)?.simpleshop_order_uuid, null);
  assert.ok(store.deliveries.some((entry) => entry.event === "order_uuid" && entry.outcome === "conflict"));
});

test("PURCHASE 73: UUID objednávky se uloží i bez souhlasu, ale souhlas dál rozhoduje o odeslání", async () => {
  const store = createFakeStore();
  const created = await startCheckout(store, {
    ga_client_id: "1796338011.1796338011",
    fbp: "fb.1.1796338011000.1116263150",
    consent: { analytics: false, marketing: false },
  });
  const checkoutId = (created.headers.get("set-cookie") ?? "").split("=")[1]?.split(";")[0] ?? "";

  await startCheckout(
    store,
    { consent: { analytics: false, marketing: false }, order: { uuid: ORDER_UUID, value: 197, currency: "CZK" } },
    `${CHECKOUT_COOKIE_NAME}=${checkoutId}`,
  );

  const row = store.attributions.get(checkoutId);
  // Číslo objednávky ve SimpleShopu není identifikátor kupující.
  assert.equal(row?.simpleshop_order_uuid, ORDER_UUID);
  // Ale nic, co kupující identifikuje, se neuložilo.
  assert.equal(row?.ga_client_id, null);
  assert.equal(row?.fbp, null);
  assert.equal(row?.consent_marketing, false);
});

test("PURCHASE 74: zaplacená objednávka se spojí sama, i když se kupující nikdy nevrátí", async () => {
  const store = createFakeStore();
  const webhook = createWebhookHarness({
    store,
    document: paidDocument({ X_vfjcssoid: ORDER_UUID }),
  });

  // Nákupní proces zná UUID z objednání. Děkovací stránka se nenačte ani
  // jednou - prohlížeč je dávno zavřený.
  unlinkedCheckout(store, { simpleshop_order_uuid: ORDER_UUID });

  const response = await webhook.call();
  assert.equal(response.status, 200);

  const row = store.attributions.get(CHECKOUT_IN_PROGRESS);
  assert.equal(row?.document_id, 777, "doklad se přihlásil podle UUID");
  assert.equal(store.conversions.get(777)?.ga4_status, "sent");
  assert.equal(store.conversions.get(777)?.meta_status, "sent");
  assert.equal(webhook.ga4Sent.length, 1);
  assert.equal(webhook.metaSent.length, 1);

  // Opakované doručení nespojí nic znovu a neodešle druhou konverzi.
  await webhook.call();
  assert.equal(webhook.ga4Sent.length, 1);
  assert.equal(webhook.metaSent.length, 1);
  assert.equal(
    store.deliveries.filter((entry) => entry.event === "link_by_uuid" && entry.outcome === "linked").length,
    1,
  );
});

test("PURCHASE 75: bez shody celého UUID se nespojí nic", async () => {
  // Doklad nese jiné UUID, než má proces. Částka, produkt i čas sedí - a
  // přesto se nespojuje: shoda UUID je jediné kritérium.
  const store = createFakeStore();
  const webhook = createWebhookHarness({ store, document: paidDocument({ X_vfjcssoid: OTHER_UUID }) });
  unlinkedCheckout(store, { simpleshop_order_uuid: ORDER_UUID });

  await webhook.call();

  assert.equal(store.attributions.get(CHECKOUT_IN_PROGRESS)?.document_id, null);
  assert.deepEqual(webhook.ga4Sent, []);
  assert.equal(store.conversions.get(777)?.ga4_status, "deferred", "čeká se dál na návratovou stránku");

  // A doklad úplně bez UUID se taky nikam nevloudí.
  const blind = createFakeStore();
  const second = createWebhookHarness({ store: blind, document: paidDocument() });
  unlinkedCheckout(blind, { simpleshop_order_uuid: ORDER_UUID });
  await second.call();
  assert.equal(blind.attributions.get(CHECKOUT_IN_PROGRESS)?.document_id, null);
});

test("PURCHASE 76: doprocesování spojí objednávku, kterou webhook zastihl dřív než UUID", async () => {
  // Webhook dorazil, než prohlížeč stihl UUID odeslat: konverze je
  // odložená. UUID dorazí vzápětí a noční doprocesování spoj dokončí,
  // aniž by se kdokoli vracel na náš web.
  const store = createFakeStore();
  const webhook = createWebhookHarness({ store, document: paidDocument({ X_vfjcssoid: ORDER_UUID }) });

  await webhook.call();
  assert.equal(store.conversions.get(777)?.ga4_status, "deferred");
  assert.deepEqual(webhook.ga4Sent, []);

  unlinkedCheckout(store, { simpleshop_order_uuid: ORDER_UUID });

  const { ga4Sent, metaSent, dispatchDependencies } = createSenderSpies({});
  const summary = await sweepPendingConversions({
    store,
    config: CONFIG,
    verify: (input, config, env) => verifyPaidDocument(input, config, env, documentDependencies({ document: paidDocument({ X_vfjcssoid: ORDER_UUID }) })),
    dispatchDependencies,
    env: ENV,
  });

  assert.equal(summary.dispatched, 1);
  assert.equal(store.attributions.get(CHECKOUT_IN_PROGRESS)?.document_id, 777);
  assert.equal(ga4Sent.length, 1);
  assert.equal(metaSent.length, 1);
});

test("PURCHASE 77: objednávka se uloží i k procesu, který vzniká až tím beaconem", async () => {
  // Cookie se cestou ztratila, nebo kupující kupuje podruhé. Proces
  // vzniká až teď - a UUID objednávky se k němu stejně dostane.
  const store = createFakeStore();
  const created = await startCheckout(store, { order: { uuid: ORDER_UUID, value: 197, currency: "CZK" } });
  const checkoutId = (created.headers.get("set-cookie") ?? "").split("=")[1]?.split(";")[0] ?? "";

  assert.equal(store.attributions.get(checkoutId)?.simpleshop_order_uuid, ORDER_UUID);
  assert.equal(store.attributions.get(checkoutId)?.document_id, null);

  // Cizí UUID už nárokované jiným procesem si nový proces nevezme.
  const second = await startCheckout(store, { order: { uuid: ORDER_UUID, value: 197, currency: "CZK" } });
  const secondId = (second.headers.get("set-cookie") ?? "").split("=")[1]?.split(";")[0] ?? "";
  assert.equal(store.attributions.get(secondId)?.simpleshop_order_uuid, null);
});

test("PURCHASE 78: pojistka pořád blokuje předčasný Purchase a UUID posílá dál", () => {
  // Ne hledání řetězců: tenhle test ten inline skript opravdu spustí.
  const source = readSource("../../components/analytics/simpleshop-purchase-guard.tsx");
  const match = /const GUARD_SCRIPT = `([\s\S]*?)`;\n/.exec(source);
  assert.ok(match, "GUARD_SCRIPT se nenašel");
  const body = match[1]
    .replace(/\$\{JSON\.stringify\(SIMPLESHOP_ORDER_STORAGE_KEY\)\}/g, JSON.stringify("fbc-simpleshop-order"))
    .replace(/\$\{JSON\.stringify\(SIMPLESHOP_ORDER_EVENT\)\}/g, JSON.stringify("fbc:simpleshop-order"));

  const stored = new Map<string, string>();
  const listeners: Array<(event: unknown) => void> = [];
  const dispatched: Array<{ type: string; detail: unknown }> = [];
  const fakeWindow: Record<string, unknown> = {
    sessionStorage: {
      setItem: (key: string, value: string) => void stored.set(key, value),
      getItem: (key: string) => stored.get(key) ?? null,
      removeItem: (key: string) => void stored.delete(key),
    },
    addEventListener: (type: string, handler: (event: unknown) => void) => {
      if (type === "message") listeners.push(handler);
    },
    dispatchEvent: (event: { type: string; detail?: unknown }) => {
      dispatched.push({ type: event.type, detail: event.detail });
      return true;
    },
  };

  new Function("window", body)(fakeWindow);
  assert.equal(listeners.length, 1, "posluchač se zaregistroval");

  const purchase = (payload: unknown, origin = "https://form.simpleshop.cz") => {
    let silenced = false;
    listeners[0]({
      origin,
      data: payload,
      stopImmediatePropagation: () => {
        silenced = true;
      },
    });
    return silenced;
  };

  const silenced = purchase({
    action: "SimpleShop-purchase",
    payload: { ecommerce: { transaction_id: ORDER_UUID, value: 197, currency: "CZK" } },
  });

  assert.ok(silenced, "jejich vlastní Purchase se dál nepustí");
  assert.equal(JSON.parse(stored.get("fbc-simpleshop-order") ?? "{}").orderUuid, ORDER_UUID);
  assert.equal(dispatched.length, 1);
  assert.equal(dispatched[0].type, "fbc:simpleshop-order");
  assert.deepEqual(dispatched[0].detail, { orderUuid: ORDER_UUID, value: 197, currency: "CZK" });

  // Zpráva z cizího původu se neblokuje a nic z ní neodchází.
  assert.equal(purchase({ action: "SimpleShop-purchase", payload: {} }, "https://evil.example"), false);
  // Dorovnání výšky iframu projde nedotčené.
  assert.equal(purchase({ action: "SimpleShop-setHeight", height: 800 }), false);
  assert.equal(dispatched.length, 1, "žádná další událost nevznikla");
});

test("PURCHASE 79: z logu se pozná, kterou cestou se doklad spojil a jestli UUID vůbec přišlo", async () => {
  const uuidLog = (store: ReturnType<typeof createFakeStore>) =>
    store.deliveries
      .filter((entry) => entry.event === "link_by_uuid")
      .map((entry) => [entry.outcome, entry.detail]);

  // 1. Doklad nese UUID a proces na něj čeká: spoj vznikne na serveru.
  const server = createFakeStore();
  const webhook = createWebhookHarness({ store: server, document: paidDocument({ X_vfjcssoid: ORDER_UUID }) });
  unlinkedCheckout(server, { simpleshop_order_uuid: ORDER_UUID });

  await webhook.call();
  assert.deepEqual(uuidLog(server), [["linked", "uuid_present"]]);

  // 2. Totéž doručené znovu. Spoj se nedělá podruhé a log to odliší od
  //    situace, kdy doklad spojila návratová stránka.
  await webhook.call();
  assert.deepEqual(uuidLog(server), [
    ["linked", "uuid_present"],
    ["already_linked", "uuid_present"],
  ]);

  // Samo UUID v logu není - je to identifikátor objednávky, ne diagnostika.
  assert.equal(
    JSON.stringify(server.deliveries).includes(ORDER_UUID),
    false,
    "do webhook_deliveries se UUID nezapisuje",
  );

  // 3. Doklad bez pole X_vfjcssoid. Tenhle řádek je jediná stopa, ze které
  //    se pozná, že SimpleShop UUID přestal vracet.
  const blind = createFakeStore();
  const second = createWebhookHarness({ store: blind, document: paidDocument() });
  unlinkedCheckout(blind, { simpleshop_order_uuid: ORDER_UUID });

  await second.call();
  assert.deepEqual(uuidLog(blind), [["no_uuid", "uuid_missing"]]);
  assert.equal(blind.attributions.get(CHECKOUT_IN_PROGRESS)?.document_id, null);

  // 4. UUID přišlo, ale žádný proces si ho nenárokoval - jiná porucha než 3.
  const orphan = createFakeStore();
  const third = createWebhookHarness({ store: orphan, document: paidDocument({ X_vfjcssoid: ORDER_UUID }) });
  unlinkedCheckout(orphan, { simpleshop_order_uuid: null });

  await third.call();
  assert.deepEqual(uuidLog(orphan), [["no_candidate", "uuid_present"]]);
});

/**
 * Prohlížeč pro `landing-params`: jen `sessionStorage` a nic víc. Modul si
 * `window` bere z globálu, takže se nastaví a po testu zmizí.
 */
function withSessionStorage<T>(run: (data: Map<string, string>) => T): T {
  const data = new Map<string, string>();
  const previous = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    sessionStorage: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
      removeItem: (key: string) => void data.delete(key),
    },
  };
  resetPendingFbclid();
  try {
    return run(data);
  } finally {
    if (previous === undefined) delete (globalThis as { window?: unknown }).window;
    else (globalThis as { window?: unknown }).window = previous;
    resetPendingFbclid();
  }
}

/** Co z click ID opravdu leží v úložišti prohlížeče. */
function storedFbclid(data: Map<string, string>): string | null {
  const raw = data.get(LANDING_PARAMS_STORAGE_KEY);
  if (!raw) return null;
  return (JSON.parse(raw) as { fbclid?: string | null }).fbclid ?? null;
}

const AD_LANDING = "?fbclid=AbCd1234._-xyz&utm_source=facebook&utm_medium=cpc&utm_campaign=vanoce";

test("PURCHASE 80: před rozhodnutím o souhlasu click ID do úložiště nejde, kampaň ano", () => {
  withSessionStorage((data) => {
    // 1. Příchod z reklamy, lišta ještě nerozhodnutá.
    const first = rememberLandingParams(AD_LANDING, "unknown");
    assert.equal(storedFbclid(data), null, "click ID se před souhlasem neukládá");
    assert.equal(first.fbclid, null, "a ani se nenabízí k použití");
    assert.equal(first.utmSource, "facebook", "kampaň se drží dál - nenese člověka");
    assert.equal(readRememberedLandingParams("unknown").fbclid, null);

    // 2. Přechod na objednávku. Adresa už click ID nenese, drží ho paměť.
    rememberLandingParams("", "unknown");
    assert.equal(storedFbclid(data), null);

    // 3. Souhlas udělen. Teď se smí uložit i použít - a je to pořád ta
    //    hodnota, se kterou kupující přišla.
    const granted = rememberLandingParams("", "granted");
    assert.equal(granted.fbclid, "AbCd1234._-xyz");
    assert.equal(storedFbclid(data), "AbCd1234._-xyz");
    assert.equal(readRememberedLandingParams("granted").fbclid, "AbCd1234._-xyz");
    assert.equal(readRememberedLandingParams("denied").fbclid, null, "souhlas rozhoduje při každém čtení");
  });
});

test("PURCHASE 81: odmítnutý souhlas click ID smaže a další proklik už neuloží", () => {
  withSessionStorage((data) => {
    // Odmítnutí hned při příchodu z reklamy.
    rememberLandingParams(AD_LANDING, "denied");
    assert.equal(storedFbclid(data), null);
    assert.equal(readRememberedLandingParams("granted").fbclid, null, "z paměti zmizelo taky");

    // Nový proklik z jiné reklamy ve stejné kartě. Dřív tohle v úložišti
    // zůstalo ležet, protože mazání viselo jen na změně souhlasu.
    rememberLandingParams("?fbclid=ZZZ999&utm_source=instagram", "denied");
    assert.equal(storedFbclid(data), null);
    assert.equal(readRememberedLandingParams("granted").fbclid, null);
    // Kampaň se přepsala, ta se ukládá bez ohledu na souhlas.
    assert.equal(readRememberedLandingParams("denied").utmSource, "instagram");
  });

  // Odvolání už uděleného souhlasu.
  withSessionStorage((data) => {
    rememberLandingParams(AD_LANDING, "granted");
    assert.equal(storedFbclid(data), "AbCd1234._-xyz");

    rememberLandingParams("", "denied");
    assert.equal(storedFbclid(data), null, "odvolání maže z úložiště");
    assert.equal(readRememberedLandingParams("granted").fbclid, null, "i z paměti");
  });

  // Hodnota, kterou tam nechala starší verze webu, zmizí při prvním běhu.
  withSessionStorage((data) => {
    data.set(
      LANDING_PARAMS_STORAGE_KEY,
      JSON.stringify({ fbclid: "StaraHodnota", utmSource: "facebook" }),
    );
    rememberLandingParams("", "unknown");
    assert.equal(storedFbclid(data), null);
    assert.equal(readRememberedLandingParams("denied").utmSource, "facebook");
  });
});

test("PURCHASE 82: tvrdé načtení stránky - bez souhlasu se click ID ztratí, se souhlasem přežije", () => {
  // Bez rozhodnutí žije click ID jen v paměti, takže reload ho vezme.
  // Je to přijatá cena za to, že se před souhlasem nikam nezapisuje.
  withSessionStorage((data) => {
    rememberLandingParams(AD_LANDING, "unknown");
    resetPendingFbclid(); // tvrdé načtení: paměť modulu je prázdná
    assert.equal(rememberLandingParams("", "granted").fbclid, null);
    assert.equal(storedFbclid(data), null);
    assert.equal(readRememberedLandingParams("granted").utmSource, "facebook", "kampaň reload přežila");
  });

  // Se souhlasem už je v úložišti a reload mu nevadí.
  withSessionStorage(() => {
    rememberLandingParams(AD_LANDING, "granted");
    resetPendingFbclid();
    assert.equal(readRememberedLandingParams("granted").fbclid, "AbCd1234._-xyz");
    assert.equal(rememberLandingParams("", "granted").fbclid, "AbCd1234._-xyz");
  });
});

/** Zřetelně testovací adresy. Žádná skutečná schránka. */
const ALERT_ENV: NodeJS.ProcessEnv = {
  NODE_ENV: "test",
  BREVO_API_KEY: "test-brevo-key",
  PURCHASE_ALERT_EMAIL: "alert-prijemce@example.test",
  PURCHASE_ALERT_SENDER: "alert-odesilatel@example.test",
};

function alertHarness(store: ReturnType<typeof createFakeStore>, env: NodeJS.ProcessEnv = ALERT_ENV) {
  const sent: AlertMessage[] = [];
  const run = () =>
    checkPurchaseHealth({
      store,
      env,
      mailer: async (message) => void sent.push(message),
    });
  return { sent, run };
}

async function seedPaid(
  store: ReturnType<typeof createFakeStore>,
  documentId: number,
  linkOutcome: string,
  detail = "uuid_present",
) {
  await store.logDelivery({
    event: "paid",
    document_id: documentId,
    outcome: "accepted",
    detail: "ga4:sent,meta:sent",
    correlation_id: "test",
  });
  await store.logDelivery({
    event: "link_by_uuid",
    document_id: documentId,
    outcome: linkOutcome,
    detail,
    correlation_id: "test",
  });
}

async function seedBeacons(store: ReturnType<typeof createFakeStore>, count: number) {
  for (let index = 0; index < count; index += 1) {
    await store.logDelivery({
      event: "order_uuid",
      document_id: null,
      outcome: "stored",
      detail: null,
      correlation_id: `beacon-${index}`,
    });
  }
}

test("PURCHASE 83: žádné objednávky není porucha a odmítnutý souhlas taky ne", async () => {
  // Prázdný den: nic nepřišlo, nic se nehlásí.
  const quiet = createFakeStore();
  const first = alertHarness(quiet);
  assert.equal((await first.run()).outcome, "healthy");
  assert.deepEqual(first.sent, []);

  // Den, kdy kupující odmítly souhlas. Spoj proběhl, konverze se
  // záměrně neodeslaly - systém se zachoval správně.
  const refused = createFakeStore();
  await seedPaid(refused, 901, "linked");
  await seedPaid(refused, 902, "linked");
  await seedBeacons(refused, 2);
  refused.conversions.set(901, {
    document_id: 901,
    ga4_status: "skipped_no_consent",
    meta_status: "skipped_no_consent",
  });
  const second = alertHarness(refused);
  assert.equal((await second.run()).outcome, "healthy");
  assert.deepEqual(second.sent, [], "chybějící souhlas není technická porucha");
});

test("PURCHASE 84: zmizelé pole X_vfjcssoid se ohlásí jednou, ne každý den", async () => {
  const store = createFakeStore();
  // Dva doklady bez UUID, žádný spojený - a přitom se z formuláře
  // objednávalo. To není ruční faktura, to je zmizelé pole.
  await seedPaid(store, 911, "no_uuid", "uuid_missing");
  await seedPaid(store, 912, "no_uuid", "uuid_missing");
  await seedBeacons(store, 2);

  const harness = alertHarness(store);
  const first = await harness.run();
  assert.equal(first.outcome, "sent");
  assert.deepEqual(
    first.faults.map((fault) => fault.code),
    ["uuid_missing"],
  );
  assert.equal(harness.sent.length, 1);

  // Druhý běh téhož dne ani zítřejší běh už stejnou poruchu neposílá.
  assert.equal((await harness.run()).outcome, "suppressed");
  assert.equal((await harness.run()).outcome, "suppressed");
  assert.equal(harness.sent.length, 1, "nejvýš jeden e-mail na poruchu");
});

test("PURCHASE 85: ruční doklad a testovací záznam poplach nespustí", async () => {
  // Tři doklady z formuláře se spojily, čtvrtý UUID nemá - takhle
  // vypadá faktura vystavená ručně v administraci SimpleShopu.
  const store = createFakeStore();
  await seedPaid(store, 921, "linked");
  await seedPaid(store, 922, "linked");
  await seedPaid(store, 923, "linked");
  await seedPaid(store, 924, "no_uuid", "uuid_missing");
  await seedBeacons(store, 3);

  const harness = alertHarness(store);
  const result = await harness.run();
  assert.equal(result.outcome, "healthy");
  assert.deepEqual(harness.sent, []);
  assert.equal(result.counts.linked, 3);
  assert.equal(result.counts.noUuid, 1);

  // Testovací doklady se z hodnocení vyřazují, i když by samy o sobě
  // vypadaly jako porucha.
  const tested = createFakeStore();
  await seedPaid(tested, 931, "no_uuid", "uuid_missing");
  await seedPaid(tested, 932, "no_uuid", "uuid_missing");
  await seedBeacons(tested, 2);
  tested.conversions.set(931, { document_id: 931, ga4_status: "skipped_test", meta_status: "skipped_test", is_test: true });
  tested.conversions.set(932, { document_id: 932, ga4_status: "skipped_test", meta_status: "skipped_test", is_test: true });

  const second = alertHarness(tested);
  const secondResult = await second.run();
  assert.equal(secondResult.counts.skippedTest, 2);
  assert.equal(secondResult.counts.paid, 0);
  assert.equal(secondResult.outcome, "healthy");
  assert.deepEqual(second.sent, []);
});

test("PURCHASE 86: selhané odeslání se hlásí i bez nových objednávek", async () => {
  const store = createFakeStore();
  store.conversions.set(941, { document_id: 941, ga4_status: "failed", meta_status: "sent" });

  const harness = alertHarness(store);
  const result = await harness.run();
  assert.deepEqual(
    result.faults.map((fault) => fault.code),
    ["dispatch_failed"],
  );
  assert.equal(harness.sent.length, 1);

  // Neprošlé spojení dokladů je samostatná porucha.
  const orphaned = createFakeStore();
  await seedPaid(orphaned, 951, "no_candidate");
  await seedPaid(orphaned, 952, "no_candidate");
  const second = alertHarness(orphaned);
  assert.deepEqual(
    (await second.run()).faults.map((fault) => fault.code),
    ["link_missing"],
  );
});

test("PURCHASE 87: upozornění nenese údaje zákaznic a nikdy nic nerozbije", async () => {
  const store = createFakeStore();
  await seedPaid(store, 961, "no_uuid", "uuid_missing");
  await seedPaid(store, 962, "no_uuid", "uuid_missing");
  await seedBeacons(store, 2);

  const harness = alertHarness(store);
  const result = await harness.run();
  const body = `${harness.sent[0]?.subject} ${harness.sent[0]?.text}`;

  for (const secret of ["961", "962", "@example.test", "test-brevo-key"]) {
    assert.equal(body.includes(secret), false, `v e-mailu nesmí být ${secret}`);
  }
  assert.ok(body.includes("X_vfjcssoid"), "ale musí být poznat, co se stalo");

  // Padající Brevo nesmí nic shodit - jen se to zapíše.
  const falling = createFakeStore();
  await seedPaid(falling, 971, "no_uuid", "uuid_missing");
  await seedPaid(falling, 972, "no_uuid", "uuid_missing");
  await seedBeacons(falling, 2);
  const broken = await checkPurchaseHealth({
    store: falling,
    env: ALERT_ENV,
    mailer: async () => {
      throw new Error("brevo je dole");
    },
  });
  assert.equal(broken.outcome, "failed");
  assert.equal(
    falling.deliveries.filter((entry) => entry.event === "alert" && entry.outcome === "failed").length,
    1,
  );

  // Bez konfigurace se nic neposílá a nic nepadá.
  const unconfigured = await checkPurchaseHealth({
    store,
    env: ENV_WITHOUT_PRODUCT,
    mailer: async () => undefined,
  });
  assert.equal(unconfigured.outcome, "not_configured");
  assert.equal(readAlertConfig(ENV_WITHOUT_PRODUCT), null);
  assert.equal(
    readAlertConfig({ NODE_ENV: "test", BREVO_API_KEY: "k", PURCHASE_ALERT_EMAIL: "a@b.test" }),
    null,
    "neúplná konfigurace se nepoužije",
  );

  // A text se skládá i bez poruch, aniž by to hodilo výjimku.
  assert.ok(buildAlertMessage(result.counts, result.faults).text.length > 0);
});
