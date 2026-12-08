import type { PurchaseStore } from "@/lib/purchases/store";
import type { VerifiedPayment } from "@/lib/purchases/verify-payment";

/**
 * Spojení dokladu s nákupním procesem podle UUID objednávky - cesta, která
 * nepotřebuje, aby se kupující vrátila na náš web.
 *
 * JAK SE TY DVĚ POLOVINY POTKAJÍ
 * ------------------------------
 * Při vytvoření objednávky pošle formulář SimpleShopu do stránky zprávu
 * `SimpleShop-purchase` se svým UUID objednávky. Prohlížeč ho hned odešle
 * na náš server a ten si ho uloží k nákupnímu procesu - viz
 * lib/purchases/attribution-handler.ts. O pár desítek sekund později
 * dorazí webhook "po uhrazení" s číslem dokladu, server si doklad ověří v
 * API SimpleShopu a v jeho odpovědi najde totéž UUID. Spoj je tím hotový
 * a prohlížeč u toho být nemusí.
 *
 * ODKUD SE UUID V DOKLADU BERE
 * ----------------------------
 * Z pole `X_vfjcssoid`. **Není v jejich OpenAPI dokumentaci** - ta ho
 * nezná a žádné dokumentované pole UUID nenese: `order_number` je u všech
 * našich dokladů prázdné a v exportu Kdo koupil takový sloupec není.
 * Shodu jsem 8. 12. 2026 ověřil na pěti skutečných dokladech (13525438,
 * 13529449, 13530091, 13533338, 13540172): hodnota se znak po znaku
 * rovnala tomu, co předtím přišlo do prohlížeče jako `transaction_id`.
 *
 * Protože je to nedokumentované pole, je všechno kolem něj psané tak, aby
 * jeho zmizení nic nerozbilo: když UUID chybí, tahle funkce neudělá nic a
 * konverze se spojí po staru přes návratovou stránku. Záložní čtení z
 * adresy stránky se stavem objednávky zůstává v parseru dokladu.
 *
 * CO SE TU NEDOHADUJE
 * -------------------
 * Nic podle času, částky ani pořadí dokladů. Spoj vznikne jedině tehdy,
 * když se shoduje celé UUID - hodnota, kterou vyrobil SimpleShop a kterou
 * nikdo zvenčí neuhodne. Když takový proces není, nespojí se nic.
 */

export type OrderLinkOutcome = "no_uuid" | "already_linked" | "no_candidate" | "product_mismatch" | "linked" | "conflict";

export async function linkByOrderUuid(
  store: Pick<
    PurchaseStore,
    "findAttributionByDocument" | "findUnlinkedAttributionByOrderUuid" | "linkDocument"
  >,
  payment: VerifiedPayment,
): Promise<OrderLinkOutcome> {
  if (!payment.orderUuid) return "no_uuid";

  // Opakované doručení webhooku nesmí spoj dělat znovu. Rozhoduje stav v
  // databázi, ne to, kolikrát se sem přišlo.
  const existing = await store.findAttributionByDocument(payment.documentId);
  if (existing) return "already_linked";

  const candidate = await store.findUnlinkedAttributionByOrderUuid(payment.orderUuid);
  if (!candidate) return "no_candidate";

  // Proces si pamatuje, který produkt se v něm objednával. Doklad musí být
  // z téhož - jinak je někde chyba a spojovat se nebude.
  if (candidate.product_key !== payment.productKey) return "product_mismatch";

  const outcome = await store.linkDocument(candidate.checkout_id, payment.documentId, {
    orderUuid: payment.orderUuid,
    value: payment.value,
    currency: payment.currency,
  });

  return outcome === "conflict" ? "conflict" : "linked";
}
