import type { BeginCheckout } from "@/lib/analytics/checkout";
import { COOKBOOK_PRICE_AMOUNT, COOKBOOK_PRICE_CURRENCY } from "@/lib/cookbooks/vanocni-kucharka";

/**
 * Každý produkt, který se dá na tomhle webu objednat - na jednom místě.
 *
 * PROČ TABULKA A NE TŘI STRÁNKY
 * -----------------------------
 * Objednávka a děkovací stránka vypadají u všech produktů stejně a liší se
 * jen tím, co se objednává. Dokud to byly tři soubory, znamenal nový
 * produkt tři kopie - a tři místa, kde se dá zapomenout na noindex nebo na
 * patičku. Teď je nový produkt jedna položka v tomhle poli: obě routy ho
 * samy vygenerují (viz generateStaticParams) a obě stránky si odsud vezmou
 * všechno, co říkají.
 *
 * CO SEM PATŘÍ A CO UŽ NE
 * -----------------------
 * Sem patří jen to, co o produktu ví NÁŠ web: jak se jmenuje, co stojí,
 * kterým formulářem se objednává a co se stane po objednání. Nepatří sem
 * interní ID produktu ve SimpleShopu - to je tajemství v proměnné
 * prostředí a žije v lib/purchases/products.ts, protože se o něj opírá
 * ověřování plateb, ne vzhled stránky.
 *
 * PRAVDIVOST JE TU PODMÍNKA, NE STYL
 * ----------------------------------
 * `thankYou` popisuje, co se SKUTEČNĚ stane - věty jsou převzaté z prodejní
 * stránky té které služby, ne vymyšlené. Žádný termín, který nemáme
 * potvrzený: "ozveme se do 24 hodin" tu nenajdeš, protože to nikdo
 * neslíbil. Když se proces změní, mění se text tady, ne v šabloně.
 */

export type OrderableProduct = {
  /** Poslední část adresy: /objednavka/<slug> i /dekujeme/<slug>. */
  slug: string;
  /**
   * Náš stabilní klíč produktu. Jde do GA4 jako `item_id`, do databáze
   * měření a do cesty webhooku. Musí se shodovat s `productKey`
   * v lib/purchases/products.ts - jedna objednávka, jeden název všude.
   */
  productKey: string;
  /**
   * Klíč prodejního formuláře SimpleShopu, přesně jak ho píše jeho vlastní
   * adresa (https://form.simpleshop.cz/<klíč>/buy/) - velikost písmen
   * rozhoduje. Jiný klíč tu znamená, že se objedná jiný produkt, proto je
   * zapsaný jednou, tady.
   */
  formKey: string;
  /** Jak se produkt jmenuje na objednávce a v měření. */
  name: string;
  price: number;
  currency: string;
  /** Skupina produktu v GA4. */
  category: string;
  /**
   * Jedna věta pod názvem na objednávkové stránce. Krátká a věcná: sem
   * dorazila rozhodnutá, takže se tu už neprodává.
   *
   * Nepovinná. Produkt bez ní má pod názvem rovnou formulář: šablona
   * odstavec vůbec nevykreslí, takže po vynechané větě nezůstane prázdné
   * místo.
   */
  orderNote?: string;
  /** Kam vedou prodejní stránky tohohle produktu - jen pro dohledání. */
  salesPath: string;
  thankYou: {
    /**
     * Vlastní nadpis děkovací stránky. Většina produktů ho nemá a dostane
     * výchozí "Děkujeme, objednávka je přijatá" - ta věta mluví o
     * OBJEDNÁVCE, ne o platbě, takže platí i při převodu, kdy zaplaceno
     * ještě není. Vlastní nadpis musí splňovat totéž: o zaplacení se smí
     * vyjádřit jedině OrderReturn, a to podle odpovědi serveru.
     */
    heading?: string;
    /** Co se bude dít dál. Převzaté ze skutečného procesu služby. */
    nextSteps: readonly string[];
    /**
     * Odstavec pod oddělovací čárou: co přijde e-mailem a kde ho hledat,
     * kdyby nedorazil. Celé znění je tady, protože u každé služby chodí něco
     * jiného - šablona k němu nepřidává ani slovo, jinak by se u jedné
     * služby věta o spamu řekla dvakrát. `null` znamená, že se o žádném
     * e-mailu nic netvrdí.
     */
    emailNote: string | null;
  };
};

export const ORDERABLE_PRODUCTS: readonly OrderableProduct[] = [
  {
    slug: "vanocni-kucharka",
    productKey: "vanocni-kucharka",
    formKey: "LrpNl",
    name: "Vánoční kuchařka Fit bez času",
    price: COOKBOOK_PRICE_AMOUNT,
    currency: COOKBOOK_PRICE_CURRENCY,
    category: "kucharky",
    orderNote: "Kuchařku i oba bonusy dostaneš e-mailem hned po zaplacení.",
    salesPath: "/kucharky/vanocni-kucharka",
    thankYou: {
      nextSteps: [
        "Kuchařku a oba bonusy ti pošleme e-mailem ve formátu PDF.",
        "Stáhni si je do telefonu nebo do počítače, ať je máš po ruce i bez internetu.",
      ],
      emailNote:
        "E-mail s kuchařkou chodí automaticky na adresu, kterou jsi zadala v objednávce. Kdyby nikde nebyl, mrkni do hromadné pošty a do spamu.",
    },
  },
  {
    slug: "osobni-rozbor-jidelnicku",
    productKey: "osobni-rozbor-jidelnicku",
    formKey: "yXnNB",
    name: "Osobní rozbor jídelníčku",
    price: 490,
    currency: "CZK",
    category: "osobni-podpora",
    // Bez věty pod názvem (23. 12. 2026). Stála tu "Po objednávce ti
    // pošleme vstupní dotazník a přesný postup." - jenže dotazník odchází
    // až po ZAPLACENÍ, jak říká prodejní i děkovací stránka. Na posledním
    // kroku nákupu tak stál jediný text, který to měl obráceně.
    salesPath: "/nabidka-podpory/osobni-rozbor-jidelnicku",
    thankYou: {
      nextSteps: [
        "Po uhrazení objednávky ti pošleme e-mail se všemi potřebnými instrukcemi k osobnímu rozboru jídelníčku.",
        "Získáš také přístup do aplikace Fit Talíř na 30 dní. Informace k aktivaci přístupu ti přijdou e-mailem.",
      ],
      emailNote: "Pokud e-mail nenajdeš v doručené poště, zkontroluj také hromadnou poštu a spam.",
    },
  },
  {
    slug: "4tydenni-podpora",
    productKey: "4tydenni-podpora",
    formKey: "KbKeK",
    name: "4týdenní podpora",
    price: 990,
    currency: "CZK",
    category: "osobni-podpora",
    // Bez věty pod názvem (23. 12. 2026), ze stejného důvodu jako u rozboru
    // jídelníčku: informace k zahájení odcházejí až po ZAPLACENÍ, jak teď
    // říká prodejní i děkovací stránka.
    salesPath: "/nabidka-podpory/emailova-konzultace",
    thankYou: {
      nextSteps: [
        "Po uhrazení objednávky ti pošleme informace k zahájení spolupráce.",
        "Po dobu čtyř týdnů budeš dostávat pravidelnou týdenní zpětnou vazbu e-mailem.",
        "Budeš mít také možnost přidat se do naší skupiny na WhatsAppu.",
      ],
      emailNote:
        "Všechny potřebné informace ti přijdou e-mailem. Pokud e-mail nenajdeš v doručené poště, zkontroluj také hromadnou poštu a spam.",
    },
  },
  {
    // Obnova 4týdenní podpory, 990 Kč, SimpleShop 153112. Prodejní stránka
    // není v repozitáři: je to privátní stránka ze Supabase
    // (nabidka-podpory/obnoveni-emailove-konzultace), kterou majitelka
    // posílá ručně e-mailem po skončení prvních čtyř týdnů. Do navigace
    // ani do sitemapy proto nepatří - a nemůže se tam dostat ani omylem,
    // obě routy jsou noindex a sitemapa vypisuje adresy po jedné.
    //
    // Jakmile je tenhle klíč formuláře v katalogu, přepíše resolveOrderUrl
    // tlačítko té prodejní stránky na naši objednávku samo. Řádek
    // v produkční databázi se kvůli tomu nemění.
    slug: "obnova-4tydenni-podpory",
    productKey: "obnova-4tydenni-podpory",
    formKey: "AaQ83",
    name: "Obnova 4týdenní podpory",
    price: 990,
    currency: "CZK",
    category: "osobni-podpora",
    // Bez věty pod názvem (23. 12. 2026), ze stejného důvodu jako u obou
    // předchozích služeb: stála tu "Po objednávce ti pošleme potvrzení a
    // informace k pokračování.", jenže potvrzení odchází až po ZAPLACENÍ,
    // jak teď říká prodejní i děkovací stránka. Všechny tři objednávky
    // osobní podpory tak mají pod názvem rovnou formulář.
    salesPath: "/nabidka-podpory/obnoveni-emailove-konzultace",
    thankYou: {
      heading: "Děkujeme, že pokračuješ s námi!",
      nextSteps: [
        "E-mailem ti pošleme potvrzení a informace k pokračování spolupráce.",
        "Navážeme na tvoje dosavadní pokroky a budeme společně pokračovat další čtyři týdny.",
        "Nadále můžeš využívat naši podporu prostřednictvím WhatsAppu.",
      ],
      emailNote:
        "Všechny potřebné informace ti přijdou e-mailem. Pokud e-mail nenajdeš v doručené poště, zkontroluj také hromadnou poštu a spam.",
    },
  },
] as const;

export function findOrderableProduct(slug: string): OrderableProduct | null {
  return ORDERABLE_PRODUCTS.find((product) => product.slug === slug) ?? null;
}

/**
 * Co se nahlásí do GA4 ve chvíli, kdy se formulář SKUTEČNĚ vykreslí - viz
 * components/orders/SimpleShopForm.tsx. Cena se bere z téhle tabulky,
 * takže se report a prodejní stránka nemůžou rozejít v tom, co produkt
 * stojí. Kolik si SimpleShop opravdu řekne, zůstává jeho věc: kdyby se ta
 * dvě čísla rozešla, je špatně měření, ne objednávka.
 */
export function beginCheckoutFor(product: OrderableProduct): BeginCheckout {
  return {
    currency: product.currency,
    value: product.price,
    items: [
      {
        item_id: product.productKey,
        item_name: product.name,
        item_category: product.category,
        price: product.price,
        quantity: 1,
      },
    ],
  };
}

/** Adresa, kde formulář tohohle produktu žije u SimpleShopu. */
export function simpleShopFormUrl(product: OrderableProduct): string {
  return `https://form.simpleshop.cz/${product.formKey}/buy/`;
}

/**
 * Přepis odkazu "rovnou do SimpleShopu" na naši vlastní objednávkovou
 * stránku.
 *
 * PROČ TO NENÍ ZMĚNA V DATABÁZI
 * -----------------------------
 * Adresy objednávkových tlačítek u osobní podpory nejsou v repozitáři -
 * jsou v Supabase, v poli `salesLinks` té které stránky, a tenhle web k nim
 * má jen čtecí klíč. Kdyby se přesměrování řešilo přepisem těch řádků,
 * znamenalo by to zásah do produkční databáze a nedalo by se otestovat.
 * Takhle rozhoduje kód: co se v datech tváří jako formulář produktu, který
 * umíme objednat u sebe, se vykreslí jako odkaz na naši stránku.
 *
 * Neznámý formulář projde beze změny. To je schválně: když někdo založí
 * nový produkt a do katalogu ho nepřidá, tlačítko bude dál fungovat po
 * staru - mířit jinam nebo nikam by bylo horší než chybějící vlastní
 * stránka.
 */
const SIMPLESHOP_FORM_URL = /^https:\/\/form\.simpleshop\.cz\/([A-Za-z0-9]+)\/buy\/?$/;

export function resolveOrderUrl(url: string | undefined): string | undefined {
  if (!url) return url;
  const match = SIMPLESHOP_FORM_URL.exec(url.trim());
  if (!match) return url;
  const product = ORDERABLE_PRODUCTS.find((candidate) => candidate.formKey === match[1]);
  return product ? orderPath(product) : url;
}

export function orderPath(product: OrderableProduct): string {
  return `/objednavka/${product.slug}`;
}

export function thankYouPath(product: OrderableProduct): string {
  return `/dekujeme/${product.slug}`;
}
