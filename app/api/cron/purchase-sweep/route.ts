import { timingSafeEqual } from "node:crypto";
import { jsonResponse } from "@/lib/http/subscribe-request";
import { loadPurchaseConfig, PurchaseConfigError } from "@/lib/purchases/config";
import { createPurchaseStore } from "@/lib/purchases/store";
import { sweepPendingConversions } from "@/lib/purchases/sweep";

/**
 * Denní doprocesování odložených a neúspěšných konverzí. Spouští ho cron
 * Vercelu podle vercel.json; co přesně dělá, stojí v lib/purchases/sweep.ts.
 *
 * KDO SE SEM SMÍ DOVOLAT
 * ----------------------
 * Vercel posílá u naplánovaného běhu hlavičku
 * `Authorization: Bearer $CRON_SECRET`. Bez nastaveného `CRON_SECRET` tahle
 * routa neběží vůbec - stejně fail-closed jako webhook. Jinak by ji mohl
 * spouštět kdokoli, a i když nic nového nevykazuje, vytěžovala by API
 * SimpleShopu.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(request: Request, secret: string): boolean {
  const header = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(header);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) {
    return jsonResponse({ ok: false, error: "not_configured" }, 503);
  }

  if (!authorized(request, secret)) {
    // Stejně jako u webhooku: nepotvrzovat, že tahle adresa něco dělá.
    return jsonResponse({ ok: false }, 404);
  }

  try {
    const config = loadPurchaseConfig();
    const summary = await sweepPendingConversions({
      store: createPurchaseStore(config.store),
      config,
    });

    console.info(JSON.stringify({ scope: "purchase-sweep", ...summary }));
    return jsonResponse({ ok: true, ...summary }, 200);
  } catch (error) {
    if (error instanceof PurchaseConfigError) {
      return jsonResponse({ ok: false, error: "not_configured" }, 503);
    }
    throw error;
  }
}
