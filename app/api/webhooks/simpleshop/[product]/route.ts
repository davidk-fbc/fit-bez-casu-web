import { handleSimpleShopPaidWebhook } from "@/lib/purchases/webhook-handler";

/**
 * Webhook "po uhrazení" ze SimpleShopu.
 *
 * GET, protože SimpleShop neumí nic jiného: webhook je u nich obyčejné
 * zavolání URL s proměnnými dosazenými do query stringu, bez těla a bez
 * podpisu (https://podpora.redbit.cz/navod/webhooky/). Co z toho plyne pro
 * ověřování autenticity, stojí v lib/purchases/verify-payment.ts.
 *
 * Produkt je v cestě, ne v query stringu, takže každý produkt má vlastní
 * URL a webhook jednoho produktu nemůže vykázat konverzi jiného. Nastavuje
 * se u produktu v SimpleShopu (Ostatní -> Webhook po uhrazení), kde je
 * navíc k dispozici proměnná {id_product}; ta se proti nastavení ještě
 * jednou porovná.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ product: string }> }) {
  const { product } = await context.params;
  return handleSimpleShopPaidWebhook(request, product);
}
