import { jsonResponse, readJsonBody } from "@/lib/http/subscribe-request";
import { loadPurchaseConfig, PurchaseConfigError } from "@/lib/purchases/config";
import { fetchSimpleShopDocument } from "@/lib/purchases/simpleshop-client";
import { createPurchaseStore } from "@/lib/purchases/store";

/**
 * DOČASNÁ routa. Odpovídá na jedinou otázku, kterou se z vývojového
 * prostředí zodpovědět nedá, protože přístup k API SimpleShopu má jen
 * produkce: vydává doklad totéž UUID objednávky, jaké při objednání
 * dostane prohlížeč ve zprávě `SimpleShop-purchase`?
 *
 * Na tom stojí rozhodnutí, jestli se dá konverze spojit s nákupním
 * procesem bez návratu kupující na děkovací stránku. Jakmile bude
 * odpověď, tahle routa ze stromu zmizí.
 *
 * CO Z NÍ MŮŽE VYPADNOUT
 * ----------------------
 * Jen několik `true`/`false`. Porovnání probíhá celé na serveru: UUID se
 * nikam nevypisuje, ani to uložené, ani to z API. Žádná adresa, žádný
 * e-mail, žádné přístupové údaje. Nic se neukládá, nic neodesílá konverzi
 * a nic nemění stav objednávky.
 *
 * Na doklad, ke kterému nemáme nákupní proces s uloženým UUID, se routa
 * SimpleShopu ani nezeptá - zkoušet přes ni čísla dokladů tedy nemá co
 * vrátit a jejich API se přes ni nedá vytěžovat.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_PATTERN = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const DOCUMENT_ID_PATTERN = /^[0-9]{1,18}$/;

export async function POST(request: Request) {
  let config;
  try {
    config = loadPurchaseConfig();
  } catch (error) {
    if (error instanceof PurchaseConfigError) return jsonResponse({ ok: false, error: "not_configured" }, 503);
    throw error;
  }

  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;

  const body = (parsed.value ?? {}) as Record<string, unknown>;
  const rawDocumentId = typeof body.document_id === "number" ? String(body.document_id) : String(body.document_id ?? "");

  if (!DOCUMENT_ID_PATTERN.test(rawDocumentId)) {
    return jsonResponse({ ok: false, error: "bad_input" }, 400);
  }

  const store = createPurchaseStore(config.store);
  const attribution = await store.findAttributionByDocument(Number(rawDocumentId));
  const storedUuid = (attribution?.simpleshop_order_uuid ?? "").toLowerCase();

  // Bez uloženého UUID není co porovnávat - a hlavně není důvod volat
  // SimpleShop.
  if (!UUID_PATTERN.test(storedUuid)) {
    return jsonResponse({ ok: false, error: "no_stored_uuid" }, 404);
  }

  const document = await fetchSimpleShopDocument(rawDocumentId, config.simpleShop);
  if (!document) return jsonResponse({ ok: false, error: "unknown_document" }, 404);

  return jsonResponse(
    {
      ok: true,
      document_id: document.id,
      order_number_present: document.orderNumber !== null,
      uuid_found: document.orderUuid !== null,
      uuid_matches: document.orderUuid !== null && document.orderUuid === storedUuid,
    },
    200,
  );
}
