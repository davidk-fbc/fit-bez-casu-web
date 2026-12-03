import { createHash } from "node:crypto";
import type { PurchaseConfig } from "@/lib/purchases/config";
import type { PurchaseItem } from "@/lib/purchases/products";

/**
 * Meta Purchase přes Conversions API - do TÉHOŽ datasetu, který měří pixel
 * v prohlížeči (709837008538034). Žádný druhý pixel, žádný druhý dataset.
 *
 * DEDUPLIKACE
 * -----------
 * `event_id` se skládá jen z ID dokladu, takže je pro jednu objednávku vždy
 * stejný - opakované doručení webhooku, nový deploy ani ruční přehrání
 * konverze nemůže vyrobit druhý Purchase. Meta páruje události podle
 * (event_name, event_id).
 *
 * To ale nestačí proti JINÉ implementaci: skript SimpleShopu umí z našeho
 * webu poslat `fbq('track','Purchase')` s vlastním event_id (jejich UUID) a
 * dělá to v okamžiku VYTVOŘENÍ objednávky, tedy ještě před platbou. Takovou
 * událost by Meta s naší nespárovala a nezaplacená objednávka by vykázala
 * nákup. Proto ji components/cookbooks/SimpleShopForm.tsx zastaví ještě
 * předtím, než se k ní jejich obsluha dostane - viz komentář tam.
 */

const REQUEST_TIMEOUT_MS = 10_000;
const DEFAULT_API_VERSION = "v26.0";

/** Meta přijímá jen hashované osobní údaje; nic jiného se jí neposílá. */
function hashNormalized(value: string): string {
  return createHash("sha256").update(value.trim().toLowerCase()).digest("hex");
}

export type MetaPurchaseInput = {
  eventId: string;
  eventTime: Date;
  eventSourceUrl: string;
  transactionId: string;
  value: number;
  currency: string;
  items: readonly PurchaseItem[];
  /** Vše níž je nepovinné: co nemáme, to se neposílá a nevymýšlí. */
  email: string | null;
  fbp: string | null;
  fbc: string | null;
  clientIpAddress: string | null;
  clientUserAgent: string | null;
};

export type MetaPayload = {
  data: Array<Record<string, unknown>>;
  test_event_code?: string;
};

export function buildMetaPurchasePayload(input: MetaPurchaseInput, testEventCode: string | null): MetaPayload {
  const userData: Record<string, unknown> = {};
  if (input.email) userData.em = [hashNormalized(input.email)];
  if (input.fbp) userData.fbp = input.fbp;
  if (input.fbc) userData.fbc = input.fbc;
  if (input.clientIpAddress) userData.client_ip_address = input.clientIpAddress;
  if (input.clientUserAgent) userData.client_user_agent = input.clientUserAgent;

  const payload: MetaPayload = {
    data: [
      {
        event_name: "Purchase",
        event_time: Math.floor(input.eventTime.getTime() / 1000),
        event_id: input.eventId,
        action_source: "website",
        event_source_url: input.eventSourceUrl,
        user_data: userData,
        custom_data: {
          currency: input.currency,
          value: input.value,
          content_type: "product",
          content_ids: input.items.map((item) => item.item_id),
          contents: input.items.map((item) => ({
            id: item.item_id,
            quantity: item.quantity,
            item_price: item.price,
          })),
          num_items: input.items.reduce((sum, item) => sum + item.quantity, 0),
          order_id: input.transactionId,
        },
      },
    ],
  };

  if (testEventCode) payload.test_event_code = testEventCode;
  return payload;
}

export type MetaSendResult =
  | { ok: true; status: number; eventsReceived: number | null }
  | { ok: false; status: number | null; error: string };

export async function sendMetaPurchase(
  input: MetaPurchaseInput,
  config: PurchaseConfig["meta"],
  apiVersion: string = process.env.META_GRAPH_API_VERSION?.trim() || DEFAULT_API_VERSION,
): Promise<MetaSendResult> {
  const url = `https://graph.facebook.com/${apiVersion}/${encodeURIComponent(config.pixelId)}/events`;
  const payload = buildMetaPurchasePayload(input, config.testEventCode);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // Token jde v těle, ne v URL: query stringy se objevují v logách
      // proxy a v Refereru.
      body: JSON.stringify({ ...payload, access_token: config.accessToken }),
      signal: controller.signal,
      cache: "no-store",
    });

    const text = await response.text();

    if (!response.ok) {
      // Z odpovědi se bere jen kód chyby, nikdy celé tělo: to může
      // obsahovat zpátky i poslaná uživatelská data.
      let code = `meta_http_${response.status}`;
      try {
        const parsed = JSON.parse(text) as { error?: { code?: number; error_subcode?: number } };
        if (parsed.error?.code) code = `meta_error_${parsed.error.code}`;
      } catch {
        /* tělo není JSON - zůstane kód podle HTTP stavu */
      }
      return { ok: false, status: response.status, error: code };
    }

    let eventsReceived: number | null = null;
    try {
      const parsed = JSON.parse(text) as { events_received?: number };
      eventsReceived = typeof parsed.events_received === "number" ? parsed.events_received : null;
    } catch {
      /* úspěch bez čitelného těla je pořád úspěch */
    }

    return { ok: true, status: response.status, eventsReceived };
  } catch (error) {
    return { ok: false, status: null, error: error instanceof Error ? error.name : "meta_request_failed" };
  } finally {
    clearTimeout(timeoutId);
  }
}
