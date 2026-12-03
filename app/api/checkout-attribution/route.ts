import { loadPurchaseConfig, PurchaseConfigError } from "@/lib/purchases/config";
import { createPurchaseStore } from "@/lib/purchases/store";
import { handleCheckoutAttributionStart } from "@/lib/purchases/attribution-handler";
import { jsonResponse } from "@/lib/http/subscribe-request";

/**
 * "Formulář objednávky je před ní." - prohlížeč sem pošle identifikátory
 * měření a stav souhlasu z doby nákupního procesu; nic z toho se ze serveru
 * zjistit nedá a po zaplacení už to nikdo nedohledá.
 *
 * Odpověď nastavuje HttpOnly cookie s ID nákupního procesu. Víc se o něm
 * prohlížeč nedozví.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const config = loadPurchaseConfig();
    return await handleCheckoutAttributionStart(request, { store: createPurchaseStore(config.store) });
  } catch (error) {
    if (error instanceof PurchaseConfigError) {
      // Dokud není měření nastavené, stránka s objednávkou musí fungovat
      // normálně dál - tohle není chyba, kterou by měla vidět kupující.
      return jsonResponse({ ok: false, error: "not_configured" }, 503);
    }
    throw error;
  }
}
