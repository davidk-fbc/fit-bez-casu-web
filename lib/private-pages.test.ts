import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";

// Node's built-in TypeScript test runner needs the explicit extension.
// @ts-expect-error TS5097 is intentionally limited to this Node-only test entry.
import { getSupportOfferSeo, SUPPORT_OFFER_INDEXABLE_SLUGS } from "./support-offer-seo.ts";

const root = (path: string) => readFileSync(fileURLToPath(new URL(`../${path}`, import.meta.url)), "utf8");
const data = root("lib/private-pages.ts");
const supportCopy = root("lib/support-offer-copy.ts");
const renderer = root("components/private-pages/PrivatePageRenderer.tsx");
const icons = root("components/icons.tsx");
const route = root("app/nabidka-podpory/[[...segments]]/page.tsx");
const preview = root("app/nabidka-podpory/nahled/[token]/page.tsx");
const layout = root("app/nabidka-podpory/layout.tsx");
const sitemap = root("app/sitemap.ts");
const navigation = root("lib/navigation.ts");
const footer = root("components/Footer.tsx");
const header = root("components/Header.tsx");
const homepage = root("app/page.tsx");
const blogIndex = root("app/blog/(index)/page.tsx");

test("public and preview data use read-only RPC requests with no-store cache", () => {
  assert.match(data, /rpc\/\$\{/); assert.match(data, /method: "POST"/); assert.match(data, /cache: "no-store"/);
  assert.doesNotMatch(data, /service.role|service_role|SUPABASE_SECRET/iu);
});

test("runtime parser recognizes exactly the three supported page types", () => {
  for (const type of ["support_overview", "service_detail", "service_renewal"]) assert.match(data, new RegExp(type));
  assert.doesNotMatch(data, /dangerouslySetInnerHTML/);
});

test("runtime parser accepts expanded titled copy while preserving legacy string items", () => {
  assert.match(data, /PrivatePageDetailItem = string \| \{ title: string; text: string \}/);
  assert.match(data, /detailItemList/);
  for (const field of ["closingTitle", "closingText", "audienceTitle", "benefitsTitle", "processTitle", "inclusionsTitle", "objectionTitle", "objectionText", "continuityTitle", "priceTitle", "ctaSupportText"]) assert.match(data, new RegExp(field));
});

test("runtime parser isolates safe structured contact links from generic sales URLs", () => {
  assert.match(data, /PrivatePageContact/); assert.match(data, /safeContactEmailUrl/); assert.match(data, /structuredContact/);
  assert.match(data, /instagramUrl\.startsWith\("https:\/\/"\)/); assert.match(data, /\^mailto:/);
  assert.doesNotMatch(data, /safeUrl\s*=.*mailto/);
});

test("preview only accepts 64 lowercase hexadecimal characters", () => assert.match(data, /\^\[a-f0-9\]\{64\}\$/));

test("only the three approved public support pages are indexable", () => {
  assert.deepEqual([...SUPPORT_OFFER_INDEXABLE_SLUGS], [
    "nabidka-podpory",
    "nabidka-podpory/osobni-rozbor-jidelnicku",
    "nabidka-podpory/emailova-konzultace",
  ]);
  assert.match(route, /seo \? \{ index: true, follow: true \}/);
  assert.match(route, /\{ index: false, follow: false, nocache: true, noarchive: true \}/);
  assert.equal(getSupportOfferSeo("nabidka-podpory/pokracovani-podpory"), null);
  assert.equal(getSupportOfferSeo("nabidka-podpory/nahled/token"), null);
});

test("private page routes are dynamic and missing data triggers a real not-found", () => {
  assert.match(route, /dynamic = "force-dynamic"/); assert.match(route, /if \(!page\) notFound\(\)/);
  assert.match(preview, /if \(!page\) notFound\(\)/);
});

test("approved support pages are in the sitemap while preview and internal variants stay out", () => {
  assert.match(sitemap, /SUPPORT_OFFER_INDEXABLE_SLUGS/);
  assert.match(sitemap, /supportOfferPages/);
  assert.doesNotMatch(sitemap, /nahled|token|pokracovani-podpory/);
  // The navigation half of this was deliberately reversed: the support offer
  // was indexable and finished, yet nothing on the site linked to it, so it
  // now has one entry in the menu. The footer keeps the rule - a second link
  // to the same chooser would only split the click.
  assert.match(navigation, /nabidka-podpory/, "the menu must offer a way into the support pages");
  assert.doesNotMatch(footer, /nabidka-podpory/, "the footer keeps out of it");
});

test("approved support pages have unique SEO titles, descriptions and self-referencing canonicals", () => {
  const entries = SUPPORT_OFFER_INDEXABLE_SLUGS.map((slug) => ({ slug, seo: getSupportOfferSeo(slug) }));
  assert.equal(new Set(entries.map(({ seo }) => seo?.title)).size, 3);
  assert.equal(new Set(entries.map(({ seo }) => seo?.description)).size, 3);
  assert.deepEqual(entries.map(({ seo }) => seo?.title), [
    "Podpora při hubnutí | Fit bez času",
    "Osobní rozbor jídelníčku | Fit bez času",
    "4týdenní podpora při hubnutí | Fit bez času",
  ]);
  for (const { slug, seo } of entries) {
    assert.ok(seo);
    assert.ok(seo.title.endsWith("| Fit bez času"));
    assert.ok(seo.description.length > 80);
    assert.ok(slug.startsWith("nabidka-podpory"));
  }
  assert.match(route, /const canonical = `\$\{SITE_URL\}\/\$\{displayPage\.slug\}`/);
});

test("preview pages remain noindex, nofollow, nocache and noarchive", () => {
  assert.match(preview, /index: false/);
  assert.match(preview, /follow: false/);
  assert.match(preview, /nocache: true/);
  assert.match(preview, /noarchive: true/);
});

test("overview renders the three visual variants in equal-height cards with bottom CTA", () => {
  assert.match(renderer, /grid-cols-1 items-stretch/); assert.match(renderer, /md:grid-cols-2/); assert.match(renderer, /lg:grid-cols-3/); assert.match(renderer, /flex h-full min-w-0 flex-col/); assert.match(renderer, /mt-auto pt-6/);
  assert.match(renderer, /linear-gradient\(135deg,#2f6bff,#9b3ddb\)/); assert.match(renderer, /linear-gradient\(135deg,#10163a,#2a1b57\)/); assert.match(renderer, /bg-white/);
});

test("support offer applies the requested intro only to the root support overview", () => {
  assert.match(supportCopy, /SUPPORT_OFFER_SLUG = "nabidka-podpory"/);
  assert.match(supportCopy, /Potřebuješ poradit s tím, co řešíš právě teď\?/);
  assert.match(supportCopy, /Nemusíš na všechno přicházet sama/);
  assert.match(renderer, /jednorázově zjistit, co můžeš ve svém jídelníčku zlepšit/);
  assert.match(renderer, /průběžnou podporu během několika týdnů/);
  assert.match(renderer, /<strong className="font-semibold text-white">/);
  assert.match(route, /applySupportOfferCopy/);
  assert.match(preview, /applySupportOfferCopy/);
});

test("support offer uses the final selection copy with restrained service-name emphasis", () => {
  assert.match(supportCopy, /Každá služba řeší jinou situaci\. Vyber si podle toho, co potřebuješ právě teď\./);
  assert.match(supportCopy, /Pokud si nejsi jistá, kde začít, pomůže ti jednoduché rozdělení\./);
  assert.match(supportCopy, /Osobní rozbor jídelníčku je pro chvíli, kdy chceš zjistit, co konkrétně ve svém jídelníčku změnit\./);
  assert.match(supportCopy, /4týdenní podpora se hodí, když chceš mít během několika týdnů pravidelnou zpětnou vazbu/);
  assert.match(supportCopy, /Osobní vedení připravujeme pro ženy, které chtějí dlouhodobější spolupráci v malé skupině/);
  assert.match(supportCopy, /skutečně posouvaly k výsledkům, kterých chtějí dosáhnout\./);
  assert.match(renderer, /emphasizeServiceNames=\{isSupportOfferPage\(page\)\}/);
  assert.match(renderer, /SUPPORT_SERVICE_NAMES/);
  assert.match(renderer, /font-semibold text-\[var\(--color-text\)\]/);
  assert.match(renderer, /text\.split\("\\n\\n"\)/);
});

test("personal diet review copy contains all six requested benefits and preserves its existing detail target", () => {
  for (const text of [
    "Jasné zhodnocení tvého běžného jídelníčku",
    "3 věci, které už děláš dobře",
    "3 hlavní důvody, které mohou brzdit tvůj posun",
    "3 konkrétní změny, na které se zaměřit",
    "Jednoduchý plán pro další dny",
    "Přehledný osobní výstup, ke kterému se můžeš vracet",
  ]) assert.ok(supportCopy.includes(text), `missing diet review benefit: ${text}`);
  assert.match(supportCopy, /Zjistit více o osobním rozboru/);
  assert.match(supportCopy, /\.\.\.card/);
  assert.doesNotMatch(supportCopy, /targetSlug:\s*"nabidka-podpory\/osobni-rozbor/);
});

test("personal diet review detail has the approved hero, audience and price", () => {
  for (const text of [
    "OSOBNÍ ROZBOR TVÉHO JÍDELNÍČKU",
    "Zjisti, co ve tvém jídelníčku opravdu brzdí výsledky",
    "Možná se snažíš jíst lépe, hlídáš si porce a vybíráš zdravější jídla.",
    "Z pěti běžných dní zjistíme, kde může být skutečný problém, co už děláš dobře",
    "Je osobní rozbor vhodný právě pro tebe?",
    "490 Kč",
  ]) assert.ok(supportCopy.includes(text), `missing personal diet review copy: ${text}`);
  for (const text of [
    "Snažíš se jíst zdravě, ale nejsi si jistá, jestli máš jídelníček sestavený správně.",
    "Nevíš, proč máš během dne hlad, chutě nebo potřebu večer něco dojíst.",
    "Máš za sebou několik pokusů, ale nechceš znovu začínat další přísnou dietou.",
    "Potřebuješ odlišit důležité chyby od drobností, které teď nemusíš řešit.",
    "Chceš konkrétní doporučení podle svého skutečného jídelníčku, ne další obecný návod.",
  ]) assert.ok(supportCopy.includes(text), `missing audience point: ${text}`);
  assert.match(renderer, /<PersonalDietReviewHeroCopy \/>/);
  assert.match(renderer, /<h1 className=/);
  assert.equal((renderer.match(/<h1 /g) ?? []).length, 1);
});

test("personal diet review detail contains every outcome and all five process steps", () => {
  for (const title of [
    "Osobní zhodnocení pěti běžných dní",
    "3 věci, které už děláš dobře",
    "3 hlavní brzdy tvých výsledků",
    "3 konkrétní doporučení přímo pro tebe",
    "Akční plán na 7 dní",
    "Přehledný osobní rozbor v PDF",
    "Bonus: 30 dní aplikace Fit Talíř",
  ]) assert.ok(supportCopy.includes(`title: "${title}"`), `missing outcome: ${title}`);
  for (const title of [
    "Objednáš si Osobní rozbor jídelníčku",
    "Získáš přístup do Fit Talíře na 30 dní",
    "Doplníš pár informací o sobě a svém režimu",
    "Podklady nám pošleš e-mailem",
    "Připravíme tvůj osobní rozbor",
  ]) assert.ok(supportCopy.includes(`title: "${title}"`), `missing process step: ${title}`);
  assert.match(supportCopy, /Na konci nebudeš mít jen seznam toho, co děláš špatně/);
  assert.match(renderer, /<DetailList items=\{content\.process\} numbered \/>/);
});

test("personal diet review has the approved purchase, FAQ and final CTA blocks", () => {
  assert.match(supportCopy, /purchaseTitle: "Osobní rozbor jídelníčku za 490 Kč"/);
  for (const item of [
    "Vstupní dotazník a přesné instrukce",
    "Osobní zhodnocení pěti běžných dní",
    "3 věci, které už děláš dobře",
    "3 hlavní brzdy tvých výsledků",
    "3 konkrétní doporučení přímo pro tebe",
    "Akční plán na 7 dní",
    "Přehledný osobní rozbor v PDF",
    "Bonus: 30 dní aplikace Fit Talíř",
  ]) assert.ok(supportCopy.includes(`"${item}"`), `missing purchase item: ${item}`);
  assert.deepEqual(faqQuestions(dietReviewCopy), DIET_REVIEW_FAQ_QUESTIONS);
  assert.match(renderer, /<dl className=/);
  assert.match(renderer, /<dt className=/);
  assert.match(renderer, /<dd className=/);
  assert.match(supportCopy, /Nemusíš jíst dokonale\. Potřebuješ vědět, co má smysl řešit jako první\./);
  assert.match(supportCopy, /Chceš konečně vědět, co ve svém jídelníčku změnit\?/);
  assert.doesNotMatch(supportCopy, /doba dodání|dobu dodání/iu);
});

test("all personal diet review purchase CTAs reuse the existing resolved sales link", () => {
  assert.match(renderer, /personalDietReviewCtaUrl = personalDietReview\?\.cta\.active \? resolveOrderUrl\(page\.salesLinks\[personalDietReview\.cta\.salesLinkKey\]/);
  assert.match(renderer, /const ctaUrl = content\.cta\.active \? resolveOrderUrl\(page\.salesLinks\[content\.cta\.salesLinkKey\]/);
  assert.match(renderer, /<PersonalDietReviewCta href=\{personalDietReviewCtaUrl\}/);
  assert.equal((renderer.match(/<PersonalDietReviewCta href=\{ctaUrl\}/g) ?? []).length, 2);
  assert.match(renderer, /Chci svůj osobní rozbor/);
  assert.doesNotMatch(renderer, /form\.simpleshop\.cz/);
});

test("personal diet review preserves its disclaimer and responsive safeguards", () => {
  assert.match(renderer, /content\.additionalInfo \? <p className="rounded-2xl/);
  assert.match(renderer, /overflow-hidden bg-white/);
  assert.match(renderer, /min-w-0 break-words/);
  assert.match(renderer, /w-full justify-center sm:w-auto sm:min-w-80/);
  assert.match(renderer, /min-h-14/);
});

test("four-week support detail has the approved hero, audience and price", () => {
  for (const text of [
    "KDYŽ NECHCEŠ NA HUBNUTÍ BÝT SAMA",
    "4 týdny osobní podpory, které ti pomohou zvládnout hubnutí v běžném životě",
    "Možná víš, co bys chtěla změnit, ale ne vždy se ti to daří.",
    "Během 4 týdnů budeme společně řešit tvoje konkrétní situace.",
    "Je 4týdenní podpora vhodná právě pro tebe?",
    "990 Kč",
  ]) assert.ok(supportCopy.includes(text), `missing four-week support copy: ${text}`);
  for (const text of [
    "Chceš mít během hubnutí někoho, s kým můžeš pravidelně probrat svůj postup.",
    "Často si nejsi jistá, jestli děláš správné změny nebo jestli máš něco upravit.",
    "Potřebuješ řešit konkrétní situace, které přicházejí během běžného týdne.",
    "Nechceš čekat několik týdnů s otázkou, která tě právě teď brzdí.",
    "Pomohlo by ti mít každý týden jasnou prioritu, na kterou se zaměřit dál.",
    "Chceš podporu, která reaguje na to, co se u tebe skutečně děje, ne další obecný plán.",
  ]) assert.ok(supportCopy.includes(text), `missing four-week audience point: ${text}`);
    // This used to assert the hero was <FourWeekSupportHeroCopy />, a
    // component holding its own copy of these paragraphs. That assertion is
    // what made the suite green while an edit to the data reached nobody:
    // it proved the hardcoded hero existed, not that the page said anything.
    // It now asserts the opposite - the hero reads the page's own subtitle.
    assert.ok(!renderer.includes("FourWeekSupportHeroCopy /"), "the hardcoded hero must not come back");
    assert.match(renderer, /<HeroSubtitle subtitle=\{page\.subtitle\} \/>/);
  assert.match(renderer, /<FourWeekSupportCta href=\{fourWeekSupportCtaUrl\}/);
  assert.equal((renderer.match(/<h1 /g) ?? []).length, 1);
});

test("four-week support detail contains all seven outcomes, five steps and WhatsApp", () => {
  for (const title of [
    "Pravidelná týdenní zpětná vazba",
    "Jasná priorita pro další týden",
    "Odpovědi na konkrétní otázky",
    "Průběžná podpora přes WhatsApp",
    // Writing privately is its own outcome, not a footnote to the group.
    "Soukromé dotazy přímo nám",
    "Doporučení podle toho, co se skutečně děje",
    "Čtyři týdny, během kterých na to nejsi sama",
  ]) assert.ok(supportCopy.includes(`title: "${title}"`), `missing four-week outcome: ${title}`);
  for (const title of [
    "Po zaplacení dostaneš informace k zahájení",
    "Každý týden nám pošleš krátké shrnutí",
    "Dostaneš osobní zpětnou vazbu",
    // Renamed from "...WhatsApp skupinu": the step now covers both the group
    // and a private message, so naming only the group in the title was wrong.
    "Během týdne můžeš využít WhatsApp",
    "Postupně upravujeme další kroky",
  ]) assert.ok(supportCopy.includes(`title: "${title}"`), `missing four-week process step: ${title}`);
  assert.ok(!supportCopy.includes('title: "Během týdne můžeš využít WhatsApp skupinu"'), "the group-only step title is gone");
  assert.match(supportCopy, /WhatsApp skupiny/);
  assert.match(supportCopy, /Průběžné otázky ve WhatsApp skupině/);
});

test("four-week support offers a private WhatsApp message everywhere it offers the group", () => {
  // The group and a private message are two different things. A reader who
  // does not want to ask in front of others has to be told, in every place
  // where the group is mentioned as the way to ask.
  assert.match(supportCopy, /můžeš nám napsat přes WhatsApp – do skupiny nebo soukromě\./, "hero");
  assert.ok(supportCopy.includes("Chceš mít možnost napsat i soukromý dotaz, který nechceš sdílet s ostatními."), "audience");
  assert.ok(supportCopy.includes('title: "Soukromé dotazy přímo nám"'), "benefit");
  assert.match(supportCopy, /Pokud ji nechceš řešit před ostatními, napíšeš nám jednoduše soukromě\./, "process step");
  assert.ok(supportCopy.includes('"Možnost napsat nám soukromě na WhatsApp"'), "price box");
  // The separate "Musím svoje dotazy psát do WhatsApp skupiny?" question was
  // merged into "Můžu se ptát i během týdne?" - the two said the same thing.
  // The private option it guaranteed has to survive inside the merged answer.
  assert.match(supportCopy, /Pokud jde o něco osobnějšího, můžeš nám napsat soukromě\./, "faq");
  assert.match(supportCopy, /Můžeš využít WhatsApp skupinu, napsat nám soukromě/, "final cta");
});

test("four-week support never calls the group private - it is not private communication", () => {
  // "soukromá WhatsApp skupina" would promise something the group cannot be:
  // a conversation between one client and us. The two channels stay named
  // apart - "WhatsApp skupina" and "soukromá zpráva".
  assert.ok(!/soukrom[áéýou]+ (WhatsApp )?skupin/i.test(supportCopy), "the group must never be described as private");
});

test("four-week support has the purchase, everyday-life and eight-question FAQ blocks", () => {
  assert.match(supportCopy, /purchaseTitle: "Vše, co získáš během 4 týdnů podpory"/);
  for (const item of [
    "4 týdny podpory",
    "Pravidelná týdenní zpětná vazba e-mailem",
    "Konkrétní doporučení podle tvé situace",
    "Jasná priorita pro další týden",
    "Odpovědi na otázky z běžného života",
    "Průběžné otázky ve WhatsApp skupině",
    "Možnost napsat nám soukromě na WhatsApp",
  ]) assert.ok(supportCopy.includes(`"${item}"`), `missing four-week purchase item: ${item}`);
  assert.match(supportCopy, /Vědět, co dělat, je jedna věc\. Zvládnout to v běžném životě je druhá\./);
  assert.match(supportCopy, /Hubnutí většinou nekomplikuje jeden špatný den\./);
  assert.deepEqual(faqQuestions(fourWeekCopy), FOUR_WEEK_FAQ_QUESTIONS);
  assert.match(renderer, /function FourWeekSupportFaq/);
  assert.match(renderer, /<dl className=/);
});

test("four-week support includes continuation, final CTA and health disclaimer copy", () => {
  assert.match(supportCopy, /můžeš si podporu prodloužit o další 4 týdny/);
  assert.match(supportCopy, /Nemusíš mít každý týden perfektní\. Důležité je vědět, jak pokračovat dál\./);
  assert.match(supportCopy, /Chceš mít během dalších 4 týdnů pravidelnou podporu\?/);
  assert.match(supportCopy, /nenahrazuje lékařskou péči ani péči nutričního terapeuta/);
  // Replaces an older rule that forbade stating any response time at all.
  // Obchodní podmínky 12.5 expects the offer to carry an *orientační* reakční
  // doba, so the FAQ states one - but as an expectation, not an SLA. The two
  // assertions below are a pair: the first pins the wording, the second keeps
  // it from hardening into a guarantee the terms do not back.
  assert.match(fourWeekCopy, /Obvykle odpovídáme do 24 hodin\./);
  assert.doesNotMatch(fourWeekCopy, /nejpozději|garantu|zaruču|zaručen|vždy (do|odpov)/iu);
});

test("all four-week purchase CTAs reuse the existing resolved sales link and slug", () => {
  assert.match(supportCopy, /FOUR_WEEK_SUPPORT_SLUG = "nabidka-podpory\/emailova-konzultace"/);
  assert.match(renderer, /fourWeekSupportCtaUrl = fourWeekSupport\?\.cta\.active \? resolveOrderUrl\(page\.salesLinks\[fourWeekSupport\.cta\.salesLinkKey\]/);
  assert.match(renderer, /<FourWeekSupportCta href=\{fourWeekSupportCtaUrl\}/);
  assert.equal((renderer.match(/<FourWeekSupportCta href=\{ctaUrl\}/g) ?? []).length, 2);
  assert.match(renderer, /Chci 4týdenní podporu/);
  assert.doesNotMatch(renderer, /form\.simpleshop\.cz/);
  assert.match(renderer, /overflow-hidden bg-white/);
  assert.match(renderer, /w-full justify-center sm:w-auto sm:min-w-80/);
});

test("four-week support copy contains all six requested benefits including WhatsApp", () => {
  for (const text of [
    "Pravidelnou týdenní zpětnou vazbu",
    "Odpovědi na otázky, které se objeví v praxi",
    "Pomoc s konkrétními situacemi z tvého týdne",
    "Doporučení upravená podle toho, co právě řešíš",
    "Jasnou prioritu, na kterou se zaměřit dál",
    // The overview card now names both channels, like the detail page does.
    "Možnost průběžně se ptát ve WhatsApp skupině i soukromě",
  ]) assert.ok(supportCopy.includes(text), `missing four-week support benefit: ${text}`);
  assert.ok(
    !supportCopy.includes("Možnost průběžně se ptát i ve WhatsApp skupině"),
    "the group-only bullet must not come back"
  );
  assert.match(supportCopy, /title: "4týdenní podpora"/);
  assert.match(supportCopy, /Zjistit více o 4týdenní podpoře/);
});

test("personal guidance stays the dark third-card variant and now carries its launch date", () => {
  assert.match(supportCopy, /case "dark"/);
  // September 2026 arrived and passed while the card still promised it.
  // The date is now a real one, and the card collects interest rather than
  // only announcing a month.
  assert.match(supportCopy, /ZAČÍNÁME 1\. LEDNA 2027/);
  assert.match(supportCopy, /Osobní vedení spouštíme 1\. ledna 2027\./);
  assert.ok(!supportCopy.includes("září 2026"), "the stale date must not come back");
  // The description no longer says "individuální" or "1:1": the programme is
  // a small group, and the old wording promised one-to-one coaching.
  assert.match(supportCopy, /3měsíční program v malé skupině žen, kde se budeme pravidelně věnovat i tvé konkrétní situaci\./);
  for (const text of [
    "Pravidelnou osobní podporu",
    "Řešit svou konkrétní situaci více do hloubky",
    "Mít prostor průběžně konzultovat další kroky",
    "Dlouhodobější spolupráci během 3 měsíců",
    "Podporu přizpůsobenou tomu, co právě řeší",
  ]) assert.ok(supportCopy.includes(text), `missing personal guidance benefit: ${text}`);
  assert.match(supportCopy, /content\.cards\.map/);
  assert.doesNotMatch(renderer, /lg:grid-cols-2/);
});

test("personal guidance collects interest through the waitlist, not a mailto", () => {
  // The card used to ask people to write to info@fitbezcasu.cz or Instagram
  // if they were interested. That was the manual version of the same list,
  // and keeping it alongside the form would give two ways onto one list -
  // only one of which can be found later by a tag.
  assert.ok(!supportCopy.includes('href: "mailto:info@fitbezcasu.cz"'), "the manual prompt is gone");
  assert.match(supportCopy, /contactActions: \[\],/);
  assert.match(supportCopy, /Chceš vědět, až otevřeme první místa\?/);
  assert.match(supportCopy, /ctaLabel: "CHCI VĚDĚT, AŽ OTEVŘETE MÍSTA"/);

  // The channels themselves are unchanged where they still belong.
  assert.match(footer, /href: "https:\/\/www\.instagram\.com\/fitbezcasu\/"/);

  // The renderer's contact-action machinery stays correct for the cards
  // that may use it again.
  assert.match(renderer, /target=\{action\.external \? "_blank" : undefined\}/);
  assert.match(renderer, /rel=\{action\.external \? "noopener noreferrer" : undefined\}/);
  assert.match(renderer, /aria-label=\{action\.ariaLabel\}/);
  assert.match(renderer, /flex min-w-0 flex-wrap gap-3/);
  assert.match(renderer, /withArrow=\{false\}/);
});

test("new support offer copy contains no long dash", () => assert.equal(supportCopy.includes("\u2014"), false));

test("overview CTAs use contrast-specific private-page tones at one shared size", () => {
  assert.match(renderer, /light: .*ctaTone: "brand"/);
  assert.match(renderer, /gradient: .*ctaTone: "on-gradient"/);
  assert.match(renderer, /dark: .*ctaTone: "on-dark"/);
  assert.match(renderer, /<PrivatePageCta href=\{`\/\$\{card\.targetSlug\}`\} tone=\{style\.ctaTone\} className="w-full justify-center">/);
  assert.match(renderer, /min-h-14/);
  assert.match(renderer, /sm:min-h-16/);
});

test("private-page primary CTAs have premium interactive and reduced-motion states", () => {
  for (const token of [
    "shadow-[0_18px_42px",
    "0_0_28px",
    "motion-safe:hover:-translate-y-0.5",
    "motion-safe:active:translate-y-px",
    "focus-visible:outline-4",
    "focus-visible:outline-offset-4",
    "motion-reduce:transform-none",
    "motion-reduce:transition-none",
    "motion-safe:hover:[&>svg]:translate-x-1",
  ]) assert.ok(renderer.includes(token), `missing CTA state ${token}`);
  assert.match(icons, /ArrowRightIcon[\s\S]*aria-hidden="true"/);
});

test("overview benefits use semantic lists and visible circular markers", () => {
  assert.match(renderer, /<ul className="mt-3 space-y-3">/); assert.match(renderer, /rounded-full/); assert.match(renderer, /aria-hidden="true"/);
});

test("cards preserve source order, hide inactive cards and tolerate missing prices", () => {
  assert.match(renderer, /filter\(\(card\) => card\.active\)\.sort/); assert.match(renderer, /card\.price \?/);
});

test("service detail supports all fixed sections and only resolves active CTA URLs", () => {
  for (const label of ["Pro koho služba je", "Co získáš", "Jak služba probíhá", "Co služba obsahuje"]) assert.match(renderer, new RegExp(label));
  assert.match(renderer, /content\.cta\.active \? resolveOrderUrl\(page\.salesLinks/);
});

test("expanded service copy uses CMS headings and renders titled result and process items", () => {
  for (const field of ["audienceTitle", "benefitsTitle", "processTitle", "inclusionsTitle", "objectionTitle", "closingTitle"]) assert.match(renderer, new RegExp(`content\\.${field}`));
  assert.match(renderer, /<DetailList items=\{content\.benefits\}/);
  assert.match(renderer, /<DetailList items=\{content\.process\} numbered/);
  assert.doesNotMatch(renderer, /dangerouslySetInnerHTML/);
});

test("renewal renderer contains price, continuity and safe CTA behavior", () => {
  assert.match(renderer, /Cena pokračování/); assert.match(renderer, /Jak období naváže/); assert.match(renderer, /ctaUrl \?/);
  assert.match(renderer, /content\.benefitsTitle/); assert.match(renderer, /content\.continuityTitle/); assert.match(renderer, /content\.priceTitle/); assert.match(renderer, /content\.ctaSupportText/);
});

test("support route layout removes the site header and preserves the shared footer", () => {
  assert.doesNotMatch(layout, /Header/); assert.match(layout, /import \{ Footer \}/); assert.match(layout, /<Footer/);
});

test("the nested support layout covers both public and preview routes", () => {
  assert.match(route, /PrivatePageRenderer/); assert.match(preview, /PrivatePageRenderer/); assert.match(layout, /children/);
});

test("support hero remains the first route content with its existing safe top padding", () => {
  assert.match(layout, /<main className="flex-1">\{children\}<\/main>/); assert.match(renderer, /py-20/); assert.match(renderer, /sm:py-24/); assert.match(renderer, /lg:py-28/);
});

test("regular homepage and blog routes still render the unchanged global header", () => {
  assert.match(header, /export function Header/); assert.match(homepage, /<Header/); assert.match(blogIndex, /<Header/);
});

test("detail renderers contain no sidebar or return navigation", () => {
  assert.doesNotMatch(renderer, /<aside/); assert.doesNotMatch(renderer, /BackLink/); assert.doesNotMatch(renderer, /next\/link/);
  assert.doesNotMatch(renderer, /Vyber si další krok/); assert.doesNotMatch(renderer, /Zpět na přehled podpory/);
});

test("detail content is centered in a readable single-column container", () => {
  assert.match(renderer, /mx-auto max-w-4xl space-y-8/); assert.doesNotMatch(renderer, /lg:grid-cols-\[minmax\(0,1\./);
});

test("active service CTA and renewal CTA stay available in the main content flow", () => {
  assert.match(renderer, /content\.sections\.cta && ctaUrl \?/); assert.match(renderer, /Cena pokračování/); assert.match(renderer, /ctaUrl \?/);
  assert.match(renderer, /<PrivatePageCta href=\{ctaUrl\}[\s\S]*sm:min-w-80/);
  assert.match(renderer, /w-full justify-center sm:w-auto/);
  assert.match(renderer, /whitespace-normal break-words/);
});

test("renewal final note is omitted completely when the CMS value is empty", () => {
  assert.match(renderer, /content\.contactNote \? <p className="rounded-2xl/);
  assert.match(renderer, /\{content\.contactNote\}<\/p> : null/);
});

test("removed sidebar-only contact copy is not rendered as a replacement panel", () => {
  assert.doesNotMatch(renderer, /content\.contactText/); assert.doesNotMatch(renderer, /lg:sticky/);
});

test("individual contact renders as accessible text links without hard-coded destinations", () => {
  assert.match(renderer, /<ContactBlock contact=\{content\.contact\}/); assert.match(renderer, /href=\{contact\.instagramUrl\}/); assert.match(renderer, /href=\{contact\.emailUrl\}/);
  assert.match(renderer, /target="_blank" rel="noopener noreferrer"/); assert.match(renderer, /focus-visible:outline/);
  assert.doesNotMatch(renderer.match(/function ContactBlock[\s\S]*?function Renewal/)?.[0] ?? "", /PrivatePageCta|<Button/);
  assert.doesNotMatch(renderer, /form\.simpleshop\.cz/); assert.doesNotMatch(renderer, /instagram\.com\/fitbezcasu/); assert.doesNotMatch(renderer, /mailto:info@fitbezcasu\.cz/);
  assert.doesNotMatch(renderer, /dangerouslySetInnerHTML/);
});

test("responsive classes keep cards stacked on mobile and avoid narrow fixed widths", () => {
  assert.match(renderer, /grid-cols-1/); assert.match(renderer, /md:grid-cols-2/); assert.match(renderer, /lg:grid-cols-3/); assert.doesNotMatch(renderer, /w-\[(?:[4-9]\d{2}|\d{4,})px\]/);
});

// --- the real diet review process ------------------------------------------
//
// The page used to describe a process nobody runs any more: fill in a
// questionnaire, write five days down somewhere unspecified, send us "the
// record". The service now hands her 30 days of the basic Fit Talíř to log
// in, and she mails us screenshots of it herself.
//
// Two things in that sentence are load-bearing and easy to lose in a later
// copy pass: it is the BASIC tier, not Fit Talíř Plus, and we never see her
// log - she chooses what to send us. Both are asserted below.

/** Only the diet review's own copy, so an assertion here cannot be satisfied by another service's text. */
const dietReviewCopy = supportCopy.slice(
  supportCopy.indexOf("function applyPersonalDietReviewCopy"),
  supportCopy.indexOf("function applyFourWeekSupportCopy")
);

/** Only the four-week support's own copy, for the same reason. */
const fourWeekCopy = supportCopy.slice(supportCopy.indexOf("function applyFourWeekSupportCopy"));

/**
 * The questions of one service's faq array, in source order. Comparing the
 * whole list at once pins the count, the exact wording, the order and the
 * absence of duplicates - a plain includes() check proved none of those.
 */
function faqQuestions(serviceCopy: string): string[] {
  const block = serviceCopy.slice(serviceCopy.indexOf("faq: ["), serviceCopy.indexOf("finalTitle:"));
  return [...block.matchAll(/question: "(.*?)",/g)].map((match) => match[1]);
}

const DIET_REVIEW_FAQ_QUESTIONS = [
  "Co přesně v osobním rozboru dostanu?",
  "Dostanu jídelníček na míru?",
  "Kam si budu zapisovat jídlo?",
  "Jak vám jídelníček pošlu?",
  "Musím se před rozborem snažit jíst dokonale?",
  "Jak dlouho budu na rozbor čekat?",
  "Dostanu jen seznam toho, co dělám špatně?",
  "Můžu se po rozboru ještě na něco doptat?",
  "Je rozbor vhodný, i když už si hlídám kalorie?",
  "Je rozbor vhodný při zdravotních problémech?",
];

const FOUR_WEEK_FAQ_QUESTIONS = [
  "Co přesně během 4 týdnů dostanu?",
  "Jak probíhá týdenní zpětná vazba?",
  "Můžu se ptát i během týdne?",
  // Doplněno 23. 12. 2026, hned k otázce na ptaní během týdne: obě jsou
  // o témže kanálu.
  "Je WhatsApp skupina povinná?",
  "Je součástí spolupráce nový jídelníček?",
  "Musím každý týden všechno dodržet dokonale?",
  "Je podpora vhodná, i když už mám svůj jídelníček?",
  "Kdy 4 týdny začínají běžet?",
  "Co když během spolupráce onemocním nebo budu potřebovat pauzu?",
  "Co když budu chtít pokračovat i po 4 týdnech?",
  "Je podpora vhodná při zdravotních problémech?",
];

test("diet review: the price and the checkout are exactly what they were", () => {
  assert.match(supportCopy, /const PERSONAL_DIET_REVIEW_PRICE = "490 Kč";/);
  assert.equal((dietReviewCopy.match(/490 Kč/g) ?? []).length, 3, "the three places that quote the price");

  // The checkout URL lives in the database and reaches the page through
  // salesLinks. A literal SimpleShop URL anywhere here would mean someone
  // bypassed that, and the real link would stop being editable.
  assert.doesNotMatch(supportCopy, /simpleshop/iu);
  assert.doesNotMatch(renderer, /form\.simpleshop\.cz/);
  assert.match(supportCopy, /const PERSONAL_DIET_REVIEW_CTA_LABEL = "Chci svůj osobní rozbor";/);
});

test("diet review: she is told she gets 30 days of Fit Talíř, and which tier", () => {
  assert.match(dietReviewCopy, /30 dní/);
  assert.match(dietReviewCopy, /Fit Talíř/);
  assert.match(dietReviewCopy, /Bonus: 30 dní aplikace Fit Talíř/, "the purchase box must list it");
  assert.match(dietReviewCopy, /základního Fit Talíře/, "basic tier, spelled out");

  // Plus is a different product at a different price. Promising it here
  // would be a promise the purchase does not keep.
  assert.doesNotMatch(dietReviewCopy, /Fit Talíř Plus/);
  assert.doesNotMatch(dietReviewCopy, /Talíř Plus/);
});

test("diet review: five ordinary days, at least one of them a weekend day", () => {
  assert.match(dietReviewCopy, /5 běžných dní|pěti běžných dní/);
  assert.match(dietReviewCopy, /víkendov/, "at least one weekend day must still be asked for");
  assert.match(dietReviewCopy, /alespoň jeden víkendový den/);
});

test("diet review: she sends the materials herself, by e-mail", () => {
  assert.match(dietReviewCopy, /screenshoty/);
  assert.match(dietReviewCopy, /pošleš/);
  assert.match(dietReviewCopy, /e-mail/);
  assert.match(dietReviewCopy, /Podklady nám pošleš e-mailem/, "the process step must say so");
});

test("diet review: the page never claims we can see her Fit Talíř data", () => {
  // We cannot, and saying otherwise would be both untrue and a privacy
  // claim we have no basis for. She screenshots what she chooses to send.
  for (const claim of [
    /uvidíme tvoje zápisy/iu,
    /uvidíme tvé zápisy/iu,
    /data se nám (automaticky )?ode[sš]/iu,
    /máme přístup k tvému jídelníčku/iu,
    /zápisy se nám (automaticky )?zobraz/iu,
    /automaticky (uvidíme|uvidime|získáme)/iu
  ]) assert.doesNotMatch(dietReviewCopy, claim, `the page must not claim: ${claim}`);
});

test("diet review: the turnaround is counted from complete materials, not from the order", () => {
  assert.match(dietReviewCopy, /do 5 pracovních dnů od chvíle, kdy od tebe máme všechny potřebné podklady/);
  assert.match(dietReviewCopy, /do 30 dnů od nákupu/, "and she is told how long she has to send them");
});

test("diet review: no customer-facing instruction points at another food-logging app", () => {
  // Kalorické tabulky was the old instruction and lives on only in the
  // internal e-mail templates, which are a separate system. It must never
  // reappear as an instruction on the sales page.
  for (const source of [dietReviewCopy, root("lib/support-offer-seo.ts")]) {
    assert.doesNotMatch(source, /kalorick[éý]ch? tabulk/iu);
  }
  assert.doesNotMatch(renderer, /kalorick[éý]ch? tabulk/iu);
});

test("diet review: the hero and the untouched sections are unchanged", () => {
  // The brief for this pass covered the process, the purchase box and the
  // FAQ. If a later edit reaches into the hero or the audience block, this
  // is where it shows up.
  for (const text of [
    "OSOBNÍ ROZBOR TVÉHO JÍDELNÍČKU",
    "Zjisti, co ve tvém jídelníčku opravdu brzdí výsledky",
    "Osobní rozbor jídelníčku za 490 Kč. Po zaplacení objednávky ti pošleme vstupní dotazník a přesný postup.",
    "Je osobní rozbor vhodný právě pro tebe?",
    "Nemusíš jíst dokonale. Potřebuješ vědět, co má smysl řešit jako první.",
    "Chceš konečně vědět, co ve svém jídelníčku změnit?"
  ]) assert.ok(dietReviewCopy.includes(text), `unexpectedly changed: ${text}`);

  assert.match(renderer, /<PersonalDietReviewHeroCopy \/>/);
  assert.match(renderer, /Možná se snažíš jíst lépe, hlídáš si porce a vybíráš zdravější jídla\./);
});

test("diet review: every CTA still resolves through the page's own sales link", () => {
  assert.match(renderer, /personalDietReviewCtaUrl = personalDietReview\?\.cta\.active \? resolveOrderUrl\(page\.salesLinks\[personalDietReview\.cta\.salesLinkKey\]/);
  assert.match(renderer, /const ctaUrl = content\.cta\.active \? resolveOrderUrl\(page\.salesLinks\[content\.cta\.salesLinkKey\]/);
  assert.equal((renderer.match(/<PersonalDietReviewCta href=\{ctaUrl\}/g) ?? []).length, 2);
});

test("diet review: the other services were not touched by this pass", () => {
  // The 30-day Fit Talíř access belongs to this product alone.
  const fourWeek = supportCopy.slice(supportCopy.indexOf("function applyFourWeekSupportCopy"));
  assert.doesNotMatch(fourWeek, /30 dní přístupu do základního Fit Talíře/);
  assert.match(supportCopy, /const FOUR_WEEK_SUPPORT_PRICE = "990 Kč";/);
  assert.match(
    supportCopy,
    /const FOUR_WEEK_SUPPORT_SUPPORT_TEXT =\s*\n\s*"Po zaplacení ti e-mailem pošleme všechny informace k zahájení spolupráce\.";/
  );
});

// ---------------------------------------------------------------------
// FAQ rewrite (2026-10-04), driven by the FAQ audit across all Fit bez
// času surfaces. Both services went from 8 questions to 10: each now
// opens with what she actually gets, states outright what the service is
// NOT, and the two near-duplicate WhatsApp questions were merged into
// one. Nothing outside the two faq arrays was touched - the tests above
// still pin the prices, CTAs, slugs, hero and section copy.
// ---------------------------------------------------------------------

test("FAQ rewrite: both services lead with what she gets and then with what she does not", () => {
  // The audit's finding was that the old FAQ read as a preparation manual:
  // it opened with what she had to do and never said what arrived.
  assert.equal(DIET_REVIEW_FAQ_QUESTIONS[0], "Co přesně v osobním rozboru dostanu?");
  assert.equal(DIET_REVIEW_FAQ_QUESTIONS[1], "Dostanu jídelníček na míru?");
  assert.equal(FOUR_WEEK_FAQ_QUESTIONS[0], "Co přesně během 4 týdnů dostanu?");
  // Posunuto na index 4: 23. 12. 2026 přibyla otázka na dobrovolnost
  // WhatsApp skupiny hned za otázku na ptaní během týdne.
  assert.equal(FOUR_WEEK_FAQ_QUESTIONS[4], "Je součástí spolupráce nový jídelníček?");
});

test("FAQ rewrite: the diet review states the output format and the delivery channel", () => {
  // "V jaké formě to dostanu?" was unanswered anywhere on the page - the
  // benefits block only said "přehledně sepsané".
  assert.match(dietReviewCopy, /Výstup dostaneš přehledně v PDF e-mailem\./);
});

test("FAQ rewrite: the diet review denies a bespoke meal plan outright", () => {
  // The page sells a review of what she already eats. The denial has to be
  // explicit - leaving it implied is what the audit flagged as the single
  // largest risk of a disappointed 490 Kč purchase.
  assert.match(dietReviewCopy, /Osobní rozbor není nový jídelníček na míru\./);
  assert.match(dietReviewCopy, /question: "Dostanu jídelníček na míru\?"/);
});

test("FAQ rewrite: the diet review still asks for five ordinary days including a weekend", () => {
  const faq = dietReviewCopy.slice(dietReviewCopy.indexOf("faq: ["), dietReviewCopy.indexOf("finalTitle:"));
  assert.match(faq, /5 běžných dní/);
  assert.match(faq, /alespoň jeden víkendový den/, "the merged question has to keep the weekend ask");
  // "Mám zaznamenat i víkend?" was its own question; its content moved here.
  assert.doesNotMatch(faq, /question: "Mám zaznamenat i víkend\?"/);
});

test("FAQ rewrite: the diet review offers a follow-up question after delivery", () => {
  assert.match(dietReviewCopy, /question: "Můžu se po rozboru ještě na něco doptat\?"/);
  assert.match(dietReviewCopy, /můžeš nám napsat e-mail a doptat se/);
});

test("FAQ rewrite: four-week support names both channels and which is which", () => {
  // The service is sold under the slug "emailova-konzultace" while the page
  // described only WhatsApp. The split is now stated in the FAQ: the weekly
  // feedback is e-mail, the running questions are WhatsApp.
  assert.match(fourWeekCopy, /Každý týden od nás dostaneš osobní zhodnocení e-mailem/);
  assert.match(fourWeekCopy, /během týdne se nás můžeš průběžně ptát přes WhatsApp/);
  assert.match(fourWeekCopy, /My ti e-mailem pošleme zpětnou vazbu/);
});

test("four-week support names the e-mail channel outside the FAQ too, in all three places", () => {
  // The FAQ alone was not enough: a reader who skips it saw nine mentions of
  // WhatsApp and not one of e-mail, while the slug promised an e-mail service.
  // These are the benefit, the process step and the price box - the three
  // places that describe the weekly feedback.
  const outsideFaq =
    fourWeekCopy.slice(0, fourWeekCopy.indexOf("faq: [")) +
    fourWeekCopy.slice(fourWeekCopy.indexOf("finalTitle:"));

  assert.match(outsideFaq, /Každý týden dostaneš e-mailem konkrétní zpětnou vazbu podle své aktuální situace\./, "benefit");
  assert.match(outsideFaq, /E-mailem ti odpovíme na to, co právě řešíš, a doporučíme konkrétní další kroky podle tvé situace\./, "process step");
  assert.ok(outsideFaq.includes('"Pravidelná týdenní zpětná vazba e-mailem"'), "price box");
});

test("naming the e-mail channel did not push WhatsApp off the page", () => {
  // Adding one channel must not quietly demote the other. WhatsApp and the
  // private message are both part of what she pays for.
  const outsideFaq =
    fourWeekCopy.slice(0, fourWeekCopy.indexOf("faq: [")) +
    fourWeekCopy.slice(fourWeekCopy.indexOf("finalTitle:"));

  assert.ok(outsideFaq.includes('title: "Průběžná podpora přes WhatsApp"'), "benefit");
  assert.ok(outsideFaq.includes('title: "Soukromé dotazy přímo nám"'), "benefit");
  assert.ok(outsideFaq.includes('title: "Během týdne můžeš využít WhatsApp"'), "process step");
  assert.ok(outsideFaq.includes('"Průběžné otázky ve WhatsApp skupině"'), "price box");
  assert.ok(outsideFaq.includes('"Možnost napsat nám soukromě na WhatsApp"'), "price box");
  assert.match(outsideFaq, /můžeš nám napsat přes WhatsApp – do skupiny nebo soukromě\./, "hero");

  // Both halves of the principle, outside the FAQ: weekly feedback by e-mail,
  // running support over WhatsApp.
  assert.match(outsideFaq, /e-mailem/i);
  assert.ok((outsideFaq.match(/WhatsApp/g) ?? []).length >= 6);
});

test("FAQ rewrite: four-week support denies a new meal plan and says when the 4 weeks start", () => {
  assert.match(fourWeekCopy, /nevytváříme nový jídelníček na míru/);
  assert.match(fourWeekCopy, /Spolupráce začíná dnem uhrazení objednávky a trvá 4 týdny\./);
  assert.match(fourWeekCopy, /question: "Co když během spolupráce onemocním nebo budu potřebovat pauzu\?"/);
});

test("FAQ rewrite: the merged questions are gone from both services", () => {
  for (const removed of [
    'question: "Mám zaznamenat i víkend?"',
    'question: "Musím svoje dotazy psát do WhatsApp skupiny?"',
    'question: "Jak vám potom jídelníček pošlu?"',
    'question: "Dostanu jen seznam chyb?"',
    'question: "Jak dlouho podpora trvá?"',
    'question: "Je 4týdenní podpora vhodná i tehdy, když už mám jídelníček?"'
  ]) assert.ok(!supportCopy.includes(removed), `removed question is still present: ${removed}`);
});

test("FAQ rewrite: neither service answers a refund or withdrawal question yet", () => {
  // Deliberately out of scope until obchodní podmínky, the checkout consents
  // and the moment performance begins have been reviewed together. Note that
  // "Spolupráce začíná dnem uhrazení objednávky" is exactly the trigger the
  // terms treat as
  // performance started before the withdrawal period ends.
  const faqs = [
    dietReviewCopy.slice(dietReviewCopy.indexOf("faq: ["), dietReviewCopy.indexOf("finalTitle:")),
    fourWeekCopy.slice(fourWeekCopy.indexOf("faq: ["), fourWeekCopy.indexOf("finalTitle:"))
  ];
  for (const faq of faqs) {
    assert.doesNotMatch(faq, /vrácení peněz|vrátíme|storno|odstoupit|garanc|záruk/iu);
  }
});

test("FAQ rewrite: both health disclaimers point at a real professional, consistently", () => {
  assert.match(dietReviewCopy, /Rozbor nenahrazuje lékařskou péči ani péči nutričního terapeuta\./);
  assert.match(fourWeekCopy, /Podpora nenahrazuje lékařskou péči ani péči nutričního terapeuta\./);
  for (const copy of [dietReviewCopy, fourWeekCopy]) {
    assert.match(copy, /s příslušným zdravotnickým odborníkem/);
  }
});

test("FAQ rewrite: no answer promises a weight-loss result", () => {
  for (const copy of [dietReviewCopy, fourWeekCopy]) {
    const faq = copy.slice(copy.indexOf("faq: ["), copy.indexOf("finalTitle:"));
    assert.doesNotMatch(faq, /zhubneš|zaručen|garantujeme|určitě zhubn|slibujeme/iu);
  }
});

// ---------------------------------------------------------------------
// Obsahová úprava prodejní stránky osobního rozboru (22. 12. 2026).
//
// Pět schválených změn: nový malý nadpis, přeskládané benefity s Fit
// Talířem až na konci, nová sekce "Kdo se podívá na tvůj jídelníček?",
// sjednocené "Po zaplacení objednávky" a poznámka o jednorázové platbě.
// Grafika, cena, texty CTA ani jejich cíle se neměnily.
// ---------------------------------------------------------------------

test("obsahová úprava: malý nadpis mluví o produktu, ne o chybách", () => {
  assert.match(dietReviewCopy, /eyebrow: "OSOBNÍ ROZBOR TVÉHO JÍDELNÍČKU",/);
  assert.doesNotMatch(dietReviewCopy, /PŘESTAŇ HÁDAT/);

  // Hlavní nadpis a oba odstavce hero sekce zůstaly, jak byly.
  assert.ok(dietReviewCopy.includes("Zjisti, co ve tvém jídelníčku opravdu brzdí výsledky"));
  assert.match(renderer, /Možná se snažíš jíst lépe, hlídáš si porce a vybíráš zdravější jídla\./);
  assert.match(renderer, /Z pěti běžných dní zjistíme, /);
});

test("obsahová úprava: Fit Talíř je poslední benefit, ne první", () => {
  const benefity = dietReviewCopy.slice(dietReviewCopy.indexOf("benefits: ["), dietReviewCopy.indexOf("processTitle:"));
  const poradi = [...benefity.matchAll(/title: "(.*?)",/g)].map((m) => m[1]);
  assert.deepEqual(poradi, [
    "Osobní zhodnocení pěti běžných dní",
    "3 věci, které už děláš dobře",
    "3 hlavní brzdy tvých výsledků",
    "3 konkrétní doporučení přímo pro tebe",
    "Akční plán na 7 dní",
    "Přehledný osobní rozbor v PDF",
    "Bonus: 30 dní aplikace Fit Talíř",
  ]);
});

test("obsahová úprava: cenová nabídka má stejné pořadí i názvosloví jako benefity", () => {
  const polozky = dietReviewCopy.slice(dietReviewCopy.indexOf("purchaseItems: ["), dietReviewCopy.indexOf("pricePaymentNote:"));
  const seznam = [...polozky.matchAll(/^\s{8}"(.*?)",$/gm)].map((m) => m[1]);
  assert.deepEqual(seznam, [
    "Vstupní dotazník a přesné instrukce",
    "Osobní zhodnocení pěti běžných dní",
    "3 věci, které už děláš dobře",
    "3 hlavní brzdy tvých výsledků",
    "3 konkrétní doporučení přímo pro tebe",
    "Akční plán na 7 dní",
    "Přehledný osobní rozbor v PDF",
    "Bonus: 30 dní aplikace Fit Talíř",
  ]);
});

test("obsahová úprava: sekce o autorech stojí mezi průběhem a cenou a používá skutečnou fotku", () => {
  for (const veta of [
    "Kdo se podívá na tvůj jídelníček?",
    "Jsme Klára a David, zakladatelé Fit bez času.",
    "Věříme, že zdravé stravování má být součástí běžného života, ne další povinností, která ti bere čas a energii.",
    "Každý osobní rozbor připravujeme společně. Zajímá nás nejen to, co jíš, ale také tvůj každodenní režim, možnosti, návyky a cíle.",
    "Chceme ti ukázat konkrétní změny, které dávají smysl právě pro tebe a které dokážeš dlouhodobě udržet.",
    "Těšíme se, až ti pomůžeme najít cestu k lepšímu stravování.",
    "Klára a David 💙",
  ]) assert.ok(dietReviewCopy.includes(veta), `chybí text sekce o autorech: ${veta}`);

  // Pořadí v renderu: průběh -> autoři -> cenová nabídka.
  const prubeh = renderer.indexOf("<ContentSection title={content.processTitle}><DetailList items={content.process} numbered /></ContentSection><PersonalDietReviewAuthors");
  assert.ok(prubeh > 0, "sekce autorů musí navazovat přímo na průběh služby");
  assert.match(renderer, /<PersonalDietReviewAuthors content=\{content\} \/><PersonalDietReviewPurchase/);

  // Fotka je existující společná fotografie z projektu, ne nový soubor.
  assert.match(renderer, /src="\/images\/about\/klara-david\.png"/);
  assert.ok(existsSync(fileURLToPath(new URL("../public/images/about/klara-david.png", import.meta.url))));

  // Světlé pozadí, fotka vedle textu na desktopu, pod sebou na mobilu.
  assert.match(renderer, /bg-\[linear-gradient\(135deg,#f8f6ff,#edf4ff\)\] p-6 shadow-\[0_18px_45px_-35px_rgba\(20,10,60,0\.45\)\] sm:p-8"><div className="flex flex-col items-center gap-8 text-center sm:flex-row/);
});

test("obsahová úprava: materiály se slibují až po zaplacení, ne po objednání", () => {
  // Dotazník, instrukce i přístup do Fit Talíře odcházejí po potvrzení
  // platby. Celá prodejní stránka to musí říkat jedním způsobem.
  assert.doesNotMatch(dietReviewCopy, /[Pp]o nákupu|[Pp]o objednávce|Hned po nákupu/);
  assert.match(
    supportCopy,
    /const PERSONAL_DIET_REVIEW_SUPPORT_TEXT =\s*\n\s*"Po zaplacení objednávky ti přijde e-mail se vstupním dotazníkem, instrukcemi a přístupem do Fit Talíře na 30 dní\.";/
  );
  assert.ok(dietReviewCopy.includes("Po zaplacení objednávky ti přijde e-mail se vstupním dotazníkem a všemi instrukcemi."));
  assert.ok(dietReviewCopy.includes("Po zaplacení objednávky dostaneš na 30 dní přístup do základního Fit Talíře."));
  assert.ok(dietReviewCopy.includes("Po zaplacení objednávky dostaneš přesné instrukce."));

  // Samotné VYTVOŘENÍ objednávky na zaplacení nečeká - ta věta zůstala.
  assert.ok(dietReviewCopy.includes('title: "Objednáš si Osobní rozbor jídelníčku"'));

  // Lhůta na dodání podkladů se počítá od nákupu a zůstává v otázkách.
  assert.match(dietReviewCopy, /Podklady je potřeba dodat do 30 dnů od nákupu\./);
});

test("obsahová úprava: poslední krok průběhu slibuje PDF do 5 pracovních dnů od podkladů", () => {
  assert.ok(dietReviewCopy.includes("Hotový osobní rozbor ti pošleme e-mailem v PDF do 5 pracovních dnů od obdržení všech potřebných podkladů."));
  // Lhůta nikde neběží od objednávky ani od zaplacení.
  assert.doesNotMatch(dietReviewCopy, /5 pracovních dnů od (?:nákupu|objednávky|zaplacení)/);
});

test("obsahová úprava: cenovou nabídku i druhý krok vede rozbor, aplikace je bonus", () => {
  assert.ok(dietReviewCopy.includes(
    "Získáš kompletní osobní rozbor svého jídelníčku, konkrétní doporučení a akční plán na 7 dní. Navíc dostaneš přístup do aplikace Fit Talíř na 30 dní v ceně."
  ));
  assert.ok(dietReviewCopy.includes('title: "Získáš přístup do Fit Talíře na 30 dní"'));
  // Hlavní produkt je rozbor. Žádná z těchto dvou vět už nesmí začínat
  // aplikací - právě tím se celá stránka četla jako prodej Fit Talíře.
  assert.doesNotMatch(dietReviewCopy, /"Za jednu cenu získáš 30 dní Fit Talíře/);
  assert.doesNotMatch(dietReviewCopy, /title: "Dostaneš 30 dní Fit Talíře"/);
});

test("obsahová úprava: pod cenou je poznámka o jednorázové platbě", () => {
  assert.match(dietReviewCopy, /pricePaymentNote: "Jednorázová platba\. Bez předplatného\.",/);
  // Vykresluje se hned pod velkou cenou a menším písmem, aby jí
  // nekonkurovala.
  assert.match(renderer, /<p className="text-5xl font-black tracking-tight">\{content\.price\}<\/p><p className="mt-3 text-sm font-medium text-white\/75">\{content\.pricePaymentNote\}<\/p>/);
  // Cena ani texty CTA se nezměnily.
  assert.match(supportCopy, /const PERSONAL_DIET_REVIEW_PRICE = "490 Kč";/);
  assert.match(supportCopy, /const PERSONAL_DIET_REVIEW_CTA_LABEL = "Chci svůj osobní rozbor";/);
});

test("obsahová úprava: osobní rozbor zůstal beze změny i po úpravě 4týdenní podpory", () => {
  // Do 23. 12. 2026 tahle hlídka tvrdila, že 4týdenní podpora je nedotčená.
  // Teď je dotčená schválenou úpravou, takže měří opačný směr: že se nic
  // z rozboru nepřelilo do podpory a že rozbor zůstal, jak byl schválený.
  assert.doesNotMatch(fourWeekCopy, /Kdo se podívá na tvůj jídelníček/);
  assert.doesNotMatch(fourWeekCopy, /vstupním dotazníkem/);
  assert.ok(dietReviewCopy.includes('eyebrow: "OSOBNÍ ROZBOR TVÉHO JÍDELNÍČKU"'));
  assert.match(dietReviewCopy, /pricePaymentNote: "Jednorázová platba\. Bez předplatného\.",/);
  assert.match(supportCopy, /const PERSONAL_DIET_REVIEW_PRICE = "490 Kč";/);
  assert.match(supportCopy, /const PERSONAL_DIET_REVIEW_CTA_LABEL = "Chci svůj osobní rozbor";/);
  assert.match(supportCopy, /const FOUR_WEEK_SUPPORT_PRICE = "990 Kč";/);
});

// ---------------------------------------------------------------------
// Obsahová úprava prodejní stránky 4týdenní podpory (23. 12. 2026).
// Schválené znění: hero, věta pod CTA mimo hero, název prvního kroku
// průběhu, modrofialový cenový box a tři odpovědi v nejčastějších
// otázkách. Nic jiného se měnit nesmělo.
// ---------------------------------------------------------------------

/**
 * Jen tělo applyFourWeekSupportCopy. `fourWeekCopy` sahá až do konce
 * souboru, takže v něm leží i texty karet na přehledové stránce - a ty
 * tahle úprava měnit nesměla. Hlídka, která by je viděla, by prošla i
 * tehdy, kdyby staré znění zůstalo na prodejní stránce.
 */
const fourWeekDetail = supportCopy.slice(
  supportCopy.indexOf("function applyFourWeekSupportCopy"),
  supportCopy.indexOf("export function isSupportOfferPage")
);

/** Totéž bez komentářů - pro kontroly, co se v textech objevit NESMÍ. */
const fourWeekDetailKod = fourWeekDetail.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

test("4týdenní podpora: hero mluví o hubnutí a o jednorázové platbě", () => {
  assert.ok(fourWeekDetail.includes('eyebrow: "KDYŽ NECHCEŠ NA HUBNUTÍ BÝT SAMA"'));
  assert.ok(
    fourWeekDetail.includes('title: "4 týdny osobní podpory, které ti pomohou zvládnout hubnutí v běžném životě"'),
  );
  for (const odstavec of [
    "Možná víš, co bys chtěla změnit, ale ne vždy se ti to daří. Přijdou chutě, náročné dny, víkendy nebo chvíle, kdy si nejsi jistá, jestli postupuješ správně.",
    "Během 4 týdnů budeme společně řešit tvoje konkrétní situace. Každý týden získáš osobní zpětnou vazbu, doporučení a jasný směr, jak pokračovat dál.",
    "Kdykoliv budeš potřebovat poradit, můžeš nám napsat přes WhatsApp – do skupiny nebo soukromě.",
  ]) assert.ok(fourWeekDetail.includes(odstavec), `chybí odstavec hero: ${odstavec}`);
  assert.ok(fourWeekDetail.includes('heroCtaSupportText: "4 týdny osobní podpory za 990 Kč. Jednorázová platba."'));

  // Staré znění je pryč, včetně zvýraznění, které schválený text nemá.
  for (const stare of [
    "4 týdny podpory, během kterých můžeš průběžně řešit",
    "**hlad, chutě, náročný víkend**",
    "KDYŽ NECHCEŠ VŠECHNO ŘEŠIT SAMA",
  ]) assert.ok(!fourWeekDetail.includes(stare), `staré znění zůstalo: ${stare}`);

  // Text tlačítka se neměnil.
  assert.match(supportCopy, /const FOUR_WEEK_SUPPORT_CTA_LABEL = "Chci 4týdenní podporu";/);
});

test("4týdenní podpora: informace k zahájení se slibují až po zaplacení", () => {
  assert.match(
    supportCopy,
    /const FOUR_WEEK_SUPPORT_SUPPORT_TEXT =\s*\n\s*"Po zaplacení ti e-mailem pošleme všechny informace k zahájení spolupráce\.";/,
  );
  assert.ok(fourWeekDetail.includes('title: "Po zaplacení dostaneš informace k zahájení"'));
  // Nikde na stránce se nic neslibuje k okamžiku objednání.
  assert.ok(!fourWeekDetailKod.includes("Po objednávce"), "slib k objednání zůstal");

  // Popis prvního kroku i zbylé čtyři kroky zůstaly beze změny.
  assert.ok(
    fourWeekDetail.includes("Vysvětlíme ti, jak bude spolupráce během následujících 4 týdnů fungovat a co od tebe budeme potřebovat."),
  );
  for (const title of [
    "Každý týden nám pošleš krátké shrnutí",
    "Dostaneš osobní zpětnou vazbu",
    "Během týdne můžeš využít WhatsApp",
    "Postupně upravujeme další kroky",
  ]) assert.ok(fourWeekDetail.includes(`title: "${title}"`), `chybí krok průběhu: ${title}`);
});

test("4týdenní podpora: cenový box vede výčtem a pod cenou říká, že se nic neprodlužuje", () => {
  assert.ok(fourWeekDetail.includes('purchaseTitle: "Vše, co získáš během 4 týdnů podpory"'));
  assert.ok(!fourWeekDetail.includes('purchaseTitle: "4týdenní podpora za 990 Kč"'));
  assert.match(fourWeekDetail, /pricePaymentNote: "Jednorázová platba\. Bez automatického prodlužování\.",/);
  // Vykresluje se hned pod velkou cenou a menším písmem, aby jí nekonkurovala.
  assert.match(
    renderer,
    /\{content\.price\}<\/p><p className="mt-3 text-sm font-medium text-white\/75">\{content\.pricePaymentNote\}<\/p>\{ctaUrl \? <><FourWeekSupportCta/,
  );

  // Cena, výčet i CTA zůstaly, stejně jako nadpis s cenou v dolním bloku.
  assert.match(supportCopy, /const FOUR_WEEK_SUPPORT_PRICE = "990 Kč";/);
  for (const item of ["4 týdny podpory", "Průběžné otázky ve WhatsApp skupině", "Možnost napsat nám soukromě na WhatsApp"]) {
    assert.ok(fourWeekDetail.includes(`"${item}"`), `chybí položka výčtu: ${item}`);
  }
  assert.ok(fourWeekDetail.includes('finalPriceText: "4týdenní podpora za 990 Kč"'));
});

test("4týdenní podpora: tři schválené odpovědi v nejčastějších otázkách", () => {
  assert.deepEqual(faqQuestions(fourWeekDetail), FOUR_WEEK_FAQ_QUESTIONS);
  for (const odpoved of [
    "Spolupráce začíná dnem uhrazení objednávky a trvá 4 týdny.",
    "Pokud ti spolupráce vyhovuje, můžeš si podporu prodloužit o další 4 týdny. Prodloužení je dobrovolné a platba se automaticky neopakuje.",
    "Ne. Zapojení do WhatsApp skupiny je zcela dobrovolné. Pokud ti více vyhovuje soukromá komunikace, můžeš nám psát přímo.",
  ]) assert.ok(fourWeekDetail.includes(odpoved), `chybí odpověď: ${odpoved}`);

  for (const stare of [
    "Spolupráce začíná dnem nákupu",
    "můžeme se před koncem domluvit na další možnosti podpory",
  ]) assert.ok(!fourWeekDetail.includes(stare), `staré znění zůstalo: ${stare}`);

  // Dobrovolnost skupiny stojí hned za otázkou na ptaní během týdne.
  const otazky = faqQuestions(fourWeekDetail);
  assert.equal(otazky[otazky.indexOf("Můžu se ptát i během týdne?") + 1], "Je WhatsApp skupina povinná?");
});

test("4týdenní podpora: přehledová karta zůstala se svým vlastním zněním", () => {
  // Karta na /nabidka-podpory má svoje texty a do tohohle zadání nepatřila.
  const karty = supportCopy.slice(supportCopy.indexOf("function copyForCard"));
  assert.ok(karty.includes('eyebrow: "KDYŽ NECHCEŠ VŠECHNO ŘEŠIT SAMA"'));
  assert.ok(karty.includes('title: "4týdenní podpora"'));
});

// ---------------------------------------------------------------------
// Prodejní stránka obnovy 4týdenní podpory (23. 12. 2026).
//
// Texty téhle stránky jako jediné z celé nabídky podpory žily pouze
// v řádku Supabase. Teď se přepisují v kódu, stejně jako u obou
// ostatních prodejních stránek - produkční databáze se kvůli úpravě
// textů měnit nemusela.
// ---------------------------------------------------------------------

/** Jen tělo applyFourWeekRenewalCopy, bez komentářů. */
const renewalCopy = supportCopy
  .slice(
    supportCopy.indexOf("function applyFourWeekRenewalCopy"),
    supportCopy.indexOf("export function isSupportOfferPage"),
  )
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/^\s*\/\/.*$/gm, "");

test("obnova podpory: texty jdou přes kód, ne přes zápis do produkční databáze", () => {
  assert.ok(renewalCopy.length > 0, "funkce přepisu existuje");
  assert.match(supportCopy, /FOUR_WEEK_RENEWAL_SLUG = "nabidka-podpory\/obnoveni-emailove-konzultace"/);
  // Přepis se chytá na typ i slug, takže nemůže zasáhnout jinou stránku.
  assert.match(supportCopy, /page\.pageType === "service_renewal" && page\.slug === FOUR_WEEK_RENEWAL_SLUG/);
  // Obě routy, veřejná i náhled, přepisem procházejí - jinak by náhled
  // ukazoval něco jiného než stránka.
  assert.match(route, /applySupportOfferCopy\(page\)/);
  assert.match(preview, /applySupportOfferCopy\(page\)/);
});

test("obnova podpory: hero má schválený malý nadpis, nadpis a dva odstavce", () => {
  assert.ok(renewalCopy.includes('eyebrow: "POKRAČUJ DALŠÍ 4 TÝDNY"'));
  assert.ok(
    renewalCopy.includes('title: "Navážeme na to, co už se ti podařilo, a společně se posuneme dál"'),
  );
  for (const odstavec of [
    "První čtyři týdny máme za sebou nebo se blížíme k jejich konci. Už lépe víme, co ti funguje, kde potřebuješ podporu a na čem má smysl dál pracovat.",
    "Během dalších 4 týdnů budeme pokračovat v pravidelné zpětné vazbě, řešit tvoje otázky a pomáhat ti upevňovat návyky, které zapadají do tvého běžného života.",
  ]) assert.ok(renewalCopy.includes(odstavec), `chybí odstavec hero: ${odstavec.slice(0, 40)}…`);
  // Dva odstavce, ne jeden blok: hero je čte přes HeroSubtitle.
  assert.match(renewalCopy, /subtitle:[\s\S]{0,40}?"[^"]*\\n\\n[^"]*"/);
  assert.match(renderer, /fourWeekSupport \|\| fourWeekRenewal \? <HeroSubtitle subtitle=\{page\.subtitle\} \/>/);
});

test("obnova podpory: výčet má šest schválených bodů a zůstává dvousloupcový", () => {
  const body = [
    ...renewalCopy
      .slice(renewalCopy.indexOf("benefits: ["), renewalCopy.indexOf("continuityText:"))
      .matchAll(/"(.+?)",/g),
  ].map((shoda) => shoda[1]);
  assert.deepEqual(body, [
    "Pravidelná týdenní osobní zpětná vazba e-mailem.",
    "Konkrétní doporučení podle tvé aktuální situace.",
    "Jasná priorita, na kterou se každý týden zaměříme.",
    "Průběžná podpora ve WhatsApp skupině.",
    "Možnost napsat nám soukromě na WhatsApp.",
    "Postupné upevňování návyků, které ti fungují.",
  ]);
  // Dva sloupce na desktopu, jeden na telefonu - beze změny.
  assert.match(renderer, /<ul className="grid gap-4 sm:grid-cols-2">/);
});

test("obnova podpory: proč má pokračování smysl jsou tři odstavce", () => {
  for (const odstavec of [
    "První čtyři týdny nám pomáhají zjistit, co ti skutečně funguje a kde ještě potřebuješ podporu.",
    "Další čtyři týdny jsou příležitostí upevnit nové návyky, navázat na dosavadní pokroky a získat větší jistotu v každodenním stravování.",
    "Nemusíme začínat od začátku. Navážeme tam, kde jsme skončili.",
  ]) assert.ok(renewalCopy.includes(odstavec), `chybí odstavec: ${odstavec.slice(0, 40)}…`);
  // Renderer je opravdu vykreslí jako odstavce - jinak by se slily v jeden.
  assert.match(renderer, /<Paragraphs text=\{content\.continuityText\} \/>/);
  assert.match(renderer, /text\.split\(\/\\n\{2,\}\/\)/);
  assert.match(renderer, /<p key=\{index\} className="text-lg leading-relaxed text-\[var\(--color-text-muted\)\]">/);
});

test("obnova podpory: cenová sekce má schválený nadpis, poznámku a text tlačítka", () => {
  assert.ok(renewalCopy.includes('priceTitle: "Další 4 týdny osobní podpory"'));
  assert.ok(renewalCopy.includes('priceNote: "Jednorázová platba. Bez automatického prodlužování."'));
  assert.ok(renewalCopy.includes('label: "Chci pokračovat další 4 týdny"'));
  assert.ok(
    renewalCopy.includes('ctaSupportText: "Po zaplacení ti e-mailem potvrdíme pokračování spolupráce."'),
  );
});

test("obnova podpory: cena, nadpisy sekcí i cíl a měření tlačítka zůstaly nedotčené", () => {
  // Co se měnit nesmělo, se v přepisu vůbec nenastavuje. Nenastavit to je
  // jediný způsob, jak to nechat na řádku v databázi.
  for (const pole of ["price:", "benefitsTitle:", "continuityTitle:", "contactNote:", "salesLinkKey", "active:"]) {
    assert.ok(!renewalCopy.includes(pole), `přepis nesmí sahat na ${pole}`);
  }
  assert.match(renewalCopy, /cta: \{ \.\.\.content\.cta, label:/, "z tlačítka se mění jedině text");

  // Adresa tlačítka plyne pořád ze salesLinks a jeho značka z rendereru.
  assert.match(renderer, /resolveOrderUrl\(page\.salesLinks\[content\.cta\.salesLinkKey\]\)/);
  assert.match(
    renderer,
    /id: "support_purchase_four_week_renewal", location: "support_purchase", target: "four_week_renewal"/,
  );
});
