/**
 * Které digitální produkty umíme změřit, a jak se jmenují v GA4.
 *
 * WHY A TABLE AND NOT ONE CONSTANT
 * --------------------------------
 * Vánoční kuchařka je první, ne poslední. Další kuchařka nebo e-book
 * znamená jednu položku sem a jednu proměnnou prostředí s jejím ID ve
 * SimpleShopu - žádný druhý webhook, žádná druhá implementace purchase.
 *
 * KLÍČ TABULKY JE NÁŠ, ID JE SIMPLESHOPU
 * --------------------------------------
 * `productKey` je náš vlastní stabilní řetězec (jde do analytiky a do
 * databáze). `externalProductIdEnvVar` říká, ve které proměnné prostředí je
 * SKUTEČNÉ interní ID produktu ve SimpleShopu - to je číslo z jejich
 * administrace, které webhook posílá jako {id_product}, a NENÍ to klíč
 * prodejního formuláře (`LrpNl`). Ty dvě věci se vědomě nikde nespojují: s
 * klíčem formuláře se v administraci nic nedohledá a webhook ho neposílá.
 *
 * ID v proměnné prostředí, a ne v kódu, protože ho nelze uhodnout - musí se
 * přečíst v administraci SimpleShopu a ověřit proti skutečnému dokladu.
 */

/** Jedna položka GA4 `items`, přesně jak ji GA4 i Meta očekávají. */
export type PurchaseItem = {
  item_id: string;
  item_name: string;
  item_category: string;
  price: number;
  quantity: number;
};

export type ProductRule = {
  /** Náš klíč. Objeví se v databázi a v `product_key` konverze. */
  productKey: string;
  /** Proměnná prostředí s interním ID produktu ve SimpleShopu. */
  externalProductIdEnvVar: string;
  /** Klíč prodejního formuláře - jen pro dohledání, nikdy pro ověřování. */
  formKey: string;
  /** Cena, kterou očekáváme. Doklad, který říká něco jiného, konverzi nevykáže. */
  expectedValue: number;
  expectedCurrency: string;
  item: PurchaseItem;
};

export const PRODUCT_RULES: readonly ProductRule[] = [
  {
    productKey: "vanocni-kucharka",
    externalProductIdEnvVar: "SIMPLESHOP_PRODUCT_VANOCNI_KUCHARKA_ID",
    formKey: "LrpNl",
    expectedValue: 197,
    expectedCurrency: "CZK",
    item: {
      item_id: "vanocni-kucharka",
      item_name: "Vánoční kuchařka Fit bez času",
      item_category: "kucharky",
      price: 197,
      quantity: 1,
    },
  },
  {
    // Osobní rozbor jídelníčku, 490 Kč. Prodejní stránka
    // /nabidka-podpory/osobni-rozbor-jidelnicku, objednávka
    // /objednavka/osobni-rozbor-jidelnicku.
    productKey: "osobni-rozbor-jidelnicku",
    externalProductIdEnvVar: "SIMPLESHOP_PRODUCT_OSOBNI_ROZBOR_ID",
    formKey: "yXnNB",
    expectedValue: 490,
    expectedCurrency: "CZK",
    item: {
      item_id: "osobni-rozbor-jidelnicku",
      item_name: "Osobní rozbor jídelníčku",
      item_category: "osobni-podpora",
      price: 490,
      quantity: 1,
    },
  },
  {
    // 4týdenní podpora, 990 Kč. Prodejní stránka
    // /nabidka-podpory/emailova-konzultace (slug zůstal, jak byl),
    // objednávka /objednavka/4tydenni-podpora.
    productKey: "4tydenni-podpora",
    externalProductIdEnvVar: "SIMPLESHOP_PRODUCT_4TYDENNI_PODPORA_ID",
    formKey: "KbKeK",
    expectedValue: 990,
    expectedCurrency: "CZK",
    item: {
      item_id: "4tydenni-podpora",
      item_name: "4týdenní podpora",
      item_category: "osobni-podpora",
      price: 990,
      quantity: 1,
    },
  },
  {
    // Obnova 4týdenní podpory, 990 Kč, SimpleShop 153112. Prodejní stránka
    // /nabidka-podpory/obnoveni-emailove-konzultace (privátní stránka ze
    // Supabase), objednávka /objednavka/obnova-4tydenni-podpory.
    //
    // Cena je stejná jako u prvních čtyř týdnů a ověřuje se stejně přísně:
    // doklad na jinou částku konverzi nevykáže. Kdyby se obnova někdy
    // prodávala se slevou, je to vidět jako value_mismatch, ne jako ticho.
    productKey: "obnova-4tydenni-podpory",
    externalProductIdEnvVar: "SIMPLESHOP_PRODUCT_OBNOVA_4TYDENNI_PODPORA_ID",
    formKey: "AaQ83",
    expectedValue: 990,
    expectedCurrency: "CZK",
    item: {
      item_id: "obnova-4tydenni-podpory",
      item_name: "Obnova 4týdenní podpory",
      item_category: "osobni-podpora",
      price: 990,
      quantity: 1,
    },
  },
];

export function findProductRuleByKey(productKey: string): ProductRule | null {
  return PRODUCT_RULES.find((rule) => rule.productKey === productKey) ?? null;
}

/**
 * Najde produkt podle ID, které přišlo ve webhooku. Čte proměnné prostředí,
 * takže produkt bez nastaveného ID se nikdy nenajde - a to je úmysl: dokud
 * ID nikdo neověřil v administraci, nesmí se za ten produkt nic vykázat.
 */
export function findProductRuleByExternalProductId(
  externalProductId: string,
  env: NodeJS.ProcessEnv = process.env,
): ProductRule | null {
  const wanted = externalProductId.trim();
  if (!wanted) return null;

  for (const rule of PRODUCT_RULES) {
    const configured = env[rule.externalProductIdEnvVar]?.trim();
    if (configured && configured === wanted) return rule;
  }

  return null;
}
