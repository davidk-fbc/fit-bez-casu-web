import type { PurchaseConfig } from "@/lib/purchases/config";
import type { PurchaseItem } from "@/lib/purchases/products";

/**
 * GA4 purchase přes Measurement Protocol - ze serveru, do TÉŽE property,
 * kterou měří GTM kontejner v prohlížeči (G-FL220KZZ8C).
 *
 * PROČ ZE SERVERU A NE DALŠÍM TAGEM V GTM
 * ---------------------------------------
 * Purchase se smí vykázat jen u prokazatelně zaplacené objednávky, a to
 * prohlížeč kupující nikdy neví - platba se odehrává na bráně a potvrzení
 * přichází webhookem. Tag v GTM by musel reagovat na nějakou událost v
 * dataLayeru, a ta by vznikala z návratu na stránku, ne z platby. Druhá
 * implementace purchase tu proto vědomě nevzniká: tohle je jediná.
 *
 * CLIENT_ID SI NEVYMÝŠLÍME
 * ------------------------
 * `client_id` je povinný parametr Measurement Protocolu a bere se z cookie
 * `_ga` z doby nákupního procesu. Když ho nemáme, konverze se NEODESÍLÁ a
 * zapíše se jako `skipped_no_attribution`. Náhodně vyrobené client_id by
 * znamenalo nového "uživatele" bez historie, tedy purchase bez kampaně,
 * bez zdroje a bez návaznosti na begin_checkout - to je horší než chybějící
 * údaj, protože to vypadá jako data.
 */

const ENDPOINT = "https://www.google-analytics.com/mp/collect";
const DEBUG_ENDPOINT = "https://www.google-analytics.com/debug/mp/collect";
const REQUEST_TIMEOUT_MS = 10_000;

export type Ga4PurchaseInput = {
  clientId: string;
  sessionId: string | null;
  transactionId: string;
  value: number;
  currency: string;
  items: readonly PurchaseItem[];
  eventTime: Date;
  /** Marketingový souhlas z doby nákupu - jde do bloku `consent`. */
  marketingConsent: boolean;
};

export type Ga4Payload = {
  client_id: string;
  timestamp_micros: string;
  non_personalized_ads: boolean;
  consent: { ad_user_data: "GRANTED" | "DENIED"; ad_personalization: "GRANTED" | "DENIED" };
  events: Array<{
    name: "purchase";
    params: Record<string, unknown>;
  }>;
};

/**
 * Čistá funkce, ať se dá payload zkontrolovat v testu bez sítě.
 *
 * `engagement_time_msec` tu je proto, že bez něj GA4 událost ze
 * Measurement Protocolu nepřipíše k session a report pak nespáruje
 * begin_checkout s purchase.
 */
export function buildGa4PurchasePayload(input: Ga4PurchaseInput): Ga4Payload {
  const params: Record<string, unknown> = {
    transaction_id: input.transactionId,
    value: input.value,
    currency: input.currency,
    engagement_time_msec: 1,
    items: input.items.map((item) => ({
      item_id: item.item_id,
      item_name: item.item_name,
      item_category: item.item_category,
      price: item.price,
      quantity: item.quantity,
    })),
  };

  if (input.sessionId) params.session_id = input.sessionId;

  return {
    client_id: input.clientId,
    timestamp_micros: String(input.eventTime.getTime() * 1000),
    non_personalized_ads: !input.marketingConsent,
    consent: {
      ad_user_data: input.marketingConsent ? "GRANTED" : "DENIED",
      ad_personalization: input.marketingConsent ? "GRANTED" : "DENIED",
    },
    events: [{ name: "purchase", params }],
  };
}

export type Ga4SendResult =
  | { ok: true; status: number }
  | { ok: false; status: number | null; error: string };

async function post(url: string, payload: Ga4Payload): Promise<{ status: number; body: string }> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
      cache: "no-store",
    });
    return { status: response.status, body: await response.text() };
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function sendGa4Purchase(
  input: Ga4PurchaseInput,
  config: PurchaseConfig["ga4"],
): Promise<Ga4SendResult> {
  const url = `${ENDPOINT}?measurement_id=${encodeURIComponent(config.measurementId)}&api_secret=${encodeURIComponent(config.apiSecret)}`;

  try {
    const { status } = await post(url, buildGa4PurchasePayload(input));
    // Measurement Protocol odpovídá 204 bez těla. Cokoli jiného než 2xx je
    // selhání kanálu - kanál zůstane `failed` a příští doručení webhooku ho
    // zkusí znovu.
    if (status >= 200 && status < 300) return { ok: true, status };
    return { ok: false, status, error: `ga4_http_${status}` };
  } catch (error) {
    return { ok: false, status: null, error: error instanceof Error ? error.name : "ga4_request_failed" };
  }
}

/**
 * Validační endpoint GA4. Ostré `/mp/collect` vrací 204 i na nesmysl, takže
 * jediný způsob, jak v testu dokázat, že payload GA4 skutečně přijme, je
 * zeptat se tady - vrací seznam `validationMessages`.
 */
export async function validateGa4Purchase(
  input: Ga4PurchaseInput,
  config: PurchaseConfig["ga4"],
): Promise<{ status: number; validationMessages: unknown[] }> {
  const url = `${DEBUG_ENDPOINT}?measurement_id=${encodeURIComponent(config.measurementId)}&api_secret=${encodeURIComponent(config.apiSecret)}`;
  const { status, body } = await post(url, buildGa4PurchasePayload(input));

  try {
    const parsed = JSON.parse(body) as { validationMessages?: unknown[] };
    return { status, validationMessages: parsed.validationMessages ?? [] };
  } catch {
    return { status, validationMessages: [] };
  }
}
