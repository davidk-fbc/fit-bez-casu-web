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
  COOKBOOK_BUY_LABEL,
  COOKBOOK_CLOSING,
  COOKBOOK_CONTENTS,
  COOKBOOK_FAQ,
  COOKBOOK_HERO,
  COOKBOOK_PAGE_DESCRIPTION,
  COOKBOOK_PAGE_TITLE,
  COOKBOOK_PENDING_SALE_NOTE,
  COOKBOOK_PLAN,
  COOKBOOK_PREVIEW_SECTION,
  COOKBOOK_PRICE_AMOUNT,
  COOKBOOK_PRICE_WITH_NOTE,
} from "../../../lib/cookbooks/vanocni-kucharka";
import { COOKBOOK_CONTENT_PHOTOS, COOKBOOK_COVER, COOKBOOK_PREVIEWS } from "../../../lib/cookbooks/assets";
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

test("KUCHARKA 2: Kuchařky is in the navigation, right next to Jídelníček, and both menus render it", () => {
  const labels = NAV_LINKS.map((link) => link.label);
  assert.ok(labels.includes("Kuchařky"));
  assert.equal(labels.indexOf("Kuchařky"), labels.indexOf("Jídelníček") + 1);
  assert.equal(NAV_LINKS.find((link) => link.label === "Kuchařky")?.href, CHRISTMAS_COOKBOOK_PATH);
  // Desktop and mobile both map the same single source, so one entry shows
  // up in both - which is what makes the test above cover the phone too.
  assert.match(HEADER, /NAV_LINKS\.map/);
  assert.match(MOBILE_NAV, /NAV_LINKS\.map/);
  assert.match(HEADER, /location:\s*"desktop_nav"/);
  assert.match(MOBILE_NAV, /location:\s*"mobile_nav"/);
});

test("KUCHARKA 3: the approved first screen is what the page renders, price and format note included", () => {
  assert.equal(COOKBOOK_HERO.title, "Vánoční kuchařka Fit bez času");
  assert.equal(
    COOKBOOK_HERO.promise,
    "22 druhů cukroví, 3 štědrovečerní menu a plán, co připravit den předem.",
  );
  assert.equal(
    COOKBOOK_HERO.intro,
    "Vyber si, co letos upečeš a co dáš na štědrovečerní stůl. Ke každému menu máš nákupní seznam pro čtyři a plán na 23. a 24. prosince. V kuchařce najdeš i domácí vánočku a osm svátečních nápojů.",
  );
  assert.equal(COOKBOOK_HERO.previewLinkLabel, "Prolistovat ukázku");
  assert.equal(COOKBOOK_HERO.formatNote, "Elektronická kuchařka v PDF · 49 stran · 40 receptů");
  assert.equal(COOKBOOK_BUY_LABEL, "Koupit kuchařku za 197 Kč");
  assert.equal(COOKBOOK_PRICE_WITH_NOTE, "197 Kč · jednorázově");
  assert.equal(COOKBOOK_PRICE_AMOUNT, 197);

  // Rendered, not merely declared.
  for (const token of [
    "COOKBOOK_HERO.title",
    "COOKBOOK_HERO.promise",
    "COOKBOOK_HERO.intro",
    "COOKBOOK_HERO.previewLinkLabel",
    "COOKBOOK_HERO.formatNote",
    "COOKBOOK_PRICE_WITH_NOTE",
  ]) {
    assert.ok(PAGE.includes(token), `the page must render ${token}`);
  }
  assert.ok(BUY_BUTTON.includes("COOKBOOK_BUY_LABEL"), "the buy button must carry the approved label");
});

test("KUCHARKA 4: on a phone the name, promise, price and button all come before the cover", () => {
  // The hero is one grid; the text column is its first child and the cover
  // its second, so stacked on a phone the order falls out of the DOM.
  const hero = PAGE.slice(PAGE.indexOf("<h1"), PAGE.indexOf("</section>"));
  const positions = [
    hero.indexOf("COOKBOOK_HERO.title"),
    hero.indexOf("COOKBOOK_HERO.promise"),
    hero.indexOf("COOKBOOK_PRICE_WITH_NOTE"),
    hero.indexOf("cookbook_hero_buy"),
    hero.indexOf("ASSETS.cover"),
  ];
  assert.ok(positions.every((position) => position > -1), "all five must be in the hero");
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
});

test("KUCHARKA 6: the main argument names both days with a concrete task, and does not repeat the plan photo", () => {
  assert.equal(COOKBOOK_PLAN.heading, "Co můžeš udělat už 23. prosince?");
  assert.deepEqual(COOKBOOK_PLAN.days.map((day) => day.day), ["23. prosince", "24. prosince"]);
  for (const day of COOKBOOK_PLAN.days) {
    assert.ok(day.task.length > 20, `${day.day} must name a real task`);
  }
  // The Štědrý večer plan page is already shown full size in the previews,
  // so this section carries no second copy of it.
  const plan = PAGE.slice(PAGE.indexOf("cookbook-plan-heading"), PAGE.indexOf("cookbook-faq-heading"));
  assert.ok(!plan.includes("<Image"), "the plan section must not repeat the preview photograph");
  assert.ok(plan.includes("cookbook_menu_buy"), "the plan section carries its own buy button");
});

test("KUCHARKA 7: the four approved questions and answers are rendered, and feed the FAQ schema", () => {
  assert.deepEqual(COOKBOOK_FAQ.map((item) => item.question), [
    "V jaké podobě kuchařku dostanu?",
    "Zvládnu recepty, i když moc nepeču?",
    "Jsou v kuchařce i nealkoholické nápoje?",
    "Pro kolik lidí jsou připravená menu?",
  ]);
  assert.match(PAGE, /COOKBOOK_FAQ\.map/);
  // The same items the reader sees - the only form of FAQPage that is allowed.
  assert.match(PAGE, /getFaqPageSchema\(CHRISTMAS_COOKBOOK_PATH, COOKBOOK_FAQ\)/);
});

test("KUCHARKA 8: the closing offer ends on the exact two dates", () => {
  assert.equal(COOKBOOK_CLOSING.heading, "Vyber si letošní cukroví i štědrovečerní menu");
  assert.equal(
    COOKBOOK_CLOSING.text,
    "Vánoční kuchařka Fit bez času od Kláry a Davida. 40 receptů, tři nákupní seznamy a plán příprav na 23. a 24. prosince.",
  );
  assert.ok(COOKBOOK_CLOSING.text.endsWith("na 23. a 24. prosince."));
});

test("KUCHARKA 9: every buy button leads to the configured cookbook checkout - never '#', never another product", () => {
  // One configuration place, used by all three buttons.
  assert.match(PAGE, /CHRISTMAS_COOKBOOK_CHECKOUT_URL/);
  assert.equal(PAGE.match(/href=\{CHRISTMAS_COOKBOOK_CHECKOUT_URL\}/g)?.length, 3);
  assert.ok(!code(PAGE).includes('href="#"'), 'no "#" buy link');
  assert.ok(!code(BUY_BUTTON).includes('"#"'), 'no "#" buy link');
  // Another product's cart would sell the wrong thing to somebody who came
  // for the cookbook.
  for (const [name, url] of Object.entries(EXTERNAL_LINKS)) {
    assert.ok(!PAGE.includes(url), `the page must not link ${name}`);
    assert.ok(!PAGE.includes(`EXTERNAL_LINKS.${name}`), `the page must not link ${name}`);
  }
  // While the URL is missing the button is inactive rather than dead, and
  // the line under it is written for a visitor - the page is public.
  if (CHRISTMAS_COOKBOOK_CHECKOUT_URL === null) {
    assert.match(BUY_BUTTON, /disabled/);
    assert.match(BUY_BUTTON, /aria-describedby=\{noteId\}/);
    assert.match(BUY_BUTTON, /\{COOKBOOK_PENDING_SALE_NOTE\}/);
    assert.equal(COOKBOOK_PENDING_SALE_NOTE, "Prodej připravujeme");
    assert.ok(
      !/doplníme|před spuštěním|zatím|TODO/i.test(COOKBOOK_PENDING_SALE_NOTE),
      "the note is public copy, not a note to ourselves",
    );
  } else {
    assert.match(CHRISTMAS_COOKBOOK_CHECKOUT_URL, /^https:\/\//);
  }
});

test("KUCHARKA 10: the four measured surfaces stay apart, and no click reports a purchase", () => {
  assert.match(PAGE, /id="cookbook_hero_buy"\s*\n\s*location="cookbook_hero"/);
  assert.match(PAGE, /id="cookbook_menu_buy"\s*\n\s*location="cookbook_menu"/);
  assert.match(PAGE, /id="cookbook_final_buy"\s*\n\s*location="cookbook_final_cta"/);
  assert.match(GALLERY, /id: "cookbook_preview_open", location: "cookbook_preview"/);
  // The existing site-wide listener is what reports these; the page adds no
  // analytics of its own, and nothing here sends a purchase - a click on a
  // button is not a purchase.
  assert.match(BUY_BUTTON, /ctaAttrs\(\{ id, location, target: "christmas_cookbook" \}\)/);
  for (const [name, source] of [["page", PAGE], ["buy button", BUY_BUTTON], ["gallery", GALLERY]] as const) {
    assert.ok(!/purchase/i.test(code(source)), `${name} must never send a purchase event`);
    assert.ok(!/dataLayer|gtag/.test(code(source)), `${name} must not push analytics itself`);
  }
});

test("KUCHARKA 11: the Czech title and description are specific, one-brand and the right length", () => {
  assert.equal(COOKBOOK_PAGE_TITLE, "Vánoční kuchařka Fit bez času: cukroví a štědrovečerní menu");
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
  for (const asset of [COOKBOOK_COVER, ...COOKBOOK_PREVIEWS, ...Object.values(COOKBOOK_CONTENT_PHOTOS)]) {
    assert.match(asset.src, /^\/images\/kucharky\/vanocni-kucharka\//);
    assert.ok(asset.requirement.length > 30, `${asset.id} must say exactly which export belongs there`);
  }
});

test("KUCHARKA 14: the three previews are the approved ones and the Štědrý večer page is the emphasised one", () => {
  assert.deepEqual(COOKBOOK_PREVIEWS.map((preview) => preview.name), [
    "Vanilkové rohlíčky",
    "Štědrý večer s kaprem",
    "Horký jablečný punč s pomerančem",
  ]);
  assert.deepEqual(
    COOKBOOK_PREVIEWS.filter((preview) => preview.emphasis).map((preview) => preview.id),
    ["stedry-vecer"],
  );
  // She has to be able to make a preview bigger, on a phone too.
  assert.match(GALLERY, /role="dialog"/);
  assert.match(GALLERY, /aria-modal="true"/);
  assert.match(GALLERY, /Zvětšit ukázku/);
  assert.match(GALLERY, /event\.key === "Escape"/);
  assert.match(GALLERY, /aria-label="Zavřít ukázku"/);
  assert.equal(COOKBOOK_PREVIEW_SECTION.heading, "Takhle se ti podle ní bude vařit");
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
  const forbidden: [RegExp, string][] = [
    [/zhubn|hubnut|úbytek|kil(o|a|ech)\b/i, "weight-loss promise"],
    [/kalori|kcal|kJ\b|makro/i, "calorie or macro figures"],
    [/recenze|hodnocení zákazn|★|zákaznic(e|ké) ohlas/i, "customer reviews"],
    [/původní cena|místo \d+ Kč|\b(sleva|zlevněn)/i, "struck-through or discounted price"],
    [/pouze do|jen do \d|poslední šance|akce končí|odpočet|zbývá/i, "time-limited offer"],
    [/za \d+ minut|do deseti minut|za 10 minut/i, "ready-in-X-minutes claim"],
    [/sněž|snih|třpyt|glitter/i, "snow or glitter decoration"],
  ];
  for (const [pattern, what] of forbidden) {
    assert.ok(!pattern.test(code(COPY)), `the copy must not contain a ${what}`);
  }
  // Delivery is described only where a real purchase flow confirms it; with
  // no checkout configured yet, the page promises no delivery time at all.
  assert.ok(
    !/obratem|ihned po zaplacení|do \d+ (minut|hodin)|na e-mail do/i.test(code(COPY)),
    "no delivery promise",
  );
});
