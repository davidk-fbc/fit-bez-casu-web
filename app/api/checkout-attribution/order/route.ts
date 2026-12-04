import { loadPurchaseConfig, PurchaseConfigError } from "@/lib/purchases/config";
import { createPurchaseStore } from "@/lib/purchases/store";
import { handleCheckoutAttributionOrder } from "@/lib/purchases/attribution-handler";
import { jsonResponse } from "@/lib/http/subscribe-request";

/**
 * "Vrátila se na náš web a tohle je číslo jejího dokladu." - jediný spoj
 * mezi prohlížečem, který zná identifikátory měření, a webhookem, který ví
 * o platbě.
 *
 * Dělá tři věci, všechny bezpečné opakovat: ověří doklad v API SimpleShopu
 * (aby se k němu nemohl přihlásit cizí prohlížeč pouhou změnou adresy),
 * spojí ho s nákupním procesem z cookie a doručí konverzi, kterou webhook
 * zastihl bez atribuce. Stav platby vrací jen tomu, kdo doklad vlastní.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const config = loadPurchaseConfig();
    return await handleCheckoutAttributionOrder(request, {
      store: createPurchaseStore(config.store),
      config,
    });
  } catch (error) {
    if (error instanceof PurchaseConfigError) {
      return jsonResponse({ ok: false, error: "not_configured" }, 503);
    }
    throw error;
  }
}
