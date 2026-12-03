import { GA4_MEASUREMENT_ID, META_PIXEL_ID } from "@/lib/purchases/measurement-ids";

/**
 * Všechno, co server potřebuje, aby mohl ověřit platbu a odeslat konverzi -
 * a nic z toho není v repozitáři.
 *
 * FAIL-CLOSED
 * -----------
 * Když kterýkoli povinný údaj chybí, `loadPurchaseConfig()` vrátí chybu a
 * webhook odpoví 503. Nikdy se nespustí "napůl": chybějící API klíč by
 * znamenal, že platbu nelze ověřit, a neověřená platba nesmí vykázat
 * purchase. Stejný vzorec jako lib/payments/simpleshop/config.ts u Fit
 * talíře.
 *
 * VEŘEJNÁ ID JSOU V KÓDU
 * ----------------------
 * Měřicí ID GA4 a ID Meta datasetu jsou veřejné identifikátory, které už
 * dnes stojí v publikovaném GTM kontejneru a v každém požadavku z
 * prohlížeče. Jsou tu jako konstanty, aby se omylem nedal nastavit jiný
 * dataset ani druhý pixel - což zadání výslovně zakazuje.
 */

// Měřicí ID žijí v lib/purchases/measurement-ids.ts, protože je potřebuje i
// kód v prohlížeči, kdežto tenhle modul patří výhradně na server - čte
// tajemství z prostředí a nesmí se dostat do bundlu pro prohlížeč.
export { GA4_MEASUREMENT_ID, META_PIXEL_ID } from "@/lib/purchases/measurement-ids";

const DEFAULT_SIMPLESHOP_API_BASE_URL = "https://api.simpleshop.cz/2.0";

export type PurchaseConfig = {
  simpleShop: {
    apiBaseUrl: string;
    apiLogin: string;
    apiKey: string;
    webhookToken: string;
  };
  store: {
    url: string;
    serviceRoleKey: string;
  };
  ga4: {
    measurementId: string;
    apiSecret: string;
  };
  meta: {
    pixelId: string;
    accessToken: string;
    /** Jen pro ladění v Events Manageru; v produkci prázdné. */
    testEventCode: string | null;
  };
};

export class PurchaseConfigError extends Error {
  readonly missing: readonly string[];

  constructor(missing: readonly string[]) {
    super(`Purchase measurement is not configured: missing ${missing.join(", ")}`);
    this.name = "PurchaseConfigError";
    this.missing = missing;
  }
}

function required(env: NodeJS.ProcessEnv, name: string, missing: string[]): string {
  const value = env[name]?.trim();
  if (!value) {
    missing.push(name);
    return "";
  }
  return value;
}

export function loadPurchaseConfig(env: NodeJS.ProcessEnv = process.env): PurchaseConfig {
  const missing: string[] = [];

  const apiLogin = required(env, "SIMPLESHOP_API_LOGIN", missing);
  const apiKey = required(env, "SIMPLESHOP_API_KEY", missing);
  const webhookToken = required(env, "SIMPLESHOP_WEBHOOK_TOKEN", missing);
  // Adresa úložiště je tatáž jako u blogu (jeden projekt Supabase), takže se
  // nemusí zadávat druhá - ale smí se přepsat, kdyby se měření mělo
  // oddělit.
  const storeUrl = env.PURCHASE_SUPABASE_URL?.trim() || env.BLOG_SUPABASE_URL?.trim() || "";
  if (!storeUrl) missing.push("PURCHASE_SUPABASE_URL");
  const serviceRoleKey = required(env, "PURCHASE_SUPABASE_SERVICE_ROLE_KEY", missing);
  const ga4ApiSecret = required(env, "GA4_MEASUREMENT_PROTOCOL_API_SECRET", missing);
  const metaAccessToken = required(env, "META_CAPI_ACCESS_TOKEN", missing);

  if (missing.length > 0) {
    throw new PurchaseConfigError(missing);
  }

  const webhookTokenTooShort = webhookToken.length < 24;
  if (webhookTokenTooShort) {
    // Krátký token není konfigurace, je to chyba: v URL webhooku je to
    // jediné, co stojí mezi cizím requestem a naším endpointem.
    throw new PurchaseConfigError(["SIMPLESHOP_WEBHOOK_TOKEN (must be at least 24 characters)"]);
  }

  return {
    simpleShop: {
      apiBaseUrl: env.SIMPLESHOP_API_BASE_URL?.trim() || DEFAULT_SIMPLESHOP_API_BASE_URL,
      apiLogin,
      apiKey,
      webhookToken,
    },
    store: { url: storeUrl.replace(/\/+$/, ""), serviceRoleKey },
    ga4: { measurementId: GA4_MEASUREMENT_ID, apiSecret: ga4ApiSecret },
    meta: {
      pixelId: META_PIXEL_ID,
      accessToken: metaAccessToken,
      testEventCode: env.META_TEST_EVENT_CODE?.trim() || null,
    },
  };
}
