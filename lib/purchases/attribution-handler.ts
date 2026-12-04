import { randomBytes } from "node:crypto";
import { jsonResponse, readJsonBody } from "@/lib/http/subscribe-request";
import type { PurchaseConfig } from "@/lib/purchases/config";
import { dispatchConversion, type DispatchDependencies } from "@/lib/purchases/dispatch";
import { findProductRuleByKey } from "@/lib/purchases/products";
import { fetchSimpleShopDocument } from "@/lib/purchases/simpleshop-client";
import type { AttributionRow, ChannelStatus, PurchaseStore } from "@/lib/purchases/store";
import { verifyPaidDocument } from "@/lib/purchases/verify-payment";

/**
 * Dvě chvíle, kdy náš vlastní web ví o nákupu něco, co server jinak nemá
 * šanci zjistit.
 *
 * 1. `start` - formulář SimpleShopu se vykreslil (tentýž okamžik jako
 *    begin_checkout). Prohlížeč pošle identifikátory měření a stav
 *    souhlasu; server založí nákupní proces a vrátí HttpOnly cookie s jeho
 *    ID.
 * 2. `order` - kupující se po objednání/zaplacení vrátila na naši stránku,
 *    kterou má SimpleShop nastavenou jako "URL po objednání". Tady se
 *    nákupní proces spojí s konkrétním dokladem, zjistí se stav platby pro
 *    děkovací stránku a doručí se konverze, kterou webhook o úhradě
 *    zastihl ještě bez atribuce.
 *
 * PROČ HttpOnly COOKIE A NE ID V URL
 * ----------------------------------
 * `checkout_id` se nikdy neobjeví v adrese ani v dataLayeru, takže ho nelze
 * odkoukat z Refereru ani z historie. Prohlížeč ho jen nosí; všechno
 * ostatní dělá server.
 *
 * SOUHLAS ROZHODUJE, CO SE VŮBEC ULOŽÍ
 * ------------------------------------
 * Bez analytického souhlasu se neuloží GA4 identifikátory, bez
 * marketingového Meta identifikátory, IP ani user agent. Není to jen
 * kontrola při odesílání: co se nesmí odeslat, to se ani neukládá.
 */

export const CHECKOUT_COOKIE_NAME = "fbc_checkout";
const CHECKOUT_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;
const CHECKOUT_ID_PATTERN = /^[0-9a-f]{32}$/;
const DOCUMENT_ID_PATTERN = /^[0-9]{1,18}$/;

export function newCheckoutId(): string {
  return randomBytes(16).toString("hex");
}

function cookieHeaderValue(checkoutId: string): string {
  return [
    `${CHECKOUT_COOKIE_NAME}=${checkoutId}`,
    "Path=/",
    `Max-Age=${CHECKOUT_COOKIE_MAX_AGE_SECONDS}`,
    "HttpOnly",
    "Secure",
    // Lax, a ne Strict: kupující se vrací přes přesměrování z platební
    // brány, tedy navigací z cizí domény. Se Strict by cookie nedorazila a
    // atribuce by se nikdy nespojila s dokladem.
    "SameSite=Lax",
  ].join("; ");
}

export function readCheckoutIdFromCookies(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() !== CHECKOUT_COOKIE_NAME) continue;
    const value = part.slice(separator + 1).trim();
    return CHECKOUT_ID_PATTERN.test(value) ? value : null;
  }
  return null;
}

function text(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return cleaned ? cleaned.slice(0, max) : null;
}

function matching(value: unknown, pattern: RegExp, max: number): string | null {
  const candidate = text(value, max);
  return candidate && pattern.test(candidate) ? candidate : null;
}

export type StartDependencies = {
  store: Pick<PurchaseStore, "createAttribution">;
  /** Jen pro test; v produkci se bere skutečná hlavička. */
  now?: () => Date;
};

export async function handleCheckoutAttributionStart(
  request: Request,
  dependencies: StartDependencies,
): Promise<Response> {
  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;

  const body = parsed.value as Record<string, unknown> | null;
  if (!body || typeof body !== "object") {
    return jsonResponse({ ok: false, error: "invalid_body" }, 400);
  }

  const productKey = text(body.product_key, 64);
  if (!productKey || !findProductRuleByKey(productKey)) {
    return jsonResponse({ ok: false, error: "unknown_product" }, 400);
  }

  const consent = (body.consent ?? {}) as Record<string, unknown>;
  const analytics = consent.analytics === true;
  const marketing = consent.marketing === true;

  const utm = (body.utm ?? {}) as Record<string, unknown>;
  const now = (dependencies.now ?? (() => new Date()))();

  const checkoutId = newCheckoutId();

  await dependencies.store.createAttribution({
    checkout_id: checkoutId,
    product_key: productKey,
    // Bez analytického souhlasu GA4 cookie vůbec nezakládá, takže tu
    // většinou nic nebude; kdyby přece, neukládá se to.
    ga_client_id: analytics ? matching(body.ga_client_id, /^\d{1,20}\.\d{1,20}$/, 48) : null,
    ga_session_id: analytics ? matching(body.ga_session_id, /^\d{1,20}$/, 24) : null,
    fbp: marketing ? matching(body.fbp, /^fb\.[12]\.\d{10,16}\.[0-9A-Za-z_-]{1,48}$/, 100) : null,
    fbc: marketing ? matching(body.fbc, /^fb\.[12]\.\d{10,16}\.[0-9A-Za-z_.-]{1,400}$/, 512) : null,
    utm_source: text(utm.source, 200),
    utm_medium: text(utm.medium, 200),
    utm_campaign: text(utm.campaign, 200),
    utm_content: text(utm.content, 200),
    utm_term: text(utm.term, 200),
    referrer: text(body.referrer, 300),
    landing_path: text(body.landing_path, 300),
    consent_analytics: analytics,
    consent_marketing: marketing,
    consent_recorded_at: now.toISOString(),
    // Meta páruje konverzi i podle IP a user agentu. Obojí je osobní údaj,
    // takže se ukládá jen s marketingovým souhlasem a jen proto, aby se dal
    // poslat do CAPI; po 30 dnech se maže (viz supabase/
    // purchase_measurement.sql).
    client_user_agent: marketing ? text(request.headers.get("user-agent"), 400) : null,
    client_ip: marketing ? text(request.headers.get("x-forwarded-for")?.split(",")[0], 60) : null,
    simpleshop_order_uuid: null,
    reported_value: null,
    reported_currency: null,
    document_id: null,
    document_linked_at: null,
  });

  return jsonResponse({ ok: true }, 200, { "set-cookie": cookieHeaderValue(checkoutId) });
}

/**
 * Jak staré smí být objednání, aby se k dokladu ještě dala přihlásit
 * atribuce. Skutečná kupující se vrací v řádu sekund; tohle je tu kvůli
 * tomu, aby se cizí prohlížeč nemohl přihlásit ke starým dokladům jejich
 * postupným zkoušením.
 */
const DOCUMENT_LINK_MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;

const FLAG_PAID = 2;
const FLAG_STORNO = 8;
/** Opravný doklad a opravný daňový doklad: nikdy to není objednávka kupující. */
const CORRECTIVE_DOCUMENT_TYPES = new Set([32, 128]);
const VALUE_TOLERANCE = 0.01;

/** Kanál v tomhle stavu se ještě dá zabrat, takže má smysl zkusit doslat. */
const CLAIMABLE_CHANNEL_STATUSES = new Set<ChannelStatus>(["pending", "sending", "deferred", "failed"]);

/** Co se o platbě smí říct prohlížeči, který doklad prokazatelně vlastní. */
export type OrderPaymentState = "paid" | "awaiting_payment";

export type OrderDependencies = {
  store: PurchaseStore;
  config: PurchaseConfig;
  fetchDocument?: typeof fetchSimpleShopDocument;
  verify?: typeof verifyPaidDocument;
  dispatch?: typeof dispatchConversion;
  dispatchDependencies?: Partial<DispatchDependencies>;
  env?: NodeJS.ProcessEnv;
  now?: () => Date;
};

/** API dává čas buď jako "YYYY-MM-DD", nebo jako "YYYY-MM-DD HH:MM:SS". */
function parseApiTimestamp(value: string | null): number | null {
  if (!value) return null;
  const trimmed = value.trim();
  const iso = trimmed.length <= 10 ? `${trimmed}T00:00:00Z` : trimmed.replace(" ", "T");
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? null : parsed;
}

/**
 * Spojí nákupní proces s dokladem - a rovnou doručí konverzi, kterou
 * webhook musel odložit.
 *
 * `document_id` přichází z adresy návratové stránky, kam ho dosazuje
 * SimpleShop. Když tam dosazení neproběhne, dorazí doslovně `{id}` - a to
 * tahle funkce odmítne, protože se z toho nedá udělat spoj. Nic se
 * nedohaduje podle času ani podle částky: špatně přiřazená atribuce je
 * horší než žádná.
 *
 * PROČ SE DOKLAD OVĚŘUJE, NEŽ SE SPOJÍ
 * ------------------------------------
 * ID dokladu je v adrese, takže si ho kdokoli může změnit. Samo spojení
 * sice přepsat nejde (PATCH platí jen na proces bez dokladu a nad
 * `document_id` je unikátní index, takže jeden doklad patří nejvýš jednomu
 * procesu), ale nepřihlášený doklad by si cizí prohlížeč zabrat mohl - a
 * připsat tak zaplacenou objednávku své vlastní kampani a svému souhlasu.
 * Proto se doklad nejdřív ověří v API SimpleShopu: musí existovat, nesmí
 * být stornovaný ani opravný, musí mít cenu a měnu daného produktu a nesmí
 * být starší než DOCUMENT_LINK_MAX_AGE_MS. Dohromady to znamená, že se
 * přihlásit lze jen k čerstvé, dosud nepřihlášené objednávce toho produktu
 * - tedy k té své.
 *
 * CO SE VRACÍ PROHLÍŽEČI
 * ----------------------
 * `state` jen tomu, kdo doklad skutečně vlastní (má cookie procesu, ke
 * kterému doklad patří). Bez toho by se stav platby cizích objednávek dal
 * zjistit zkoušením čísel v adrese. Kdo doklad nevlastní, dostane
 * `state: null` a návratová stránka mu o platbě neřekne nic - ani že
 * proběhla, ani že ne.
 */
export async function handleCheckoutAttributionOrder(
  request: Request,
  dependencies: OrderDependencies,
): Promise<Response> {
  const env = dependencies.env ?? process.env;
  const now = (dependencies.now ?? (() => new Date()))();

  const checkoutId = readCheckoutIdFromCookies(request.headers.get("cookie"));
  if (!checkoutId) {
    return jsonResponse({ ok: false, error: "no_checkout", state: null }, 200);
  }

  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;

  const body = (parsed.value ?? {}) as Record<string, unknown>;
  const rawDocumentId = typeof body.document_id === "number" ? String(body.document_id) : text(body.document_id, 32);

  if (!rawDocumentId || !DOCUMENT_ID_PATTERN.test(rawDocumentId)) {
    return jsonResponse({ ok: false, error: "no_document_id", state: null }, 200);
  }

  const documentId = Number(rawDocumentId);

  // Který produkt se objednával, říká uložený nákupní proces - ne tělo
  // požadavku. Prohlížeč o tom nerozhoduje.
  const checkout = await dependencies.store.findAttributionByCheckout(checkoutId);
  if (!checkout) {
    return jsonResponse({ ok: false, error: "unknown_checkout", state: null }, 200);
  }

  const rule = findProductRuleByKey(checkout.product_key);
  if (!rule) {
    return jsonResponse({ ok: false, error: "unknown_product", state: null }, 200);
  }

  const fetchDocument = dependencies.fetchDocument ?? fetchSimpleShopDocument;
  const document = await fetchDocument(rawDocumentId, dependencies.config.simpleShop);

  if (!document) {
    return jsonResponse({ ok: false, error: "unknown_document", state: null }, 200);
  }

  if (document.storno || (document.flags & FLAG_STORNO) === FLAG_STORNO || CORRECTIVE_DOCUMENT_TYPES.has(document.type)) {
    return jsonResponse({ ok: false, error: "document_not_an_order", state: null }, 200);
  }

  if (
    document.currency !== rule.expectedCurrency ||
    Math.abs(document.total - rule.expectedValue) > VALUE_TOLERANCE
  ) {
    return jsonResponse({ ok: false, error: "document_mismatch", state: null }, 200);
  }

  // Když API datum vytvoření nepošle, kontrola věku se nedělá. Zbývající
  // podmínky (doklad existuje, má cenu produktu a ještě ho nikdo
  // nepřihlásil) drží dál - zastavit kvůli chybějícímu datu měření celé
  // objednávky by bylo horší.
  const createdAtMs = parseApiTimestamp(document.dateCreated);
  if (createdAtMs !== null && now.getTime() - createdAtMs > DOCUMENT_LINK_MAX_AGE_MS) {
    return jsonResponse({ ok: false, error: "document_too_old", state: null }, 200);
  }

  // Co o objednávce řekl prohlížeči samotný SimpleShop ještě před odchodem
  // na platební bránu. Není to důkaz o ničem - jen kontrolní údaj, aby se
  // dalo dohledat, že spojovaný doklad je z téhle objednávky.
  const reportedCurrency = matching(body.currency, /^[A-Za-z]{3}$/, 3);
  const reportedValue = typeof body.value === "number" && Number.isFinite(body.value) ? body.value : null;

  const outcome = await dependencies.store.linkDocument(checkoutId, documentId, {
    orderUuid: matching(body.order_uuid, /^[0-9A-Za-z-]{8,64}$/, 64),
    value: reportedValue,
    currency: reportedCurrency ? reportedCurrency.toUpperCase() : null,
  });

  if (outcome === "conflict") {
    return jsonResponse({ ok: false, outcome, state: null }, 200);
  }

  const state: OrderPaymentState =
    (document.flags & FLAG_PAID) === FLAG_PAID && document.datePaid !== null ? "paid" : "awaiting_payment";

  await resolveDeferredConversion(documentId, checkout, dependencies, env, now);

  return jsonResponse({ ok: true, outcome, state }, 200);
}

/**
 * Doručení konverze, kterou webhook zastihl bez atribuce.
 *
 * Běží až po uloženém spoji, takže i když tohle celé selže, atribuce v
 * databázi zůstane a doslat se dá při dalším doručení webhooku. Nic tu
 * nerozhoduje o tom, JESTLI se smí odeslat - to řeší dispatch podle
 * uloženého souhlasu - a odeslat právě jednou hlídá podmíněné zabrání
 * kanálu, takže je bezpečné, že na tutéž konverzi může sáhnout tahle cesta
 * i webhook zároveň.
 */
async function resolveDeferredConversion(
  documentId: number,
  checkout: AttributionRow,
  dependencies: OrderDependencies,
  env: NodeJS.ProcessEnv,
  now: Date,
): Promise<void> {
  try {
    const conversion = await dependencies.store.findConversionEvent(documentId);

    // Webhook ještě nepřišel. Až přijde, atribuci si najde sám - tady není
    // co doslat a platba ještě není ověřená.
    if (!conversion) return;

    await dependencies.store.completeAttributionLink(documentId, checkout.checkout_id);

    if (
      !CLAIMABLE_CHANNEL_STATUSES.has(conversion.ga4_status) &&
      !CLAIMABLE_CHANNEL_STATUSES.has(conversion.meta_status)
    ) {
      return;
    }

    // Platba se ověřuje znovu a u zdroje. Existence řádky v našem outboxu
    // je důkaz o předchozím ověření, ne o aktuálním stavu dokladu.
    const verify = dependencies.verify ?? verifyPaidDocument;
    const verification = await verify(
      {
        productKey: checkout.product_key,
        documentId: String(documentId),
        externalProductId: null,
        receivedAt: now,
      },
      dependencies.config,
      env,
    );

    if (!verification.ok) return;

    const dispatch = dependencies.dispatch ?? dispatchConversion;
    await dispatch(
      verification.payment,
      dependencies.config,
      { store: dependencies.store, ...dependencies.dispatchDependencies, now: dependencies.now },
      env,
    );
  } catch {
    /* spoj je uložený; konverzi doručí další doručení webhooku */
  }
}
