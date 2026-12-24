// Run with: npx tsx --test app/objednavka/objednavky.test.ts
//
// Objednávková a děkovací stránka jsou poslední krok nákupu, takže chyby
// v nich stojí peníze a žádnou z nich sestavení nevidí: klíč formuláře
// mířící na jiný produkt, vložený formulář, ze kterého se potichu stane
// odkaz jinam, druhé objednávkové tlačítko vedle formuláře, zaindexovaná
// stránka, nebo `purchase` na stránce, kde ještě nikdo nic nekoupil.
//
// Od 19. 12. 2026 to není stránka jedna, ale šablona pro tři produkty -
// takže se všechno níž kontroluje pro KAŽDÝ produkt v katalogu, ne jen pro
// kuchařku. Nový produkt tím pádem nejde přidat tak, aby se na něj
// zapomnělo.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { BEGIN_CHECKOUT_EVENT } from "../../lib/analytics/checkout";
import { CHRISTMAS_COOKBOOK_ORDER_PATH } from "../../lib/cookbooks/order";
import { resolveCookbookCheckout } from "../../lib/cookbooks/checkout";
import { CHRISTMAS_COOKBOOK_CHECKOUT_URL } from "../../lib/links";
import {
  ORDERABLE_PRODUCTS,
  beginCheckoutFor,
  findOrderableProduct,
  orderPath,
  resolveOrderUrl,
  simpleShopFormUrl,
  thankYouPath,
} from "../../lib/orders/catalog";
import { PRODUCT_RULES } from "../../lib/purchases/products";

function readSource(relativePath: string): string {
  return readFileSync(fileURLToPath(new URL(relativePath, import.meta.url)), "utf8");
}

/** Zdroják bez komentářů - pro kontroly, co se v kódu objevit NESMÍ. */
function code(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

const ORDER = readSource("./[sluzba]/page.tsx");
const THANKS = readSource("../dekujeme/[sluzba]/page.tsx");
const SHELL = readSource("../../components/orders/OrderShell.tsx");
const ORDER_FOOTER = readSource("../../components/orders/OrderFooter.tsx");
const FORM = readSource("../../components/orders/SimpleShopForm.tsx");
const CATALOG = readSource("../../lib/orders/catalog.ts");
const SALES_PAGE = readSource("../kucharky/vanocni-kucharka/page.tsx");
const RENDERER = readSource("../../components/private-pages/PrivatePageRenderer.tsx");
const SITEMAP = readSource("../sitemap.ts");
const CHECKOUT = readSource("../../lib/analytics/checkout.ts");
const CTA = readSource("../../lib/analytics/cta.ts");

test("OBJEDNAVKA 1: každý produkt z katalogu má obě adresy a obě vedou k nám", () => {
  assert.ok(ORDERABLE_PRODUCTS.length >= 3, "katalog nese kuchařku i obě služby");

  // Jedna routa pro všechny, ne tři kopie.
  assert.ok(existsSync(fileURLToPath(new URL("./[sluzba]/page.tsx", import.meta.url))));
  assert.ok(existsSync(fileURLToPath(new URL("../dekujeme/[sluzba]/page.tsx", import.meta.url))));
  // Staré jednoúčelové stránky jsou pryč - jinak by Next obsloužil jednu
  // adresu dvěma různými soubory a opravovalo by se pokaždé jen v jednom.
  assert.ok(!existsSync(fileURLToPath(new URL("./vanocni-kucharka/page.tsx", import.meta.url))));
  assert.ok(!existsSync(fileURLToPath(new URL("../dekujeme/vanocni-kucharka/page.tsx", import.meta.url))));

  for (const product of ORDERABLE_PRODUCTS) {
    assert.equal(orderPath(product), `/objednavka/${product.slug}`);
    assert.equal(thankYouPath(product), `/dekujeme/${product.slug}`);
    // Vlastní doména, takže nic z toho neotevírá nové okno.
    assert.ok(orderPath(product).startsWith("/"), `${product.slug}: objednávka je naše cesta`);
  }

  // Kuchařka: tatáž adresa jako dřív, jen ji teď obsluhuje sdílená routa.
  assert.equal(CHRISTMAS_COOKBOOK_ORDER_PATH, "/objednavka/vanocni-kucharka");
  assert.equal(CHRISTMAS_COOKBOOK_CHECKOUT_URL, CHRISTMAS_COOKBOOK_ORDER_PATH);
  const checkout = resolveCookbookCheckout();
  assert.equal(checkout.active, true);
  assert.equal(checkout.external, false);
  assert.ok(!code(ORDER).includes("_blank"), "na objednávce nic neotevírá nové okno");
  assert.ok(!code(THANKS).includes("_blank"), "ani na poděkování");
});

test("OBJEDNAVKA 2: katalog je jediný zdroj pravdy a sám si neodporuje", () => {
  const slugy = ORDERABLE_PRODUCTS.map((p) => p.slug);
  const klice = ORDERABLE_PRODUCTS.map((p) => p.productKey);
  const formulare = ORDERABLE_PRODUCTS.map((p) => p.formKey);
  assert.equal(new Set(slugy).size, slugy.length, "slugy jsou jedinečné");
  assert.equal(new Set(klice).size, klice.length, "klíče produktů jsou jedinečné");
  assert.equal(new Set(formulare).size, formulare.length, "dva produkty nesdílejí formulář");

  for (const product of ORDERABLE_PRODUCTS) {
    assert.match(product.slug, /^[a-z0-9-]+$/, `${product.slug}: slug patří do adresy`);
    assert.ok(product.price > 0, `${product.slug}: cena je kladná`);
    assert.equal(product.currency, "CZK");
    assert.ok(product.name.length > 0, `${product.slug}: produkt se jmenuje`);
    // Věta pod názvem je od 23. 12. 2026 nepovinná - rozbor jídelníčku ji
    // nemá. Prázdný řetězec ale ne: to by byl odstavec bez obsahu.
    if (product.orderNote !== undefined) {
      assert.ok(product.orderNote.length > 0, `${product.slug}: prázdná věta pod názvem na stránku nepatří`);
    }
    assert.ok(product.thankYou.nextSteps.length > 0, `${product.slug}: děkovací stránka říká, co bude dál`);
    // Formulář se skládá z klíče, nikdy se nepíše ručně podruhé.
    assert.equal(simpleShopFormUrl(product), `https://form.simpleshop.cz/${product.formKey}/buy/`);
  }

  // Co se dá objednat, musí jít i změřit: jinak by webhook o zaplacení
  // dorazil k produktu, o kterém server nic neví, a konverze by zmizela.
  for (const product of ORDERABLE_PRODUCTS) {
    const rule = PRODUCT_RULES.find((candidate) => candidate.productKey === product.productKey);
    assert.ok(rule, `${product.productKey} chybí v lib/purchases/products.ts`);
    assert.equal(rule.formKey, product.formKey, `${product.productKey}: formulář se v obou tabulkách liší`);
    assert.equal(rule.expectedValue, product.price, `${product.productKey}: cena se v obou tabulkách liší`);
    assert.equal(rule.expectedCurrency, product.currency);
    assert.equal(rule.item.item_id, product.productKey);
    assert.equal(rule.item.item_name, product.name);
  }
});

test("OBJEDNAVKA 3: značka, nadpis, produkt, formulář - v tom pořadí a nic navíc", () => {
  const body = ORDER.slice(ORDER.indexOf("export default async function"));
  const poradi = ["<OrderShell", "<SimpleShopForm"].map((marker) => {
    const at = body.indexOf(marker);
    assert.ok(at > -1, `${marker} na objednávkové stránce chybí`);
    return at;
  });
  assert.deepEqual([...poradi].sort((a, b) => a - b), poradi, "formulář je až za šablonou");

  // Schválené znění.
  assert.match(ORDER, /heading="Dokonči objednávku"/);
  assert.match(SHELL, /logo-fbc\.png/);

  // Prodávalo se předtím. Žádná navigace webu, žádná jeho patička, žádná
  // prodejní sekce a žádné druhé tlačítko místo vyplnění formuláře.
  for (const nechteny of [
    "components/Header",
    "components/Footer",
    "CookbookBuyButton",
    "CookbookStickyBuyBar",
    "CookbookPreviewGallery",
    "NAV_LINKS",
  ]) {
    for (const [jmeno, zdroj] of [["objednávka", ORDER], ["poděkování", THANKS], ["šablona", SHELL]] as const) {
      assert.ok(!code(zdroj).includes(nechteny), `${jmeno} nesmí vykreslovat ${nechteny}`);
    }
  }
  assert.ok(!/Koupit|Objednat nyní/.test(code(ORDER)), "jediné objednávkové tlačítko je to ve formuláři");

  // Jediný obrázek je malé logo. Obálka by na telefonu odsunula první pole
  // pod okraj obrazovky, a kvůli tomu ta stránka je.
  assert.equal(code(SHELL).match(/<Image/g)?.length, 1);
  assert.match(SHELL, /h-9 w-9 shrink-0/);
  assert.match(SHELL, /pt-7/);

  // Cenu říká formulář, ne my - proto se na stránce žádná nepíše.
  for (const product of ORDERABLE_PRODUCTS) {
    assert.ok(
      !code(ORDER).includes(String(product.price)),
      `cena ${product.price} patří do formuláře, ne na stránku`,
    );
  }
});

test("OBJEDNAVKA 4: minimalistická patička nese podmínky, cookies i podporu", () => {
  assert.match(ORDER_FOOTER, /obchodni-podminky/);
  assert.match(ORDER_FOOTER, /ochrana-osobnich-udaju/);
  assert.match(ORDER_FOOTER, /<ConsentSettingsButton/, "souhlas musí jít změnit i odsud");
  assert.match(ORDER_FOOTER, /Nastavení cookies/);
  assert.match(ORDER_FOOTER, /CONTACT_PATH/, "a je odkud napsat, když se něco pokazí");
  assert.match(ORDER_FOOTER, /Kontakt a podpora/);
  // Obě stránky ji dostanou ze šablony, takže se nedá na jedné zapomenout.
  assert.match(SHELL, /<OrderFooter \/>/);
  // Žádná propagace jiných produktů uprostřed rozepsané objednávky.
  for (const lakadlo of ["Vyzkoušet Fit Talíř", "fittalir.fitbezcasu.cz/\"", "21dennivyzva", "jidelnicek-pro"]) {
    assert.ok(!code(ORDER_FOOTER).includes(lakadlo), `patička objednávky nenabízí ${lakadlo}`);
  }
});

test("OBJEDNAVKA 5: formulář je oficiální vložení SimpleShopu a klíč jde z katalogu", () => {
  // Klíče tak, jak je píše vlastní adresa formuláře - velikost písmen
  // rozhoduje, špatný klíč objedná jiný produkt.
  assert.equal(findOrderableProduct("vanocni-kucharka")?.formKey, "LrpNl");
  assert.equal(findOrderableProduct("osobni-rozbor-jidelnicku")?.formKey, "yXnNB");
  assert.equal(findOrderableProduct("4tydenni-podpora")?.formKey, "KbKeK");

  // Napsané jednou, v katalogu, a odtud předané.
  for (const product of ORDERABLE_PRODUCTS) {
    assert.ok(!code(ORDER).includes(`"${product.formKey}"`), `klíč ${product.formKey} jde z katalogu`);
    assert.ok(!code(FORM).includes(product.formKey), "komponenta bere jakýkoli klíč, žádný nemá v sobě");
  }
  assert.match(ORDER, /formKey=\{product\.formKey\}/);

  // Tři části jejich vložení: kontejner, jejich skript, jejich volání.
  assert.match(FORM, /data-SimpleShopForm=\{formKey\}/);
  assert.match(FORM, /https:\/\/form\.simpleshop\.cz\/prj\/js\/SimpleShopService\.js/);
  assert.match(FORM, /window\.sss\("createForm", formKey\)/);
  // Jejich createForm si hashuje odkaz na sebe, takže kontejner zůstává
  // doslova jejich - a React nesmí spravovat, co do něj vloží.
  assert.match(FORM, /utm_source=simpleshop&utm_medium=form&utm_campaign=102306/);
  assert.match(FORM, /dangerouslySetInnerHTML=\{CONTAINER_HTML\}/);
  assert.match(FORM, /if \(created\.current\) return;/);
  assert.match(FORM, /onReady=\{createForm\}/);
});

test("OBJEDNAVKA 6: je to opravdu jejich formulář, ne naše kopie a ne přesměrování", () => {
  // Vlastní pole by sbírala její údaje mimo SimpleShop a musela by se ručně
  // držet v souladu s produktem.
  for (const tag of ["<form", "<input", "<select", "<textarea"]) {
    assert.ok(!code(ORDER).includes(tag), `objednávka nesmí stavět vlastní ${tag}`);
    assert.ok(!code(FORM).includes(tag), `vložení nesmí stavět vlastní ${tag}`);
  }
  // A nesmí se z toho potichu stát odkaz nebo přesměrování na jejich
  // stránku: adresa musí zůstat na web.fitbezcasu.cz, dokud vyplňuje.
  for (const utek of ["redirect(", "router.push", "window.location"]) {
    assert.ok(!code(ORDER).includes(utek), `objednávka nesmí ${utek}`);
    assert.ok(!code(FORM).includes(utek), `vložení nesmí ${utek}`);
  }
  assert.ok(!code(FORM).includes("<iframe"), "iframe je jejich, vkládá ho jejich skript");
});

test("OBJEDNAVKA 7: záchranný odkaz se ukáže až při skutečném problému", () => {
  // Není to druhé objednávkové tlačítko. Řídí ho tatáž zpráva o vykreslení
  // jako begin_checkout, takže když formulář funguje, odkaz není vidět.
  assert.match(FORM, /const \[rescue, setRescue\] = useState\(false\)/);
  assert.match(FORM, /RESCUE_AFTER_MS/);
  assert.match(FORM, /setTimeout\(\(\) => \{\s*if \(!done\) setRescue\(true\);/);
  // Když formulář dorazí pozdě, časovač se zruší a odkaz zmizí - jinak by
  // vedle funkčního formuláře zůstala viset hláška, že se nenačetl.
  assert.match(FORM, /done = true;\s*window\.clearTimeout\(timer\);/);
  assert.match(FORM, /setRescue\(false\);/);
  // A posluchač záchrany poslouchá jen jejich původ a jen jejich zprávu.
  assert.match(FORM, /const handleRendered = \(event: MessageEvent\) => \{\s*if \(event\.origin !== SERVICE_ORIGIN\) return;/);
  assert.match(FORM, /\{rescue && fallbackUrl \?/, "bez skutečného selhání se nevykreslí vůbec");
  // Vede na formulář toho produktu, ne na obecnou stránku obchodu.
  assert.match(ORDER, /fallbackUrl=\{simpleShopFormUrl\(product\)\}/);
  assert.match(CATALOG, /form\.simpleshop\.cz\/\$\{product\.formKey\}\/buy\//);
  // Deset vteřin: dost na pomalou síť, míň než kolik člověk vydrží koukat
  // na prázdno.
  assert.match(FORM, /RESCUE_AFTER_MS = 10_000/);
});

test("OBJEDNAVKA 8: otevření objednávky ani poděkování nevykáže purchase", () => {
  // Příchod k formuláři není nákup a nic tady neví, jestli zaplatila - to
  // se stane až na jejich bráně.
  for (const source of [ORDER, FORM, CHECKOUT, SHELL, ORDER_FOOTER]) {
    assert.ok(!/purchase/i.test(code(source)), "žádná událost purchase");
  }
  // Děkovací stránka smí o purchase jen mluvit v komentáři - vykázat ho
  // nesmí. Konverzi hlásí výhradně webhook po uhrazení.
  assert.ok(!/dataLayer|fbq\(|pushPurchase/.test(code(THANKS)), "poděkování nic neměří");
  // A nic z toho není měřené CTA: cta_click, který ji sem přivedl, patřil
  // prodejní stránce.
  assert.ok(!code(ORDER).includes("ctaAttrs"));
  assert.ok(!code(FORM).includes("ctaAttrs"));
});

test("OBJEDNAVKA 9: děkovací stránka netvrdí nic, co neví, a neprozradí cizí objednávku", () => {
  // Nadpis mluví o OBJEDNÁVCE, ne o platbě: platí i při převodu, kdy
  // zaplaceno ještě není. Vlastní nadpis smí mít kterýkoli produkt - obnova
  // podpory ho má - ale podmínka zůstává stejná pro všechny.
  assert.match(THANKS, /heading=\{product\.thankYou\.heading \?\? "Děkujeme, objednávka je přijatá"\}/);
  for (const product of ORDERABLE_PRODUCTS) {
    if (!product.thankYou.heading) continue;
    assert.ok(
      !/zaplac|uhrazen|platb/i.test(product.thankYou.heading),
      `${product.slug}: vlastní nadpis nesmí tvrdit nic o platbě`,
    );
  }
  // O platbě se vyjadřuje jedině OrderReturn, a to podle odpovědi serveru.
  assert.match(THANKS, /<OrderReturn \/>/);
  const RETURN = readSource("../../components/orders/OrderReturn.tsx");
  assert.match(RETURN, /"checking" \| "paid" \| "awaiting_payment" \| "unknown"/);
  // Stav se nehádá z návratu z brány ani z adresy.
  assert.ok(!/searchParams[\s\S]{0,40}paid/.test(code(RETURN)), "stav neplyne z adresy");

  // Kroky i zmínka o e-mailu jsou z katalogu, ne vymyšlené v šabloně.
  assert.match(THANKS, /product\.thankYou\.nextSteps\.map/);
  assert.match(THANKS, /product\.thankYou\.emailNote \?/, "o e-mailu se mluví jen tam, kde opravdu chodí");
  // Odstavec pod čárou jde na stránku doslova. Do 20. 12. 2026 k němu
  // šablona přidávala vlastní větu o spamu - jakmile si ji služba nese ve
  // svém vlastním textu, řekla by se dvakrát.
  assert.match(THANKS, /\{product\.thankYou\.emailNote\}\s*<\/p>/, "nic se k němu nepřipojuje");
  assert.ok(!/spam|hromadn/i.test(code(THANKS)), "kam se kouknout pro e-mail říká katalog, ne šablona");
  // Žádný termín, který nikdo neslíbil.
  assert.ok(!/do 24 hodin|do druhého dne|obratem|do \d+ dn/i.test(THANKS), "žádné nepotvrzené termíny");
  // Sdílený rámeček se stavem platby nesmí jmenovat zboží jednoho produktu.
  // Do 19. 12. 2026 v něm stálo "Kuchařku ti pošleme e-mailem" - a jakmile
  // šablonu převzaly obě služby osobní podpory, slibovalo to kuchařku i
  // tomu, kdo si koupil rozbor jídelníčku. Co se doručuje, říká jedině
  // sekce "Co bude dál", a ta to bere z katalogu.
  const RETURN_CODE = code(RETURN);
  for (const product of ORDERABLE_PRODUCTS) {
    assert.ok(
      !RETURN_CODE.includes(product.name),
      `rámeček se stavem platby nesmí jmenovat ${product.name}`,
    );
  }
  for (const zbozi of ["Kuchařku", "kuchařku", "rozbor", "podporu ti"]) {
    assert.ok(!RETURN_CODE.includes(zbozi), `rámeček se stavem platby nesmí mluvit o "${zbozi}"`);
  }

  // Kontakt na podporu a cesta zpět.
  assert.match(THANKS, /mailto:podpora@fitbezcasu\.cz/);
  assert.match(THANKS, /Zpět na Fit bez času/);
  // Žádný upsell po objednávce.
  for (const nabidka of ["21dennivyzva", "jidelnicek-pro-zdrave", "Vyzkoušet"]) {
    assert.ok(!code(THANKS).includes(nabidka), `po objednávce se nenabízí ${nabidka}`);
  }
});

test("OBJEDNAVKA 10: objednávka ani poděkování nepatří do vyhledávání", () => {
  for (const [jmeno, zdroj] of [["objednávka", ORDER], ["poděkování", THANKS]] as const) {
    assert.match(zdroj, /robots: \{ index: false, follow: false \}/, `${jmeno} je noindex`);
  }
  // Sitemapa vypisuje adresy po jedné, takže tohle je kontrola, že tam
  // nikdo tyhle dvě nepřidal.
  assert.ok(!SITEMAP.includes("objednavka"), "objednávka není v sitemapě");
  assert.ok(!SITEMAP.includes("dekujeme"), "poděkování není v sitemapě");
  assert.ok(!SITEMAP.includes("ORDERABLE_PRODUCTS"));
});

test("OBJEDNAVKA 11: prodejní stránky posílají na naši objednávku, ne do SimpleShopu", () => {
  // Kuchařka: kolik má nákupních ploch, tolik má odkazů na tutéž jednu
  // konstantu. Pravidlo, ne číslo: počet se odvozuje ze stránky samotné,
  // takže přidaná nebo zrušená sekce ho nerozbije, ale natvrdo napsaná
  // adresa ano. (23. 12. 2026 jedna sekce zmizela a dřívější "sedm" tenhle
  // test shodilo, přestože na stránce nebylo nic špatně.)
  const tlacitka = (SALES_PAGE.match(/<CookbookBuyButton/g) ?? []).length;
  const lista = (SALES_PAGE.match(/<CookbookStickyBuyBar/g) ?? []).length;
  assert.ok(tlacitka >= 4, "prodejní stránka si drží nákupní tlačítka v textu");
  assert.equal(lista, 1, "a jednu lištu na telefonu");
  assert.equal(
    SALES_PAGE.match(/href=\{CHRISTMAS_COOKBOOK_CHECKOUT_URL\}/g)?.length,
    tlacitka + lista,
    "každé nákupní tlačítko i lišta čtou tutéž konstantu, žádná adresa natvrdo",
  );
  assert.ok(!/simpleshop/i.test(SALES_PAGE), "prodejní stránka nikdy neodkazuje formulář přímo");
  assert.match(SALES_PAGE, /offerUrl: absoluteUrl\(CHRISTMAS_COOKBOOK_CHECKOUT_URL\)/);

  // Osobní podpora: adresy tlačítek jsou v databázi, takže je přepisuje
  // resolver v kódu. Každý známý formulář se musí přepsat na naši cestu.
  for (const product of ORDERABLE_PRODUCTS) {
    assert.equal(resolveOrderUrl(simpleShopFormUrl(product)), orderPath(product));
    // I bez koncového lomítka - v datech může být obojí.
    assert.equal(resolveOrderUrl(`https://form.simpleshop.cz/${product.formKey}/buy`), orderPath(product));
  }
  // Neznámý formulář projde beze změny: tlačítko, které vede po staru, je
  // pořád lepší než tlačítko, které nevede nikam.
  const neznamy = "https://form.simpleshop.cz/ZZZZZ/buy/";
  assert.equal(resolveOrderUrl(neznamy), neznamy);
  assert.equal(resolveOrderUrl(undefined), undefined);
  // A renderer prodejních stránek ho opravdu používá - na všech místech,
  // kde se adresa tlačítka čte.
  assert.ok(RENDERER.includes("resolveOrderUrl"), "renderer přepis používá");
  assert.equal(
    RENDERER.match(/page\.salesLinks\[[^\]]+\]/g)?.length,
    RENDERER.match(/resolveOrderUrl\(/g)?.length,
    "každé čtení salesLinks prochází přepisem",
  );
});

test("OBJEDNAVKA 12: begin_checkout říká, co si objednává, jednou, a až když formulář stojí", () => {
  // Vlastní jméno GA4 pro tenhle okamžik, takže ho tag mapuje bez překladu.
  assert.equal(BEGIN_CHECKOUT_EVENT, "begin_checkout");

  for (const product of ORDERABLE_PRODUCTS) {
    const payload = beginCheckoutFor(product);
    assert.equal(payload.currency, product.currency);
    assert.equal(payload.value, product.price);
    assert.equal(payload.items.length, 1);
    const [item] = payload.items;
    assert.equal(item.item_id, product.productKey);
    assert.equal(item.item_name, product.name);
    assert.equal(item.price, product.price);
    assert.equal(item.quantity, 1);
  }

  // Posílá se tak, jak to GA4 dokumentuje: nejdřív se smaže předchozí
  // ecommerce objekt, pak teprve událost.
  assert.match(CHECKOUT, /push\(\{ ecommerce: null \}\)/);
  assert.match(CHECKOUT, /event: BEGIN_CHECKOUT_EVENT/);
  // A hlásí se až ze zprávy o vykreslení, ne z připojení komponenty.
  assert.match(FORM, /if \(reported\.current\) return;/);
  assert.match(FORM, /reported\.current = true;\s*pushBeginCheckout\(checkout\)/);
});

test("OBJEDNAVKA 13: každá placená služba má na prodejní stránce vlastní cíl cta_click", () => {
  // Tři placené služby, tři cíle. Obnova je jiný nákup jiné zákaznice -
  // tu stránku dostává e-mailem ta, která už čtyři týdny prošla - takže
  // společný cíl s prvními čtyřmi týdny by smíchal první prodej
  // s pokračováním a report by neřekl, co se vlastně prodává.
  //
  // 24. 12. 2026 přibyl čtvrtý cíl, personal_coaching: tlačítko rozcestníku,
  // které nic neprodává, jen otevírá přihlášku zájemkyň o osobní vedení.
  // Počítají se RŮZNÉ cíle, ne výskyty - tatáž služba má tlačítko na víc
  // plochách a každé z nich nese týž cíl.
  const cile = new Set(code(RENDERER).match(/target: "[a-z_]+"/g) ?? []);
  assert.deepEqual([...cile].sort(), [
    'target: "four_week_renewal"',
    'target: "four_week_support"',
    'target: "personal_coaching"',
    'target: "personal_diet_review"',
  ]);

  // Tlačítko obnovy nese celou značku, ne jen cíl: bez `id` a `location`
  // by se klik v reportu nedal odlišit od ostatních ploch.
  assert.match(
    code(RENDERER),
    /id: "support_purchase_four_week_renewal", location: "support_purchase", target: "four_week_renewal"/,
  );

  // A ten cíl je opravdu ve výčtu CtaTarget, ne jen řetězec v komponentě.
  // Bez středníku: od 24. 12. 2026 není poslední v pořadí.
  assert.match(code(CTA), /\| "four_week_renewal"/);
});

test("OBJEDNAVKA 14: žádná objednávka osobní podpory nemá pod názvem větu a nezůstalo po ní prázdné místo", () => {
  // 23. 12. 2026: ze všech tří objednávek osobní podpory zmizela věta,
  // která slibovala doručení po OBJEDNÁNÍ, zatímco prodejní i děkovací
  // stránka ho váží na ZAPLACENÍ.
  //
  // Hlídá se pravidlo, ne výčet: větu pod názvem nesmí mít ŽÁDNÁ služba
  // osobní podpory, takže i služba přidaná později musí být jednotná,
  // nebo tenhle test spadne.
  const osobniPodpora = ORDERABLE_PRODUCTS.filter((product) => product.category === "osobni-podpora");
  for (const slug of ["osobni-rozbor-jidelnicku", "4tydenni-podpora", "obnova-4tydenni-podpory"]) {
    assert.ok(
      osobniPodpora.some((product) => product.slug === slug),
      `${slug} patří do osobní podpory`,
    );
  }
  for (const sluzba of osobniPodpora) {
    assert.equal(sluzba.orderNote, undefined, `${sluzba.slug} nemá větu pod názvem`);
  }
  // Zdroják bez komentářů: vysvětlivky výš ty věty citují, a citace není
  // text na stránce.
  for (const veta of [
    "Po objednávce ti pošleme vstupní dotazník",
    "Po objednávce ti pošleme informace k zahájení spolupráce",
    "Po objednávce ti pošleme potvrzení a informace k pokračování",
  ]) assert.ok(!code(CATALOG).includes(veta), `ta věta se do katalogu nesmí vrátit: ${veta}`);

  // Chybějící věta nesmí zůstat jako prázdný odstavec: šablona ho
  // vykresluje jen tehdy, když nějakou větu opravdu dostane.
  assert.match(SHELL, /\{note \? \(/, "odstavec stojí a padá s větou");
  assert.match(SHELL, /\) : null\}/);
  assert.ok(!/note \?\? ""/.test(code(SHELL)), "prázdný řetězec není náhrada za chybějící větu");

  // Zbytek stránky zůstává: nadpis, název produktu i formulář.
  assert.match(ORDER, /heading="Dokonči objednávku"/);
  assert.match(ORDER, /product=\{product\.name\}/);
  assert.match(ORDER, /note=\{product\.orderNote\}/);
  assert.match(ORDER, /formKey=\{product\.formKey\}/);

  // Kuchařka svoji větu má dál - úprava se jí zatím netýkala, a tím se
  // zároveň ověřuje, že věta pod názvem jde pořád vykreslit.
  const kucharka = findOrderableProduct("vanocni-kucharka");
  assert.ok(kucharka, "vanocni-kucharka je v katalogu");
  assert.ok(kucharka.orderNote && kucharka.orderNote.length > 0, "kuchařce věta pod názvem zůstává");
});

test("OBJEDNAVKA 15: děkovací stránka je čitelná - běžný text 16 px, nadpis a čísla kroků větší", () => {
  // 23. 12. 2026: typografická úprava společné šablony všech čtyř
  // děkovacích stránek. Žádné copy, žádná logika - jen velikost písma.
  // Hlídá se pravidlo, ne počet: běžný text na téhle stránce nesmí
  // zůstat na text-sm ani v jednom z obou souborů, ze kterých se skládá.
  const RETURN_SRC = readSource("../../components/orders/OrderReturn.tsx");
  for (const [jmeno, zdroj] of [
    ["poděkování", THANKS],
    ["rámeček se stavem platby", RETURN_SRC],
  ] as const) {
    assert.ok(!/text-sm leading-relaxed/.test(code(zdroj)), `${jmeno}: běžný text zůstal na text-sm`);
    assert.match(code(zdroj), /text-base leading-relaxed/, `${jmeno}: běžný text má být text-base`);
  }
  // Tři běžné texty poděkování: krok, odstavec pod čárou, kontakt pod
  // rámečkem. Čtyři v rámečku: jeden pro každý stav platby.
  assert.equal((code(THANKS).match(/text-base leading-relaxed/g) ?? []).length, 3);
  assert.equal((code(RETURN_SRC).match(/text-base leading-relaxed/g) ?? []).length, 4);

  // Nadpis rámečku je větší než text pod ním.
  assert.match(THANKS, /className="text-lg font-extrabold tracking-tight[^"]*">Co bude dál<\/h2>/);

  // Číslo kroku: větší písmo i kolečko, aby v něm nesedělo natěsno.
  assert.match(THANKS, /h-7 w-7 shrink-0[^"]*text-sm font-black/);
  assert.ok(!/h-6 w-6[^"]*text-xs font-black/.test(code(THANKS)), "staré malé kolečko je pryč");

  // Co se měnit nesmělo.
  assert.match(SHELL, /text-3xl font-bold leading-\[1\.1\]/, "hlavní nadpis beze změny");
  assert.match(SHELL, /mt-2 text-center text-lg font-semibold/, "název produktu beze změny");
  assert.match(SHELL, /h-9 w-9 shrink-0/, "logo beze změny");
  assert.match(THANKS, /rounded-full px-7 py-3 text-sm font-bold text-white/, "tlačítko zpět beze změny");
  assert.match(ORDER_FOOTER, /text-center text-xs leading-relaxed/, "právní patička beze změny");

  // A objednávkové stránky se téhle úpravy netýkaly.
  assert.ok(!code(ORDER).includes("text-base leading-relaxed"), "objednávka zůstala, jak byla");
});
