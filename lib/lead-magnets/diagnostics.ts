import { IntegrationError } from "./integration-error";

/**
 * Minimální diagnostika doručování kuchařek zdarma.
 *
 * Odpovídá na jednu otázku: kolik požadavků prošlo a kolik ne. Nic víc
 * neumí a umět nemá - žádné rozhraní, žádný cron, žádná upozornění.
 *
 * PŘIJETÍ NENÍ DORUČENÍ
 * ---------------------
 * `accepted_by_brevo` znamená, že zprávu převzalo Brevo. Jestli dorazila
 * k příjemci, je asynchronní událost, kterou zná jen Brevo - a zjistit ji
 * bez nového cronu nejde. Ten stav se proto jmenuje takhle dlouze, aby
 * ho nešlo omylem přečíst jako "doručeno".
 *
 * PROČ SEZNAM POVOLENÝCH KÓDŮ A NE ČIŠTĚNÍ
 * ----------------------------------------
 * Chybová hláška může nést cokoli, i adresu. Vyčistit ji na `[a-z0-9_]`
 * nestačí: z "fetch failed for jana@example.com" se stane
 * "fetch_failed_for_jana_example_com", což je adresa pořád. Proto se
 * ukládá jen kód, který je na seznamu níž; cokoli jiného je `unknown`.
 */

export type DeliveryPhase = "brevo_contact" | "brevo_email" | "systeme";
export type DeliveryOutcome = "accepted_by_brevo" | "failed";

export type DeliveryRecord = {
  magnet_id: string;
  outcome: DeliveryOutcome;
  phase: DeliveryPhase | null;
  code: string | null;
};

export const RETENTION_DAYS = 90;

const BASE_CODES = [
  "brevo_api_key_missing",
  "brevo_template_id_missing",
  "brevo_contact_failed",
  "brevo_delivery_failed",
  "private_upstream_detail",
  "systeme_api_key_missing",
  "systeme_contact_create_failed",
  "systeme_contact_create_invalid",
  "systeme_contact_lookup_failed",
  "systeme_contact_lookup_invalid",
  "systeme_contact_tags_missing",
  "systeme_contact_update_failed",
  "systeme_tag_assign_failed",
  "systeme_tag_lookup_failed",
  "systeme_tag_lookup_invalid",
  "systeme_tag_missing",
] as const;

/** Klienti k základu připojují ještě tyhle přípony. */
const SUFFIXES = ["", "_network", "_invalid_response"] as const;

const ALLOWED = new Set(BASE_CODES.flatMap((base) => SUFFIXES.map((suffix) => `${base}${suffix}`)));

/**
 * Kód chyby okleštěný na to, co je bezpečné uložit. Stav se připojuje jen
 * jako tři číslice, protože právě ten odlišuje zablokovanou IP (401) od
 * špatné šablony (400), a sám o sobě nic neprozradí.
 */
export function safeCode(code: unknown, status?: unknown): string {
  if (typeof code !== "string" || !ALLOWED.has(code)) return "unknown";
  if (typeof status !== "number" || !Number.isInteger(status) || status < 100 || status > 599) {
    return code;
  }
  return `${code}_${status}`;
}

function phaseFor(code: string): DeliveryPhase {
  if (code.startsWith("brevo_contact")) return "brevo_contact";
  if (code.startsWith("systeme")) return "systeme";
  return "brevo_email";
}

/** Co orchestrátor vrací, když kuchařka odešla. */
export type FulfillmentOutcome = {
  delivered: true;
  marketingSynced: boolean;
  marketingCode: string | null;
};

function isFulfillment(value: unknown): value is FulfillmentOutcome {
  return Boolean(value && typeof value === "object" && "marketingSynced" in value);
}

/**
 * Úspěch. Selhání Systeme.io se zapíše taky, ale výsledek zůstává
 * `accepted_by_brevo`: kuchařka odešla, neoznačil se jen kontakt pro
 * marketing. Kdyby se to vedlo jako selhání, počítalo by se mezi
 * nedoručené kuchařky, což by nebyla pravda.
 */
export function describeSuccess(magnetId: string, result: unknown): DeliveryRecord {
  if (!isFulfillment(result) || result.marketingSynced || result.marketingCode === null) {
    return { magnet_id: magnetId, outcome: "accepted_by_brevo", phase: null, code: null };
  }
  return {
    magnet_id: magnetId,
    outcome: "accepted_by_brevo",
    phase: "systeme",
    code: safeCode(result.marketingCode),
  };
}

export function describeFailure(magnetId: string, error: unknown): DeliveryRecord {
  const raw = error instanceof IntegrationError ? error.code : null;
  const code = safeCode(raw, error instanceof IntegrationError ? error.status : undefined);
  return {
    magnet_id: magnetId,
    outcome: "failed",
    phase: raw === null ? "brevo_email" : phaseFor(raw),
    code,
  };
}

export type DiagnosticsConfig = { url: string; serviceRoleKey: string };

/**
 * Používá se tatáž Supabase a tentýž service-role klíč jako u měření
 * nákupů - jiný by znamenal další produkční proměnnou pro nic. Když
 * chybí, diagnostika se prostě nezapisuje; doručování na ní nestojí.
 */
export function readDiagnosticsConfig(env: NodeJS.ProcessEnv): DiagnosticsConfig | null {
  const url = env.PURCHASE_SUPABASE_URL?.trim() || env.BLOG_SUPABASE_URL?.trim() || "";
  const serviceRoleKey = env.PURCHASE_SUPABASE_SERVICE_ROLE_KEY?.trim() || "";
  if (!url || !serviceRoleKey) return null;
  return { url: url.replace(/\/+$/, ""), serviceRoleKey };
}

const REQUEST_TIMEOUT_MS = 5_000;

export type DeliveryRecorder = (record: DeliveryRecord) => Promise<void>;

/**
 * Zápis nikdy nevyhodí výjimku a nikdy nevrací tělo odpovědi. Úklid
 * starších záznamů jede s ním, aby nevznikal další cron; při pár desítkách
 * požadavků za čtvrtletí je to jeden dotaz navíc, který nikomu nevadí.
 */
export function createDeliveryRecorder(
  config: DiagnosticsConfig,
  fetcher: typeof fetch = fetch,
): DeliveryRecorder {
  const base = `${config.url}/rest/v1/lead_magnet_deliveries`;
  const headers = {
    apikey: config.serviceRoleKey,
    Authorization: `Bearer ${config.serviceRoleKey}`,
    "Content-Type": "application/json",
    Prefer: "return=minimal",
  };

  return async (record) => {
    try {
      await fetcher(base, {
        method: "POST",
        headers,
        body: JSON.stringify(record),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        cache: "no-store",
      });
    } catch {
      // Diagnostika nesmí shodit doručování. Ani vlastní selhání nehlásí:
      // nebylo by kam, a `console.error` by jen zašumělo log.
      void 0;
    }

    try {
      const cutoff = new Date(Date.now() - RETENTION_DAYS * 86_400_000).toISOString();
      await fetcher(`${base}?received_at=lt.${cutoff}`, {
        method: "DELETE",
        headers,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        cache: "no-store",
      });
    } catch {
      void 0;
    }
  };
}
