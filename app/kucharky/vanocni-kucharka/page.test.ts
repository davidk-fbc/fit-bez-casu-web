// Run with: npx tsx --test app/kucharky/vanocni-kucharka/page.test.ts
//
// The Vánoční kuchařka page sells one thing for one price, and most of what
// can go wrong with it is invisible to a build: copy that drifts from what
// was approved, a buy button that quietly points somewhere else, a stand-in
// cover that makes the product look like something it is not, or the whole
// paid PDF ending up in /public. These tests check those.
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import test from "node:test";
import {
  COOKBOOK_AFTER_PREVIEW,
  COOKBOOK_ANATOMY,
  COOKBOOK_AUDIENCE,
  COOKBOOK_AUTHORS,
  COOKBOOK_BONUSES,
  COOKBOOK_BUY_LABEL,
  COOKBOOK_CLOSING,
  COOKBOOK_CONTENTS,
  COOKBOOK_CONTENTS_HEADING,
  COOKBOOK_FAQ,
  COOKBOOK_FAQ_HEADING,
  COOKBOOK_HERO,
  COOKBOOK_MENU_SECTION,
  COOKBOOK_NUMBERS,
  COOKBOOK_PAGE_DESCRIPTION,
  COOKBOOK_PAGE_TITLE,
  COOKBOOK_PREVIEW_SECTION,
  COOKBOOK_PRICE_AMOUNT,
  COOKBOOK_PRODUCT_NAME,
} from "../../../lib/cookbooks/vanocni-kucharka";
import { resolveCookbookCheckout } from "../../../lib/cookbooks/checkout";
import {
  COOKBOOK_BONUS_COVERS,
  COOKBOOK_CONTENT_PHOTOS,
  COOKBOOK_COVER,
  COOKBOOK_OG_IMAGE,
  COOKBOOK_PREVIEWS,
} from "../../../lib/cookbooks/assets";
import { CHRISTMAS_COOKBOOK_ORDER_PATH } from "../../../lib/cookbooks/order";
import { CHRISTMAS_COOKBOOK_CHECKOUT_URL, EXTERNAL_LINKS } from "../../../lib/links";
import { CHRISTMAS_COOKBOOK_PATH, NAV_LINKS } from "../../../lib/navigation";

function readSource(relativePath: string): string {
  return readFileSync(fileURLToPath(new URL(relativePath, import.meta.url)), "utf8");
}

/**
 * Source with its comments removed, for the assertions that scan for things
 * that must not appear. A comment explaining that the page never sends a
 * `purchase` event is not a `purchase` event, and the test that proves it
 * would otherwise fail on the explanation. Only whole-line `//` comments
 * are stripped, so a "https://" inside real code survives.
 */
function code(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

const PAGE = readSource("./page.tsx");
const COPY = readSource("../../../lib/cookbooks/vanocni-kucharka.ts");
const BUY_BUTTON = readSource("../../../components/cookbooks/CookbookBuyButton.tsx");
const GALLERY = readSource("../../../components/cookbooks/CookbookPreviewGallery.tsx");
const STICKY = readSource("../../../components/cookbooks/CookbookStickyBuyBar.tsx");
const HEADER = readSource("../../../components/Header.tsx");
const MOBILE_NAV = readSource("../../../components/MobileNavigation.tsx");
const NEXT_CONFIG = readSource("../../../next.config.ts");
const SITEMAP = readSource("../../sitemap.ts");
const PUBLIC_DIR = fileURLToPath(new URL("../../../public", import.meta.url));

test("KUCHARKA 1: the page lives at /kucharky/vanocni-kucharka and is the one path everything else derives from", () => {
  assert.equal(CHRISTMAS_COOKBOOK_PATH, "/kucharky/vanocni-kucharka");
  assert.ok(existsSync(fileURLToPath(new URL("./page.tsx", import.meta.url))));
  assert.match(PAGE, /absoluteUrl\(CHRISTMAS_COOKBOOK_PATH\)/);
  // /kucharky was free, so it leads here rather than 404ing - temporarily,
  // because a second cookbook turns it into a real index.
  assert.match(NEXT_CONFIG, /source:\s*"\/kucharky"/);
  assert.match(NEXT_CONFIG, /destination:\s*"\/kucharky\/vanocni-kucharka"/);
  assert.match(NEXT_CONFIG, /permanent:\s*false/);
  assert.match(SITEMAP, /\$\{SITE_URL\}\$\{CHRISTMAS_COOKBOOK_PATH\}/);
});

test("KUCHARKA 2: Kuchařky is a main-menu entry, second after Fit Talíř", () => {
  // It spent a few hours in the footer while the community was retired and
  // went back to the menu on 19. 12. 2026. It sat beside Jídelníček until
  // that entry was removed the same day - the header CTA sells the meal
  // plan - so Kuchařky moved up to second and is pinned there, right
  // behind the app.
  const labels = NAV_LINKS.map((link) => link.label);
  const cookbooks = labels.indexOf("Kuchařky");
  assert.ok(cookbooks !== -1, "Kuchařky is a main-menu entry");
  assert.equal(labels[cookbooks - 1], "Fit Talíř", "and sits directly after Fit Talíř");
  assert.equal(NAV_LINKS[cookbooks]?.href, CHRISTMAS_COOKBOOK_PATH);
  // The footer slot it used to occupy now carries Kontakt a podpora, and
  // the footer prints no address of its own - the contact page does that.
  const footer = readFileSync(fileURLToPath(new URL("../../../components/Footer.tsx", import.meta.url)), "utf8");
  assert.ok(footer.includes("Kontakt a podpora"), "the footer links the contact page");
  assert.ok(!code(footer).includes("mailto:"), "and never prints a clickable address itself");
  // Desktop and mobile both map the same single source, so one entry shows
  // up in both - which is what makes the test above cover the phone too.
  assert.match(HEADER, /NAV_LINKS\.map/);
  assert.match(MOBILE_NAV, /NAV_LINKS\.map/);
  assert.match(HEADER, /location:\s*"desktop_nav"/);
  assert.match(MOBILE_NAV, /location:\s*"mobile_nav"/);
});


test("KUCHARKA 25: the header row keeps a gap and switches to the phone menu in step", () => {
  // Both halves of the navigation bug fixed on 19. 12. 2026.
  //
  // justify-between only shares out space that is LEFT OVER, so once the
  // row was full the logo ran into the first entry and the last entry into
  // the button - measured as 0px where there had been 30px. gap-x is the
  // floor that cannot be eaten into.
  assert.match(HEADER, /justify-between[^"]*gap-x-\d/, "the header row declares a minimum gap");

  // The desktop row used to appear at lg (1024px) while needing ~1140px, so
  // the CTA hung 75px off the right edge. Desktop nav, desktop CTA and the
  // phone menu must all name the SAME breakpoint, or some width shows two
  // menus or none.
  assert.match(HEADER, /hidden items-center [^"]*\bxl:flex\b/, "desktop nav appears at xl");
  assert.match(HEADER, /className="hidden xl:block"/, "and so does the header CTA");
  assert.match(MOBILE_NAV, /className="xl:hidden"/, "and the phone menu hands over at the same width");
  assert.ok(!/\blg:(flex|block)\b/.test(code(HEADER)), "nothing in the header still switches at lg");
});

test("KUCHARKA 3: the first screen sells the result, names the bonuses, and carries the price only in the button", () => {
  // Cold traffic from a paid ad lands here, so the headline is what she
  // gets out of it and the badge above it carries the product name and the
  // one thing that makes this offer different - the bonuses are included.
  assert.equal(COOKBOOK_HERO.eyebrow, "Vánoční kuchařka + 2 bonusy v ceně");
  assert.equal(COOKBOOK_HERO.title, "Upeč si Vánoce, na které se bude těšit celá rodina.");
  assert.equal(COOKBOOK_PRODUCT_NAME, "Vánoční kuchařka Fit bez času");
  assert.ok(COOKBOOK_HERO.eyebrow.includes("Vánoční kuchařka"), "the product is named above the headline");
  // The first screen names all four parts of the offer, not just the
  // cukroví - somebody arriving cold has to see that the štědrovečerní
  // menu and the drinks are in there too, not only a tray of biscuits.
  for (const part of ["34 druhů", "vánočka", "štědrovečerní menu", "nápoje"]) {
    assert.ok(COOKBOOK_HERO.promise.includes(part), `the subheadline must name ${part}`);
  }
  assert.ok(COOKBOOK_HERO.promise.length < 220, "the first screen is not a wall of text");
  assert.ok(COOKBOOK_HERO.intro.length < 220, "the first screen is not a wall of text");
  // Three benefit lines, each one something she does - not something the
  // PDF contains.
  assert.equal(COOKBOOK_HERO.benefits.length, 3);
  assert.equal(COOKBOOK_HERO.previewLinkLabel, "Prolistovat ukázku");
  assert.equal(COOKBOOK_HERO.formatNote, "3 PDF dokumenty · 79 stran · Ihned v e-mailu");
  assert.equal(COOKBOOK_BUY_LABEL, "Chci kuchařku i oba bonusy za 197 Kč");
  assert.equal(COOKBOOK_PRICE_AMOUNT, 197);
  assert.ok(COOKBOOK_BUY_LABEL.includes("197 Kč"), "the price rides in the button");

  // Rendered, not merely declared.
  for (const token of [
    "COOKBOOK_HERO.eyebrow",
    "COOKBOOK_HERO.title",
    "COOKBOOK_HERO.promise",
    "COOKBOOK_HERO.intro",
    "COOKBOOK_HERO.benefits.map",
    "COOKBOOK_HERO.previewLinkLabel",
    "COOKBOOK_HERO.formatNote",
  ]) {
    assert.ok(PAGE.includes(token), `the page must render ${token}`);
  }
  assert.ok(BUY_BUTTON.includes("COOKBOOK_BUY_LABEL"), "the buy button must carry the approved label");

  // No price block of its own, anywhere, and no price typed into the page.
  assert.ok(!/COOKBOOK_PRICE_WITH_NOTE/.test(PAGE), "the standalone price block is gone");
  assert.ok(!/197\s?Kč/.test(code(PAGE)), "the price is only ever the button's own label");

  // The secondary link is quieter than the buy button and really goes to
  // the previews, which is where an ad can also land directly.
  assert.match(PAGE, /href=\{`#\$\{COOKBOOK_PREVIEW_ANCHOR\}`\}/);
  assert.match(PAGE, /id=\{COOKBOOK_PREVIEW_ANCHOR\}/);
});

test("KUCHARKA 4: on a phone the name, the promise and the button all come before the cover", () => {
  // The hero is one grid; the text column is its first child and the cover
  // its second, so stacked on a phone the order falls out of the DOM.
  const hero = PAGE.slice(PAGE.indexOf("<h1"), PAGE.indexOf("</section>"));
  const positions = [
    hero.indexOf("COOKBOOK_HERO.title"),
    hero.indexOf("COOKBOOK_HERO.promise"),
    hero.indexOf("cookbook_hero_buy"),
    hero.indexOf("ASSETS.cover"),
  ];
  assert.ok(positions.every((position) => position > -1), "all four must be in the hero");
  assert.deepEqual([...positions].sort((a, b) => a - b), positions, "cover must come last in the hero DOM");
});

test("KUCHARKA 5: all four content blocks are the approved ones, with the two main parts given more weight", () => {
  assert.deepEqual(
    COOKBOOK_CONTENTS.map((block) => block.title),
    [
      "22 druhů pečeného i nepečeného cukroví",
      "Domácí tvarohová vánočka",
      "3 štědrovečerní menu pro čtyři",
      "8 vánočních nápojů",
    ],
  );
  // Cukroví and the štědrovečerní menu are the two halves of the offer.
  assert.deepEqual(
    COOKBOOK_CONTENTS.filter((block) => block.weight === "major").map((block) => block.id),
    ["cukrovi", "menu"],
  );
  assert.match(PAGE, /major \? "lg:col-span-3" : "lg:col-span-2"/);
  // The buy button that used to sit next to the deleted plan section
  // reports from where she now really clicks.
  const contents = PAGE.slice(PAGE.indexOf("cookbook-contents-heading"), PAGE.indexOf("cookbook-faq-heading"));
  assert.ok(contents.includes("cookbook_contents_buy"), "the contents section carries a buy button");
});

test("KUCHARKA 6: the 23./24. December plan is gone from the sales story, section and all", () => {
  // The day plan stays in the cookbook; it is only out of the sales page,
  // where it was the weakest reason to buy. Nothing may quietly survive in
  // the promise, the intro, the closing offer or the page description.
  assert.ok(!PAGE.includes("cookbook-plan-heading"), "the plan section is removed");
  assert.ok(!/COOKBOOK_PLAN/.test(PAGE), "nothing on the page reads the plan");
  assert.ok(!/COOKBOOK_PLAN/.test(COPY), "the plan copy is removed as well");
  for (const [where, text] of [
    ["promise", COOKBOOK_HERO.promise],
    ["intro", COOKBOOK_HERO.intro],
    ["closing offer", COOKBOOK_CLOSING.text],
    ["page description", COOKBOOK_PAGE_DESCRIPTION],
  ] as const) {
    assert.ok(!/23\.|24\.|den předem|den dopředu/i.test(text), `the ${where} must not plan the two days`);
  }
  // And no empty section was left behind where it used to be.
  assert.ok(!/\{\/\* 4\. The main argument/.test(PAGE));
  // The gallery is a client component, so every string in the preview
  // assets - the internal hand-off label included - is serialised into the
  // page's HTML payload. An internal note about the two days ships with the
  // page just as surely as a paragraph would, so it is covered here too.
  for (const preview of COOKBOOK_PREVIEWS) {
    for (const [field, text] of [
      ["requirement", preview.requirement],
      ["alt", preview.alt],
      ["caption", preview.caption],
    ] as const) {
      assert.ok(
        !/23\.|24\. prosince|plán přípravy/i.test(text),
        `${preview.id}.${field} is sent to the browser, so it must not plan the two days either`,
      );
    }
  }
});

test("KUCHARKA 7: the objection comes first in the FAQ, and the questions feed the schema", () => {
  assert.deepEqual(COOKBOOK_FAQ.map((item) => item.question), [
    "Dostanu oba bonusy v ceně?",
    "Kolik receptů na cukroví celkem dostanu?",
    "Jsou všechny recepty bez mouky?",
    "Proč kupovat kuchařku, když jsou recepty na internetu zdarma?",
    "Kdy kuchařku a bonusy dostanu?",
    "V jaké podobě kuchařku dostanu?",
    "Můžu recepty využít i příští rok?",
    "Zvládnu to, když mám na pečení jen víkend?",
    "Zvládnu recepty, i když moc nepeču?",
    "Je to kuchařka na hubnutí?",
    "Jsou v kuchařce i nealkoholické nápoje?",
    "Pro kolik lidí jsou připravená menu?",
  ]);
  // The bonuses are what the ad promised, so "do I really get both?" is
  // answered before anything else - and the sum is spelled out right after
  // it, which is the page's defence against counting a recipe twice.
  assert.equal(COOKBOOK_FAQ[0].question, "Dostanu oba bonusy v ceně?");
  assert.ok(COOKBOOK_FAQ[0].answer.startsWith("Ano."));
  assert.ok(COOKBOOK_FAQ[1].answer.includes("22 druhů"));
  assert.ok(COOKBOOK_FAQ[1].answer.includes("dalších 12"));
  assert.ok(COOKBOOK_FAQ[1].answer.includes("34 druhů"));
  // Nothing on the page may claim the whole cookbook is flour-free.
  const flour = COOKBOOK_FAQ.find((item) => item.question === "Jsou všechny recepty bez mouky?");
  assert.ok(flour?.answer.startsWith("Ne."), "the answer says no before it says anything else");
  // The one question the brand itself invites: we sell fitness elsewhere,
  // so somebody who came here for that has to find out before she pays.
  // 23. 12. 2026: schválené znění začíná tím, proč kuchařka vznikla, a
  // odmítnutí dává do poslední věty. Od chvíle, co zmizela karta "Nekupuj
  // ji, když", je tahle odpověď jediné místo, kde to na stránce padne, a
  // tak musí odmítnout bez jakéhokoli "ale".
  const weightLoss = COOKBOOK_FAQ.find((item) => item.question === "Je to kuchařka na hubnutí?");
  assert.ok(
    weightLoss?.answer.endsWith("Nejedná se o hubnoucí program ani redukční jídelníček."),
    "the answer has to end by saying this is not a weight-loss product",
  );
  assert.ok(!/ale |nicméně/i.test(weightLoss!.answer), "no hedging around the denial");
  // Answered only with what she can check for herself in the preview - no
  // "saves you hours" claim, which is what the competitors reach for.
  const answer = COOKBOOK_FAQ.find((item) =>
    item.question === "Proč kupovat kuchařku, když jsou recepty na internetu zdarma?",
  )!.answer;
  for (const proof of ["nákupní seznam", "časy přípravy", "ukázkách výš"]) {
    assert.ok(answer.includes(proof), `the answer must point at ${proof}`);
  }
  assert.ok(!/ušetř|spoustu času|hodiny/i.test(answer), "no vague time-saving claim");
  assert.match(PAGE, /COOKBOOK_FAQ\.map/);
  // The same items the reader sees - the only form of FAQPage that is allowed.
  assert.match(PAGE, /getFaqPageSchema\(CHRISTMAS_COOKBOOK_PATH, COOKBOOK_FAQ\)/);
});

test("KUCHARKA 8: the closing offer repeats the whole offer, not the calendar", () => {
  assert.equal(COOKBOOK_CLOSING.heading, "Letos si Vánoce opravdu vychutnej");
  assert.ok(!/prosince/i.test(COOKBOOK_CLOSING.text), "no day plan in the closing offer");
  // The last block before the last button says exactly what is bought, in
  // three groups - the cookbook and the two bonuses, each named.
  assert.deepEqual(
    COOKBOOK_CLOSING.groups.map((group) => group.id),
    ["kucharka", "bonus-1", "bonus-2"],
  );
  const cookbook = COOKBOOK_CLOSING.groups[0];
  for (const must of ["40 vánočních receptů", "22 druhů", "vánočka", "nákupní seznamy", "nápojů"]) {
    assert.ok(
      cookbook.items.some((item) => item.includes(must)),
      `the cookbook group must name ${must}`,
    );
  }
  assert.ok(COOKBOOK_CLOSING.groups[1].items[0].includes("12 dalších druhů"));
  assert.ok(COOKBOOK_CLOSING.groups[2].items[0].includes("13 praktických rad"));
  // The sum underneath is the figure she takes away, and it is the sum of
  // all three - not the cookbook plus two unnamed extras.
  // 23. 12. 2026: ze souhrnné věty jsou tři zvýrazněná čísla. Součet je
  // pořád za všechny tři dokumenty, ne za hlavní kuchařku - popisky to
  // musí říct, jinak se dají přečíst jako čísla ze strip sekce výš.
  assert.deepEqual(
    COOKBOOK_CLOSING.highlights.map((item) => item.value),
    ["52", "34", "79"],
  );
  assert.ok(COOKBOOK_CLOSING.highlights[0].label.includes("včetně bonusu"));
  assert.ok(COOKBOOK_CLOSING.highlights[1].label.includes("cukroví"));
  assert.ok(COOKBOOK_CLOSING.highlights[2].label.includes("stran"));
  assert.match(PAGE, /COOKBOOK_CLOSING\.highlights\.map/);
  assert.equal(COOKBOOK_CLOSING.price, "197 Kč");
  assert.equal(COOKBOOK_CLOSING.formatNote, "Jednorázová platba · 3 PDF dokumenty · Ihned po zaplacení");
  // Hlavní kuchařka v jedné široké kartě, oba bonusy pod ní jako dvojice.
  assert.match(PAGE, /const \[CLOSING_MAIN, \.\.\.CLOSING_BONUSES\] = COOKBOOK_CLOSING\.groups;/);
  assert.match(PAGE, /\{CLOSING_MAIN\.title\}/);
  assert.match(PAGE, /CLOSING_MAIN\.items\.map/);
  assert.match(PAGE, /CLOSING_BONUSES\.map/);
  const bonusyVedleSebe = PAGE.slice(PAGE.indexOf("CLOSING_BONUSES.map") - 400, PAGE.indexOf("CLOSING_BONUSES.map"));
  assert.match(bonusyVedleSebe, /sm:grid-cols-2/, "oba bonusy stojí vedle sebe jako rovnocenná dvojice");
  assert.ok(
    PAGE.indexOf("{CLOSING_MAIN.title}") < PAGE.indexOf("CLOSING_BONUSES.map"),
    "kuchařka je nad bonusy",
  );
  const closing = PAGE.slice(PAGE.indexOf("cookbook-closing-heading"));
  assert.ok(closing.includes("cookbook_final_buy"), "the closing offer carries the last buy button");
  // The product is shown again where she decides - the real cover, never a
  // stand-in: on a page this long the hero is thousands of pixels behind.
  const closingBlock = PAGE.slice(PAGE.indexOf("11. Closing offer"));
  assert.ok(
    closingBlock.indexOf("ASSETS.cover.src") < closingBlock.indexOf('id="cookbook-closing-heading"'),
    "the cover comes before the closing heading",
  );
  assert.match(closingBlock, /ASSETS\.cover\.available && \(/);
  // All three PDFs are shown here, the cookbook first and biggest.
  assert.ok(closingBlock.includes("HERO_BONUS_COVERS.map"), "the bonus covers are shown here too");
  assert.match(closingBlock, /src=\{ASSETS\.cover\.src\}/);
  assert.ok(!closingBlock.includes("PlaceholderImage"), "no second stand-in cover");
});

test("KUCHARKA 9: both checkout states work off one switch - live links, or inactive buttons, never a fake link", () => {
  // One configuration place, used by every buy button.
  assert.match(PAGE, /CHRISTMAS_COOKBOOK_CHECKOUT_URL/);
  // Six buy buttons and the sticky bar, all reading the same one line.
  // Pět tlačítek v textu stránky a jeden odkaz pro lištu na telefonu.
  // (Do 23. 12. 2026 jich bylo sedm; jedno odešlo se zrušenou sekcí.)
  assert.equal(PAGE.match(/href=\{CHRISTMAS_COOKBOOK_CHECKOUT_URL\}/g)?.length, 6);
  assert.ok(!code(PAGE).includes('href="#"'), 'no "#" buy link');
  assert.ok(!code(BUY_BUTTON).includes('"#"'), 'no "#" buy link');
  // Another product's cart would sell the wrong thing to somebody who came
  // for the cookbook.
  for (const [name, url] of Object.entries(EXTERNAL_LINKS)) {
    assert.ok(!PAGE.includes(url), `the page must not link ${name}`);
    assert.ok(!PAGE.includes(`EXTERNAL_LINKS.${name}`), `the page must not link ${name}`);
  }

  // Not yet launched: inactive for mouse, keyboard and screen reader, with
  // the final label and no "coming soon" note to rewrite later.
  const pending = resolveCookbookCheckout(null);
  assert.equal(pending.active, false);
  assert.equal(pending.href, null);
  assert.match(BUY_BUTTON, /disabled/);
  assert.match(BUY_BUTTON, /aria-disabled="true"/);
  assert.ok(!/připravujeme|doplníme|zatím|brzy/i.test(code(BUY_BUTTON)), "no status note on a sales page");

  // Launched: the same button becomes a real link, opened in a new tab when
  // the checkout lives on another site.
  const live = resolveCookbookCheckout("https://platebni-brana.example/vanocni-kucharka");
  assert.equal(live.active, true);
  assert.equal(live.href, "https://platebni-brana.example/vanocni-kucharka");
  assert.equal(live.external, true);
  assert.equal(resolveCookbookCheckout("/objednavka").external, false);
  assert.match(BUY_BUTTON, /checkout\.external \? "_blank"/);
  assert.match(BUY_BUTTON, /rel=\{checkout\.external \? "noopener noreferrer"/);

  // What is configured right now: our own order page. The form on it is
  // SimpleShop's, but the document stays on this domain, so the buttons
  // lead to a path and open in the same tab - no new window, and no
  // hand-over to form.simpleshop.cz with a half-made decision.
  assert.equal(CHRISTMAS_COOKBOOK_CHECKOUT_URL, CHRISTMAS_COOKBOOK_ORDER_PATH);
  assert.equal(CHRISTMAS_COOKBOOK_ORDER_PATH, "/objednavka/vanocni-kucharka");
  assert.ok(
    existsSync(fileURLToPath(new URL("../../objednavka/[sluzba]/page.tsx", import.meta.url))),
    "the order page the buttons point at has to exist",
  );
  const configured = resolveCookbookCheckout();
  assert.equal(configured.active, true);
  assert.equal(configured.href, CHRISTMAS_COOKBOOK_ORDER_PATH);
  assert.equal(configured.external, false, "same tab");
  assert.ok(!PAGE.includes("simpleshop"), "the sales page never links the form directly");
  assert.ok(!PAGE.includes("SimpleShop"), "the sales page never links the form directly");
});

test("KUCHARKA 10: the seven measured surfaces stay apart, name where she clicked, and no click reports a purchase", () => {
  // A location is named after the place on the page, so a section that
  // moves or goes away takes its name with it.
  assert.ok(!/cookbook_menu/.test(PAGE), "no location left over from the deleted section");
  assert.ok(!/cookbook_menu/.test(readSource("../../../lib/analytics/cta.ts")));
  assert.match(PAGE, /id="cookbook_hero_buy"\s*\n\s*location="cookbook_hero"/);
  assert.match(PAGE, /id="cookbook_after_preview_buy"\s*\n\s*location="cookbook_after_preview"/);
  // 23. 12. 2026: plocha cookbook_bonuses odešla se sekcí, ve které její
  // tlačítko stálo. Jméno plochy nesmí zbýt nikde - ani v seznamu ploch,
  // ani v typu tlačítka: kdyby zůstalo, hlásila by se pod ním příště jiná
  // část stránky a staré řádky v měření by se smíchaly s novými.
  for (const [kde, zdroj] of [
    ["stránka", PAGE],
    ["seznam ploch", readSource("../../../lib/analytics/cta.ts")],
    ["tlačítko", BUY_BUTTON],
  ] as const) {
    assert.ok(!/cookbook_bonuses/.test(code(zdroj)), `${kde}: jméno zrušené plochy nesmí zbýt`);
  }
  assert.match(PAGE, /id="cookbook_contents_buy"\s*\n\s*location="cookbook_contents"/);
  // Added with the longer page: a visitor who only buys down here read four
  // more sections first, and the report has to be able to say so.
  assert.match(PAGE, /id="cookbook_audience_buy"\s*\n\s*location="cookbook_audience"/);
  assert.match(PAGE, /id="cookbook_final_buy"\s*\n\s*location="cookbook_final_cta"/);
  assert.equal(PAGE.match(/location="cookbook_/g)?.length, 5, "five buy surfaces, no more");
  // All three links down to the gallery are reads, not purchase intent.
  assert.equal(PAGE.match(/location: "cookbook_preview"/g)?.length, 3);
  assert.match(GALLERY, /id: "cookbook_preview_open", location: "cookbook_preview"/);
  assert.match(STICKY, /id="cookbook_sticky_buy"\s*\n\s*location="cookbook_sticky"/);
  // The existing site-wide listener is what reports these; the page adds no
  // analytics of its own, and nothing here sends a purchase - a click on a
  // button is not a purchase.
  assert.match(BUY_BUTTON, /ctaAttrs\(\{ id, location, target: "christmas_cookbook" \}\)/);
  for (const [name, source] of [
    ["page", PAGE],
    ["buy button", BUY_BUTTON],
    ["gallery", GALLERY],
    ["sticky bar", STICKY],
  ] as const) {
    assert.ok(!/purchase/i.test(code(source)), `${name} must never send a purchase event`);
    assert.ok(!/dataLayer|gtag/.test(code(source)), `${name} must not push analytics itself`);
  }
});

test("KUCHARKA 11: the Czech title and description are specific, one-brand and the right length", () => {
  assert.equal(COOKBOOK_PAGE_TITLE, "Vánoční kuchařka Fit bez času + 2 bonusy v ceně");
  // The share preview and the search result say the same thing the ad does.
  assert.ok(COOKBOOK_PAGE_TITLE.includes("bonusy"), "the title carries the bonuses");
  assert.ok(COOKBOOK_PAGE_DESCRIPTION.includes("34 druhů"), "and so does the description");
  assert.ok(COOKBOOK_PAGE_DESCRIPTION.includes("3 PDF"), "which says it is three files");
  assert.equal(COOKBOOK_PAGE_TITLE.match(/Fit bez času/g)?.length, 1);
  assert.ok(COOKBOOK_PAGE_TITLE.length <= 60, `title is ${COOKBOOK_PAGE_TITLE.length} chars`);
  assert.ok(
    COOKBOOK_PAGE_DESCRIPTION.length >= 140 && COOKBOOK_PAGE_DESCRIPTION.length <= 160,
    `expected 140-160 chars, got ${COOKBOOK_PAGE_DESCRIPTION.length}`,
  );
  assert.match(PAGE, /canonical:\s*PAGE_URL/);
  assert.match(PAGE, /openGraph:\s*\{[\s\S]*?url:\s*PAGE_URL/);
  assert.match(PAGE, /images:\s*\[SHARE_IMAGE\]/);
  assert.ok(!/robots:/.test(PAGE), "the page stays indexable via the framework default");
});

test("KUCHARKA 12: the share preview wants the real cover, and falls back rather than linking a missing file", () => {
  assert.equal(COOKBOOK_COVER.src, "/images/kucharky/vanocni-kucharka/obalka.webp");
  assert.match(PAGE, /ASSETS\.ogImage\.available/);
  assert.match(PAGE, /:\s*DEFAULT_OG_IMAGE/);
  // Next replaces nested metadata instead of merging it, so the page has to
  // carry its own twitter card or X keeps showing the site-wide picture.
  assert.match(PAGE, /twitter:\s*\{[\s\S]*?images:\s*\[SHARE_IMAGE\]/);
});

test("KUCHARKA 13: no invented cover and no invented sample pages - a missing export shows as a placeholder", () => {
  // Every image on this page comes out of the final cookbook PDF. Until the
  // file is really in /public, the slot says which export is missing; it
  // never shows a stand-in dressed as the real thing.
  assert.match(PAGE, /ASSETS\.cover\.available \?/);
  assert.match(PAGE, /photo\.available \?/);
  assert.match(GALLERY, /preview\.available \?/);
  assert.equal(PAGE.match(/<PlaceholderImage/g)?.length, 2);
  assert.match(GALLERY, /<PlaceholderImage/);
  // Availability is read from disk, so there is no flag to forget to flip
  // and no way to claim an image the page does not have.
  assert.match(readSource("../../../lib/cookbooks/assets.ts"), /existsSync\(join\(process\.cwd\(\), "public"/);
  // A bonus without its cover renders as a one-column card - never as
  // drawn stand-in cover art for a product we have not exported yet.
  assert.match(PAGE, /const hasCover = Boolean\(cover\?\.available\);/);
  assert.match(PAGE, /\{hasCover && cover && \(/);
  for (const asset of [
    COOKBOOK_COVER,
    ...COOKBOOK_PREVIEWS,
    ...Object.values(COOKBOOK_CONTENT_PHOTOS),
    ...Object.values(COOKBOOK_BONUS_COVERS),
  ]) {
    assert.match(asset.src, /^\/images\/kucharky\/vanocni-kucharka\//);
    assert.ok(asset.requirement.length > 30, `${asset.id} must say exactly which export belongs there`);
  }
});

test("KUCHARKA 14: the three previews are the real pages and the rohlíčky page leads", () => {
  assert.deepEqual(COOKBOOK_PREVIEWS.map((preview) => preview.name), [
    "Vanilkové rohlíčky",
    "Štědrý večer s kaprem",
    "Horký jablečný punč s pomerančem",
  ]);
  // The hero promises a tác of cukroví, so the rohlíčky page is both first
  // and the one in the wide slot - and it is the page the FAQ points at.
  assert.equal(COOKBOOK_PREVIEWS[0].id, "rohlicky");
  assert.deepEqual(
    COOKBOOK_PREVIEWS.filter((preview) => preview.emphasis).map((preview) => preview.id),
    ["rohlicky"],
  );
  // She has to be able to make a preview bigger, on a phone too.
  assert.match(GALLERY, /role="dialog"/);
  assert.match(GALLERY, /aria-modal="true"/);
  assert.match(GALLERY, /Zvětšit ukázku/);
  assert.match(GALLERY, /event\.key === "Escape"/);
  assert.match(GALLERY, /aria-label="Zavřít ukázku"/);
  assert.equal(COOKBOOK_PREVIEW_SECTION.heading, "Prolistuj si kuchařku dřív, než ji koupíš");
  // The lead line names the three pages she can actually open.
  for (const preview of COOKBOOK_PREVIEWS) {
    const word = preview.id === "rohlicky" ? "rohlíčků" : preview.id === "stedry-vecer" ? "kaprem" : "punče";
    assert.ok(COOKBOOK_PREVIEW_SECTION.text.includes(word), `the line must name the ${preview.id} preview`);
  }
});

test("KUCHARKA 15: the paid PDF is never served from /public, and nothing on the page links one", () => {
  function pdfsUnder(directory: string): string[] {
    return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
      const full = join(directory, entry.name);
      if (entry.isDirectory()) return pdfsUnder(full);
      return /\.pdf$/i.test(entry.name) ? [full] : [];
    });
  }
  assert.deepEqual(pdfsUnder(PUBLIC_DIR), [], "no PDF belongs in /public - the cookbook is a paid product");
  for (const [name, source] of [["page", PAGE], ["gallery", GALLERY]] as const) {
    assert.ok(!/\.pdf/i.test(code(source)), `${name} must not link a PDF file`);
  }
});

test("KUCHARKA 16: none of the claims that were ruled out appear anywhere in the copy", () => {
  // Jedno místo říká slovo "hubnutí" schválně - aby řeklo, že tohle
  // stránka neprodává. Je vystřižené před kontrolou, místo aby se kvůli
  // němu oslabil vzorec, a pořád tam musí být, aby výjimka nepřežila větu,
  // kvůli které vznikla. (Do 23. 12. 2026 byla taková místa dvě; druhé
  // zmizelo s kartou "Nekupuj ji, když" a totéž dnes říká sama odpověď.)
  const DENIALS = ["Je to kuchařka na hubnutí?"];
  for (const denial of DENIALS) {
    assert.ok(COPY.includes(denial), `the copy must still contain: ${denial}`);
  }
  const scanned = DENIALS.reduce((text, denial) => text.split(denial).join(" "), code(COPY));

  const forbidden: [RegExp, string][] = [
    [/zhubn|hubnut|úbytek|kil(o|a|ech)\b/i, "weight-loss promise"],
    [/kalori|kcal|kJ\b|makro/i, "calorie or macro figures"],
    [/recenze|hodnocení zákazn|★|zákaznic(e|ké) ohlas/i, "customer reviews"],
    [/původní cena|místo \d+ Kč|\b(sleva|zlevněn)/i, "struck-through or discounted price"],
    [/pouze do|jen do \d|poslední šance|akce končí|odpočet|zbývá/i, "time-limited offer"],
    [/za \d+ minut|do deseti minut|za 10 minut/i, "ready-in-X-minutes claim"],
    [/sněž|snih|třpyt|glitter/i, "snow or glitter decoration"],
    [/připravujeme|doplníme|před spuštěním|TODO/i, "an operational note left in public copy"],
  ];
  for (const [pattern, what] of forbidden) {
    assert.ok(!pattern.test(scanned), `the copy must not contain a ${what}`);
  }
  // Delivery may now be promised, because it is a measured fact rather
  // than a hope: the checkout is live and two real orders confirmed that
  // SimpleShop sends the files as soon as the payment goes through. What
  // stays forbidden is a time we do not control - a number of minutes or
  // hours nobody is standing behind.
  assert.ok(
    !/do \d+ (minut|hodin)|na e-mail do \d/i.test(code(COPY)),
    "no invented delivery deadline",
  );
  assert.ok(COOKBOOK_HERO.formatNote.includes("Ihned v e-mailu"));
});

test("KUCHARKA 17: the free-recipe objection is answered as a section, and every point of it is in the previews", () => {
  // This is the section that has to earn 197 Kč against a free recipe. It
  // sits right under the gallery, and each of its three points is read off
  // the vanilkové rohlíčky page above it - no claim here needs to be
  // believed. It carries no lead paragraph: by this point she has seen the
  // pages, and the section explains instead of introducing itself.
  assert.equal(COOKBOOK_ANATOMY.items.length, 3);
  assert.deepEqual(
    COOKBOOK_ANATOMY.items.map((item) => item.id),
    ["casy", "suroviny", "postup"],
  );
  assert.ok(!("text" in COOKBOOK_ANATOMY), "the section opens with its points, not a paragraph");
  assert.ok(!PAGE.includes("COOKBOOK_ANATOMY.text"), "and the page renders no lead paragraph");
  // Three points must not leave a hole where the fourth one was.
  assert.match(PAGE, /className="mt-12 grid min-w-0 gap-6 md:grid-cols-3"/);
  const anatomy = COOKBOOK_ANATOMY.items.map((item) => `${item.title} ${item.text}`).join(" ");
  for (const proof of ["přes noc", "300 g", "číslovan"]) {
    assert.ok(
      new RegExp(proof, "i").test(anatomy),
      `the section must point at ${proof}, which the preview shows`,
    );
  }
  // No vague value claims: this section proves, it does not promise.
  assert.ok(!/ušetří|zvládneš to levou|bez práce|rychle a snadno/i.test(anatomy));
  // Dropped on purpose: the cookbook does use "hrst" in places, so the
  // page must not claim it never does.
  assert.ok(!/hrst|špetka/i.test(code(COPY)), "no claim about words the cookbook may well use");
  assert.match(PAGE, /COOKBOOK_ANATOMY\.items\.map/);
  assert.match(PAGE, /id="cookbook-anatomy-heading"/);
});

test("KUCHARKA 18: the menu section names only what is on the preview page, and links back to it", () => {
  // Everything here is readable on ukazka-stedry-vecer-s-kaprem.webp: the
  // three courses and the four groups the shopping list is sorted into. If
  // the export is ever replaced, this is the test that should fail.
  assert.deepEqual(COOKBOOK_MENU_SECTION.courses, [
    "Rybí polévka s kaprem a krutony",
    "Pečený kapr s petrželovou gremolatou",
    "Bramborový salát s jogurtem a jablky",
  ]);
  assert.deepEqual(COOKBOOK_MENU_SECTION.listGroups, [
    "Ryby a vývar",
    "Zelenina, ovoce a bylinky",
    "Mléčné výrobky a vejce",
    "Ze spíže",
  ]);
  assert.equal(COOKBOOK_MENU_SECTION.listTitle, "Nákup pro 4 osoby");
  assert.equal(COOKBOOK_MENU_SECTION.heading, "Jeden nákupní seznam na celou štědrovečerní večeři");
  assert.ok(COOKBOOK_MENU_SECTION.text.length < 170, "the lead line stays one breath long");
  // Still no day plan anywhere in the section that used to carry it.
  const menu = Object.values(COOKBOOK_MENU_SECTION).flat().join(" ");
  assert.ok(!/23\.|24\.|prosince/i.test(menu), "the menu section must not plan the two days");
  assert.match(PAGE, /COOKBOOK_MENU_SECTION\.courses\.map/);
  assert.match(PAGE, /id: "cookbook_shopping_preview_link"/);
});

test("KUCHARKA 19: co říkala karta „Nekupuj ji, když“, říkají teď časté otázky, a čísla zůstávají mimo první obrazovku", () => {
  // 23. 12. 2026: druhá karta sekce "Pro koho kuchařka je" je pryč. Obě
  // věci, které říkala nahlas, musí dál být na stránce - jinak by se
  // s kartou potichu ztratily a vrátily by se nám jako vrácené peníze.
  const klice = Object.keys(COOKBOOK_AUDIENCE);
  assert.ok(!klice.includes("againstItems"), "karta „Nekupuj ji, když“ se nesmí vrátit");
  assert.ok(!klice.includes("againstTitle"));
  assert.ok(!PAGE.includes("againstItems"), "a stránka ji nesmí vykreslovat");

  const hubnuti = COOKBOOK_FAQ.find((item) => item.question === "Je to kuchařka na hubnutí?");
  assert.ok(
    /hubnoucí program/.test(hubnuti?.answer ?? ""),
    "the page has to say out loud that this is not a weight-loss product",
  );
  const podoba = COOKBOOK_FAQ.find((item) => item.question === "V jaké podobě kuchařku dostanu?");
  assert.ok(
    /PDF/.test(podoba?.answer ?? "") && /ytisknout/.test(podoba?.answer ?? ""),
    "and that it is a PDF, not a printed book",
  );

  // Po jedné kartě nesmí zbýt poloprázdný sloupec: karta jde přes celou
  // šířku a výčet se na širokém displeji sází do dvou sloupců.
  const audience = PAGE.slice(PAGE.indexOf("cookbook-audience-heading"), PAGE.indexOf("cookbook-authors-heading"));
  assert.ok(!/lg:grid-cols-2/.test(audience), "sekce už nestojí na dvou kartách vedle sebe");
  assert.match(audience, /COOKBOOK_AUDIENCE\.forItems\.map/);
  assert.match(audience, /<ul className="mt-6 grid min-w-0 gap-x-10 gap-y-4 sm:grid-cols-2">/);
  // The positive column is what an ad-driven visitor reads first, so it
  // lists reasons to say yes rather than one.
  assert.ok(COOKBOOK_AUDIENCE.forItems.length >= 6);
  assert.ok(
    COOKBOOK_AUDIENCE.forItems.some((item) => /bez mouky/.test(item)),
    "the bonus is a reason to buy, so it belongs in the list",
  );
  // Counting things is useful halfway down and noise on the first screen,
  // so the strip lives in the contents section, below the fold. These are
  // the main cookbook's own numbers and the labels say so - the figures
  // for all three PDFs together live in the bonus summary, and the two
  // must never be read as one.
  assert.equal(COOKBOOK_NUMBERS.length, 5);
  assert.deepEqual(COOKBOOK_NUMBERS.map((item) => item.value), ["49", "40", "22", "3", "8"]);
  assert.ok(COOKBOOK_NUMBERS[0].label.includes("hlavní kuchařky"));
  assert.ok(COOKBOOK_NUMBERS[1].label.includes("v kuchařce"));
  const hero = PAGE.slice(PAGE.indexOf("1. First screen"), PAGE.indexOf("cookbook-preview-heading"));
  assert.ok(!hero.includes("COOKBOOK_NUMBERS"), "no statistics on the first screen");
  assert.match(PAGE, /COOKBOOK_NUMBERS\.map/);
  // The authors block uses a photo the site already ships.
  assert.ok(existsSync(join(PUBLIC_DIR, "images/about/klara-david.png")));
  assert.match(PAGE, /src="\/images\/about\/klara-david\.png"/);
  // Schválený text o autorech z 23. 12. 2026 včetně podpisu.
  assert.equal(COOKBOOK_AUTHORS.heading, "Kdo stojí za vánoční kuchařkou?");
  assert.equal(COOKBOOK_AUTHORS.paragraphs.length, 4);
  assert.ok(COOKBOOK_AUTHORS.paragraphs[0].startsWith("Jsme Klára a David, zakladatelé Fit bez času."));
  assert.equal(COOKBOOK_AUTHORS.signatureLead, "Krásné a pohodové Vánoce ti přejí");
  assert.equal(COOKBOOK_AUTHORS.signature, "Klára a David 💜");
  const authors = PAGE.slice(PAGE.indexOf("cookbook-authors-heading"), PAGE.indexOf("cookbook-faq-heading"));
  assert.match(authors, /COOKBOOK_AUTHORS\.signatureLead/);
  assert.match(authors, /COOKBOOK_AUTHORS\.signature\}/);
});

test("KUCHARKA 26: časté otázky se rozbalují, ve výchozím stavu je zavřených všech 12", () => {
  // 23. 12. 2026: z dl/dt/dd je accordion. Postavený na <details>, takže
  // klávesnice i čtečka obrazovky ho zvládnou bez jediného řádku našeho
  // JavaScriptu - a bez JS funguje i na telefonu, kde by vlastní přepínač
  // musel nejdřív nabootovat.
  const faq = PAGE.slice(PAGE.indexOf("cookbook-faq-heading"), PAGE.indexOf("11. Closing offer"));
  assert.match(faq, /<details key=\{item\.question\} name="cookbook-faq" className="group">/);
  assert.match(faq, /<summary /);
  // Atribut `open`, ne každé slovo "open" - group-open:rotate-180 je třída.
  assert.ok(!/\sopen[=\s>]/.test(faq), "žádná otázka nesmí být otevřená předem");
  assert.ok(!faq.includes("<dl "), "stará dl/dt/dd podoba je pryč");
  assert.ok(!faq.includes("useState"), "accordion nepotřebuje stav ani klienta");

  // Otázky i odpovědi zůstávají v HTML, takže strukturovaná data FAQ
  // odpovídají tomu, co je na stránce.
  assert.match(faq, /\{item\.question\}/);
  assert.match(faq, /\{item\.answer\}/);
  assert.match(PAGE, /getFaqPageSchema\(CHRISTMAS_COOKBOOK_PATH, COOKBOOK_FAQ\)/);
  assert.equal(COOKBOOK_FAQ.length, 12, "všech 12 otázek zůstává");

  // Vlastní šipka nahrazuje výchozí trojúhelník prohlížeče - když se
  // schová jen ten, zůstane u otázky prázdné místo.
  assert.match(faq, /list-none/);
  assert.match(faq, /\[&::-webkit-details-marker\]:hidden/);
  assert.match(faq, /group-open:rotate-180/);
  assert.match(faq, /aria-hidden="true"/);
  // Na dotykovém displeji musí jít otázka chytit celá, ne jen její text.
  assert.match(faq, /className="flex cursor-pointer list-none items-start justify-between/);
  assert.match(faq, /focus-visible:outline-2/);
});

test("KUCHARKA 20: the page reads in the order the funnel needs, from appetite to purchase", () => {
  // Longer page, same path through it: name the product, let her read a
  // real page, prove why it beats a free recipe, show what else is in it,
  // open up the menu, say who it is for, who wrote it, answer the rest,
  // ask for the sale. A section that moves breaks this on purpose.
  const order = [
    "cookbook_hero_buy",
    "cookbook-preview-heading",
    "cookbook-bonuses-heading",
    "cookbook-anatomy-heading",
    "cookbook-contents-heading",
    "cookbook-menu-heading",
    "cookbook-audience-heading",
    "cookbook-authors-heading",
    "cookbook-faq-heading",
    "cookbook-closing-heading",
  ];
  const positions = order.map((marker) => {
    const at = PAGE.indexOf(marker);
    assert.ok(at > -1, `${marker} is missing from the page`);
    return at;
  });
  assert.deepEqual(positions, [...positions].sort((a, b) => a - b), "the sections are out of order");
});

test("KUCHARKA 21: the page asks for the sale where she is most interested, and leaves the undecided somewhere to go", () => {
  // The gallery is the strongest moment on the page - she has just read a
  // whole page of the book - and it used to be followed by four sections
  // before the next button. The ask now sits right under it.
  const gallery = PAGE.indexOf("<CookbookPreviewGallery");
  const askAfterPreview = PAGE.indexOf('id="cookbook_after_preview_buy"');
  const anatomy = PAGE.indexOf("cookbook-anatomy-heading");
  assert.ok(gallery < askAfterPreview && askAfterPreview < anatomy, "the ask comes between the gallery and the next section");

  // A reason to plan that is true of the book rather than invented: every
  // recipe page above it prints the time the dough needs beyond the baking
  // itself, so the line points at something she has just seen.
  assert.match(COOKBOOK_AFTER_PREVIEW.text, /odležení|čas navíc/);
  assert.match(COOKBOOK_AFTER_PREVIEW.text, /U každého receptu/);
  assert.ok(
    !/pouze|jen dnes|poslední|končí|zdraží|sleva/i.test(COOKBOOK_AFTER_PREVIEW.text),
    "urgency comes from the baking, never from a made-up deadline",
  );

  // And the last thing on the page is not a dead end.
  const closing = PAGE.slice(PAGE.indexOf("11. Closing offer"));
  assert.ok(closing.includes("COOKBOOK_CLOSING.undecided"));
  assert.ok(closing.includes('id: "cookbook_closing_preview_link"'));
  assert.ok(
    closing.indexOf('id="cookbook_final_buy"') < closing.indexOf("COOKBOOK_CLOSING.undecided"),
    "the buy button comes first, the way back second",
  );
});

test("KUCHARKA 23: the bonuses are sold as part of the offer, and no number is ever counted twice", () => {
  // Placed where the offer is worth the most: she has just read a real
  // page of the book, and the next thing she learns is that the same money
  // buys two more PDFs.
  const gallery = PAGE.indexOf("<CookbookPreviewGallery");
  const bonuses = PAGE.indexOf("cookbook-bonuses-heading");
  const contents = PAGE.indexOf("cookbook-contents-heading");
  assert.ok(gallery < bonuses && bonuses < contents, "the bonuses come between the previews and the contents");

  // Both of them, in the order they are sold, each with its own cover slot.
  assert.deepEqual(COOKBOOK_BONUSES.items.map((bonus) => bonus.id), ["bez-mouky", "13-rad"]);
  assert.deepEqual(
    COOKBOOK_BONUSES.items.map((bonus) => bonus.productName),
    ["Vánoční cukroví bez mouky", "13 rad, než začneš péct vánoční cukroví"],
  );
  for (const bonus of COOKBOOK_BONUSES.items) {
    assert.ok(bonus.badge.toLowerCase().includes("v ceně kuchařky"), "a bonus is never sold separately");
    assert.ok(bonus.benefits.length >= 4, `${bonus.id} must say what it does for her, not what it contains`);
    assert.ok(bonus.closing.length > 40, `${bonus.id} must end on the picture she keeps`);
    assert.ok(COOKBOOK_BONUS_COVERS[bonus.cover], `${bonus.id} must point at a declared cover`);
  }
  assert.match(PAGE, /COOKBOOK_BONUSES\.items\.map/);

  // 23. 12. 2026: pruh "Letos máš inspiraci na celé Vánoce" se čtyřmi
  // čísly je pryč, protože totéž říká závěrečná nabídka. Nesmí se vrátit
  // jako druhé místo, kde se nabídka sčítá.
  assert.ok(!/COOKBOOK_BONUS_SUMMARY/.test(COPY), "sečtená čísla patří na stránku jen jednou");
  assert.ok(!/COOKBOOK_BONUS_SUMMARY/.test(PAGE));
  assert.ok(!PAGE.includes("cookbook-bonus-summary-heading"));

  // THE COUNTING RULE. The bonus recipes are already inside 52 and 34, so
  // the page may never add the bonuses to those figures on top. This is the
  // one mistake that would make the whole offer read as overstated. Čísla
  // jsou dnes v závěrečné nabídce a rozpis 22 + 12 v častých otázkách.
  assert.deepEqual(
    COOKBOOK_CLOSING.highlights.map((item) => item.value),
    ["52", "34", "79"],
  );
  assert.ok(
    COOKBOOK_CLOSING.highlights[0].label.includes("včetně bonusu"),
    "52 musí říct, že bonus je uvnitř, ne navíc",
  );
  assert.ok(
    !/(52 receptů|34 druh[ůy][^.]*) \+ 2 bonus|bonusy navíc k 52|a k tomu 2 bonusy/i.test(code(COPY)),
    "the bonus recipes are inside those totals, never added to them again",
  );

  // And the main cookbook's own figures stay labelled as the cookbook's.
  assert.ok(COOKBOOK_CONTENTS[0].title.startsWith("22 druhů"), "22 is the cookbook, not the offer");
  assert.ok(
    COOKBOOK_FAQ.some((item) => item.answer.includes("Celkem tedy 34 druhů")),
    "and the FAQ does the addition out loud",
  );
});

test("KUCHARKA 22: the sticky bar on a phone is a consequence of the checkout being live, not a second switch", () => {
  // It reads the same resolver as every buy button, and renders nothing at
  // all while the sale is not launched - a disabled button glued across the
  // bottom of every screen is the one thing on the page that cannot be
  // ignored, and it would look like a broken site.
  assert.match(STICKY, /resolveCookbookCheckout\(href\)\.active/);
  assert.match(STICKY, /if \(!active \|\| !visible\) return null;/);
  assert.equal(resolveCookbookCheckout(null).active, false);
  assert.equal(resolveCookbookCheckout("https://platebni-brana.example/x").active, true);
  // It carries the same label and price as the rest, because it is the same
  // component - there is no second place where the wording could drift.
  assert.match(STICKY, /<CookbookBuyButton/);
  assert.ok(!STICKY.includes("Koupit"), "the label comes from the shared component");

  // Phones only, and only between the two real buttons it stands in for.
  assert.match(STICKY, /md:hidden/);
  assert.match(STICKY, /fixed inset-x-0 bottom-0/);
  assert.match(STICKY, /env\(safe-area-inset-bottom\)/);
  assert.match(STICKY, /new IntersectionObserver/);
  assert.match(STICKY, /observer\.disconnect\(\)/);
  for (const id of ["cookbook-hero-cta", "cookbook-closing-cta"]) {
    assert.ok(PAGE.includes(`id="${id}"`), `the page must mark ${id} for the bar to watch`);
  }
  assert.match(PAGE, /heroCtaId="cookbook-hero-cta"/);
  assert.match(PAGE, /closingCtaId="cookbook-closing-cta"/);
});

test("KUCHARKA 24: nothing the customer reads contains a long dash", () => {
  // Czech copy written at speed collects en and em dashes, and on this page
  // they read as neither Czech nor ours: one sentence carried a dash and a
  // comma at the same time, another used a dash where two sentences
  // belonged. The fix was to rewrite those sentences, so the rule has to be
  // the whole copy rather than the handful of lines that were wrong once -
  // otherwise the next edit quietly brings one back.
  const LONG_DASH = /[\u2013\u2014]/;

  const visible: string[] = [];
  const collect = (value: unknown): void => {
    if (typeof value === "string") visible.push(value);
    else if (Array.isArray(value)) value.forEach(collect);
    else if (value && typeof value === "object") Object.values(value).forEach(collect);
  };
  collect([
    COOKBOOK_PRODUCT_NAME,
    COOKBOOK_BUY_LABEL,
    COOKBOOK_HERO,
    COOKBOOK_PREVIEW_SECTION,
    COOKBOOK_BONUSES,
    COOKBOOK_ANATOMY,
    COOKBOOK_AFTER_PREVIEW,
    COOKBOOK_CONTENTS_HEADING,
    COOKBOOK_NUMBERS,
    COOKBOOK_CONTENTS,
    COOKBOOK_MENU_SECTION,
    COOKBOOK_AUDIENCE,
    COOKBOOK_AUTHORS,
    COOKBOOK_FAQ_HEADING,
    COOKBOOK_FAQ,
    COOKBOOK_CLOSING,
    COOKBOOK_PAGE_TITLE,
    COOKBOOK_PAGE_DESCRIPTION,
  ]);
  assert.ok(visible.length > 100, "the walk has to actually reach the copy");
  for (const line of visible) {
    assert.ok(!LONG_DASH.test(line), `long dash in copy: ${line}`);
  }

  // The images speak too: alt text is read out loud and shown when a file
  // fails to load, the captions sit under the previews, and `requirement`
  // is what PlaceholderImage prints while an export is missing.
  const assets = [
    COOKBOOK_COVER,
    COOKBOOK_OG_IMAGE,
    ...COOKBOOK_PREVIEWS,
    ...Object.values(COOKBOOK_CONTENT_PHOTOS),
    ...Object.values(COOKBOOK_BONUS_COVERS),
  ];
  for (const asset of assets) {
    assert.ok(!LONG_DASH.test(asset.alt), `long dash in alt: ${asset.alt}`);
    assert.ok(!LONG_DASH.test(asset.requirement), `long dash in placeholder: ${asset.id}`);
  }
  for (const preview of COOKBOOK_PREVIEWS) {
    assert.ok(!LONG_DASH.test(`${preview.name} ${preview.caption}`), preview.id);
  }

  // And nothing the page prints itself: the "who should not buy it" list
  // used an en dash as its bullet, which no copy file would have caught.
  assert.ok(!LONG_DASH.test(code(PAGE)), "the page's own markup must not print one either");
});
