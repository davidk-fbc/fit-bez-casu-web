import { jsonResponse, readJsonBody } from "@/lib/http/subscribe-request";
import { loadPurchaseConfig, PurchaseConfigError } from "@/lib/purchases/config";
import { fetchSimpleShopDocument, fetchSimpleShopDocumentRaw } from "@/lib/purchases/simpleshop-client";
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

  // Kde se UUID v odpovědi vyskytuje, jestli vůbec. Ven jdou jen názvy
  // polí - nikdy jejich obsah, takže se tudy nedá přečíst ani adresa
  // stavu objednávky, ani poznámka, ani cokoli o kupující.
  const raw = (await fetchSimpleShopDocumentRaw(rawDocumentId, config.simpleShop)) as Record<string, unknown> | null;
  const needle = storedUuid.toLowerCase();
  const bare = needle.replace(/-/g, "");
  const fieldsWithUuid: string[] = [];
  const nonEmptyTextFields: string[] = [];

  for (const [key, value] of Object.entries(raw ?? {})) {
    const serialized = JSON.stringify(value ?? "").toLowerCase();
    if (serialized.includes(needle) || (bare.length === 32 && serialized.includes(bare))) fieldsWithUuid.push(key);
    if (typeof value === "string" && value.trim().length > 0) nonEmptyTextFields.push(key);
  }

  return jsonResponse(
    {
      ok: true,
      document_id: document.id,
      order_number_present: document.orderNumber !== null,
      uuid_found: document.orderUuid !== null,
      x_vfjcssoid_present: typeof raw?.X_vfjcssoid === "string" && raw.X_vfjcssoid.trim().length > 0,
      x_vfjcssoid_exact_match:
        typeof raw?.X_vfjcssoid === "string" && raw.X_vfjcssoid.trim().toLowerCase() === storedUuid,
      x_vfjcssoid_length: typeof raw?.X_vfjcssoid === "string" ? raw.X_vfjcssoid.trim().length : 0,
      uuid_matches: document.orderUuid !== null && document.orderUuid === storedUuid,
      order_status_url_present: typeof raw?.url_simpleshop_order_status === "string" && raw.url_simpleshop_order_status.trim().length > 0,
      fields_containing_uuid: fieldsWithUuid,
      non_empty_text_fields: nonEmptyTextFields,
    },
    200,
  );
}
