import { randomBytes } from "node:crypto";
import { jsonResponse, readJsonBody } from "@/lib/http/subscribe-request";
import { findProductRuleByKey } from "@/lib/purchases/products";
import type { PurchaseStore } from "@/lib/purchases/store";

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
 *    nákupní proces spojí s konkrétním dokladem.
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

export type OrderDependencies = {
  store: Pick<PurchaseStore, "linkDocument">;
};

/**
 * Spojí nákupní proces s dokladem.
 *
 * `document_id` přichází z adresy návratové stránky, kam ho dosazuje
 * SimpleShop. Když tam dosazení neproběhne, dorazí doslovně `{id}` - a to
 * tahle funkce odmítne, protože se z toho nedá udělat spoj. Nic se
 * nedohaduje podle času ani podle částky: špatně přiřazená atribuce je
 * horší než žádná.
 */
export async function handleCheckoutAttributionOrder(
  request: Request,
  dependencies: OrderDependencies,
): Promise<Response> {
  const checkoutId = readCheckoutIdFromCookies(request.headers.get("cookie"));
  if (!checkoutId) {
    return jsonResponse({ ok: false, error: "no_checkout" }, 200);
  }

  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;

  const body = (parsed.value ?? {}) as Record<string, unknown>;
  const rawDocumentId = typeof body.document_id === "number" ? String(body.document_id) : text(body.document_id, 32);

  if (!rawDocumentId || !DOCUMENT_ID_PATTERN.test(rawDocumentId)) {
    return jsonResponse({ ok: false, error: "no_document_id" }, 200);
  }

  // Co o objednávce řekl prohlížeči samotný SimpleShop ještě před odchodem
  // na platební bránu. Není to důkaz o ničem - jen kontrolní údaj, aby se
  // dalo dohledat, že spojovaný doklad je z téhle objednávky.
  const reportedCurrency = matching(body.currency, /^[A-Za-z]{3}$/, 3);
  const reportedValue = typeof body.value === "number" && Number.isFinite(body.value) ? body.value : null;

  const outcome = await dependencies.store.linkDocument(checkoutId, Number(rawDocumentId), {
    orderUuid: matching(body.order_uuid, /^[0-9A-Za-z-]{8,64}$/, 64),
    value: reportedValue,
    currency: reportedCurrency ? reportedCurrency.toUpperCase() : null,
  });

  return jsonResponse({ ok: outcome !== "conflict", outcome }, 200);
}
