// Run with: npx tsx --test app/objednavka/vanocni-kucharka/page.test.ts
//
// The order page is the last step of a purchase, so the things that can go
// wrong with it are expensive and all of them are invisible to a build: the
// form key pointing at another product, the embed quietly turning into a
// link somewhere else, a second buy button appearing next to the form, the
// page getting indexed, or someone adding a `purchase` event to a page where
// nothing has been bought yet. These tests check those.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import {
  CHRISTMAS_COOKBOOK_ORDER_PATH,
  COOKBOOK_PRODUCT_KEY,
  CHRISTMAS_COOKBOOK_SIMPLESHOP_FORM_KEY,
  COOKBOOK_BEGIN_CHECKOUT,
  COOKBOOK_ORDER_PAGE,
} from "../../../lib/cookbooks/order";
import { BEGIN_CHECKOUT_EVENT } from "../../../lib/analytics/checkout";
import { COOKBOOK_PRICE_AMOUNT, COOKBOOK_PRICE_CURRENCY } from "../../../lib/cookbooks/vanocni-kucharka";
import { resolveCookbookCheckout } from "../../../lib/cookbooks/checkout";
import { CHRISTMAS_COOKBOOK_CHECKOUT_URL } from "../../../lib/links";

function readSource(relativePath: string): string {
  return readFileSync(fileURLToPath(new URL(relativePath, import.meta.url)), "utf8");
}

/** Source without comments, for the assertions that scan for what must not appear. */
function code(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

const ORDER = readSource("./page.tsx");
const FORM = readSource("../../../components/cookbooks/SimpleShopForm.tsx");
const ORDER_MODULE = readSource("../../../lib/cookbooks/order.ts");
const SALES_PAGE = readSource("../../kucharky/vanocni-kucharka/page.tsx");
const SITEMAP = readSource("../../sitemap.ts");
const CHECKOUT = readSource("../../../lib/analytics/checkout.ts");

test("OBJEDNAVKA 1: the route is where every buy button says it is", () => {
  // The path is a constant, not a string repeated in three places, and the
  // folder it names is the one this test lives in.
  assert.equal(CHRISTMAS_COOKBOOK_ORDER_PATH, "/objednavka/vanocni-kucharka");
  assert.ok(existsSync(fileURLToPath(new URL("./page.tsx", import.meta.url))));
  assert.equal(CHRISTMAS_COOKBOOK_CHECKOUT_URL, CHRISTMAS_COOKBOOK_ORDER_PATH);

  // Same tab: this is a path on our own domain, so nothing about it opens a
  // new window. Checked through the resolver every buy button goes through.
  const checkout = resolveCookbookCheckout();
  assert.equal(checkout.active, true);
  assert.equal(checkout.href, CHRISTMAS_COOKBOOK_ORDER_PATH);
  assert.equal(checkout.external, false);
  assert.ok(!code(ORDER).includes("_blank"), "nothing on the order page opens a new window");
});

test("OBJEDNAVKA 2: brand, heading, product, what the price buys, form - in that order and nothing else", () => {
  // Measured inside the component, not in the file: the heading also names
  // the page in its metadata above.
  const body = ORDER.slice(ORDER.indexOf("export default function"));
  const order = [
    "logo-fbc.png",
    "COOKBOOK_ORDER_PAGE.heading",
    "COOKBOOK_ORDER_PAGE.product",
    "COOKBOOK_ORDER_PAGE.summaryItems.map",
    "COOKBOOK_ORDER_PAGE.delivery",
    "<SimpleShopForm",
  ].map((marker) => {
    const at = body.indexOf(marker);
    assert.ok(at > -1, `${marker} is missing from the order page`);
    return at;
  });
  assert.deepEqual([...order].sort((a, b) => a - b), order, "the form comes last");

  // The wording is the wording that was approved.
  assert.equal(COOKBOOK_ORDER_PAGE.heading, "Dokonči objednávku");
  assert.equal(COOKBOOK_ORDER_PAGE.product, "Vánoční kuchařka Fit bez času");

  // The offer is three PDFs while the form names one product, so the page
  // says what the price buys - the cookbook and both bonuses, each named,
  // and when they arrive. Anybody who clicked an ad promising two bonuses
  // has to see them on the page where she pays.
  assert.deepEqual(COOKBOOK_ORDER_PAGE.summaryItems, [
    "Vánoční kuchařku se 40 recepty",
    "Bonus 1: 12 dalších druhů cukroví bez mouky",
    "Bonus 2: 13 praktických rad pro vánoční pečení",
  ]);
  assert.match(COOKBOOK_ORDER_PAGE.delivery, /tři PDF/);
  assert.match(COOKBOOK_ORDER_PAGE.delivery, /ihned po zaplacení/);
  // Never "52 receptů + 2 bonusy": the 40 here is the main cookbook's own
  // count, and the bonuses are named separately rather than added to it.
  assert.ok(COOKBOOK_ORDER_PAGE.summaryItems[0].includes("40 recepty"));
  assert.ok(!COOKBOOK_ORDER_PAGE.summaryItems.some((item) => /52|34 druh/.test(item)));

  // Selling is over. No site navigation, no footer, no sales section and no
  // second buy button to click instead of filling the form in.
  for (const unwanted of [
    "Header",
    "Footer",
    "CookbookBuyButton",
    "CookbookStickyBuyBar",
    "CookbookPreviewGallery",
    "COOKBOOK_HERO",
    "COOKBOOK_CLOSING",
  ]) {
    assert.ok(!code(ORDER).includes(unwanted), `the order page must not render ${unwanted}`);
  }
  assert.ok(!/Koupit|Objednat/.test(code(ORDER)), "the only order button is the form's own");

  // One image, the small logo. A cover here would push the first field off
  // a phone screen, which is the one thing this page is for.
  assert.equal(code(ORDER).match(/<Image/g)?.length, 1);
  assert.match(ORDER, /h-9 w-9 shrink-0/);
  assert.match(ORDER, /pt-7/);

  // The price is never typed on this page. It reaches the summary heading
  // from COOKBOOK_PRICE_AMOUNT, the same constant the buy buttons and
  // schema.org read, and SimpleShop's form states it again right below.
  assert.ok(!code(ORDER).includes("197"), "the page must not type the price");
  assert.equal(COOKBOOK_ORDER_PAGE.summaryTitle, `Co získáš za ${COOKBOOK_PRICE_AMOUNT} Kč`);
  assert.ok(!code(ORDER_MODULE).includes("197"), "and neither does the copy module");
  assert.equal(COOKBOOK_PRODUCT_KEY, "vanocni-kucharka");
});

test("OBJEDNAVKA 3: the form is SimpleShop's official embed for this one product", () => {
  // Their key, as their own form URL spells it - case included, because the
  // key is case-sensitive and a wrong one takes the order for another
  // product.
  assert.equal(CHRISTMAS_COOKBOOK_SIMPLESHOP_FORM_KEY, "LrpNl");
  assert.match(ORDER_MODULE, /form\.simpleshop\.cz\/LrpNl\/buy\//);
  // Written in exactly one place and passed in from there.
  assert.ok(!code(ORDER).includes('"LrpNl"'), "the key comes from lib/cookbooks/order.ts");
  assert.ok(!code(FORM).includes("LrpNl"), "the component takes any key, hardcodes none");
  assert.match(ORDER, /formKey=\{CHRISTMAS_COOKBOOK_SIMPLESHOP_FORM_KEY\}/);

  // The three pieces of their embed: the container, their script, their call.
  assert.match(FORM, /data-SimpleShopForm=\{formKey\}/);
  assert.match(FORM, /https:\/\/form\.simpleshop\.cz\/prj\/js\/SimpleShopService\.js/);
  assert.match(FORM, /window\.sss\("createForm", formKey\)/);
  // Their createForm hashes the credit link to check it is still there, so
  // the container's markup stays verbatim - and React must not manage what
  // they insert into it.
  assert.match(FORM, /utm_source=simpleshop&utm_medium=form&utm_campaign=102306/);
  assert.match(FORM, /dangerouslySetInnerHTML=\{CONTAINER_HTML\}/);
  // Called once per mount, whichever way she got here.
  assert.match(FORM, /if \(created\.current\) return;/);
  assert.match(FORM, /onReady=\{createForm\}/);
  assert.match(FORM, /useEffect\(\(\) => \{\s*createForm\(\);/);
});

test("OBJEDNAVKA 4: it really is their form, not our copy of it and not a redirect", () => {
  // Fields of our own would collect her data outside SimpleShop and have to
  // be kept in step with the product by hand.
  for (const tag of ["<form", "<input", "<select", "<textarea"]) {
    assert.ok(!code(ORDER).includes(tag), `the order page must not build ${tag} of its own`);
    assert.ok(!code(FORM).includes(tag), `the embed must not build ${tag} of its own`);
  }
  // And it must not quietly become a link or a redirect to their page: the
  // address bar has to stay on web.fitbezcasu.cz while she fills it in.
  for (const escape of ["redirect(", "router.push", "window.location", "<Link", "<a href=\"https://form."]) {
    assert.ok(!code(ORDER).includes(escape), `the order page must not ${escape}`);
    assert.ok(!code(FORM).includes(escape), `the embed must not ${escape}`);
  }
  assert.ok(!code(FORM).includes("<iframe"), "the iframe is theirs, inserted by their script");
});

test("OBJEDNAVKA 5: opening the order page reports no purchase", () => {
  // Arriving at a form is not buying anything, and nothing here can know
  // whether she paid - that happens on SimpleShop's gateway afterwards, and
  // their own script is the single source of that event.
  for (const source of [ORDER, FORM, CHECKOUT]) {
    assert.ok(!/purchase/i.test(code(source)), "no purchase event");
  }
  // Nothing on this page is a measured CTA either: the cta_click that
  // brought her was the sales page's, and there are no buttons of ours here.
  assert.ok(!code(ORDER).includes("ctaAttrs"));
  assert.ok(!code(FORM).includes("ctaAttrs"));
});

test("OBJEDNAVKA 6: a checkout stays out of search results", () => {
  assert.match(ORDER, /robots: \{ index: false, follow: false \}/);
  // The sitemap lists its URLs one by one, so this is a check that nobody
  // added this one to it.
  assert.ok(!SITEMAP.includes("objednavka"), "the order page is not in the sitemap");
  assert.ok(!SITEMAP.includes("CHRISTMAS_COOKBOOK_ORDER_PATH"));
});

test("OBJEDNAVKA 7: the sales page sends her here and nowhere else", () => {
  // Six buy buttons and the sticky bar, all reading the same one line, and
  // not one of them linking the form's own domain.
  assert.equal(SALES_PAGE.match(/href=\{CHRISTMAS_COOKBOOK_CHECKOUT_URL\}/g)?.length, 7);
  assert.ok(!/simpleshop/i.test(SALES_PAGE), "the sales page never links the form directly");
  // The structured data's Offer has to be a full URL even though the
  // checkout is a path now.
  assert.match(SALES_PAGE, /offerUrl: absoluteUrl\(CHRISTMAS_COOKBOOK_CHECKOUT_URL\)/);
});

test("OBJEDNAVKA 8: begin_checkout says what she is ordering, once, and only once the form is really there", () => {
  // GA4's own name for this moment, so the tag maps it with no translation
  // and the funnel is the one GA4 already draws.
  assert.equal(BEGIN_CHECKOUT_EVENT, "begin_checkout");

  // The payload is built from the page's own price, never a number typed
  // again, so the report and the sales page cannot disagree.
  assert.equal(COOKBOOK_BEGIN_CHECKOUT.currency, COOKBOOK_PRICE_CURRENCY);
  assert.equal(COOKBOOK_BEGIN_CHECKOUT.currency, "CZK");
  assert.equal(COOKBOOK_BEGIN_CHECKOUT.value, COOKBOOK_PRICE_AMOUNT);
  assert.equal(COOKBOOK_BEGIN_CHECKOUT.value, 197);
  assert.equal(COOKBOOK_BEGIN_CHECKOUT.items.length, 1);
  const [item] = COOKBOOK_BEGIN_CHECKOUT.items;
  assert.equal(item.item_name, COOKBOOK_ORDER_PAGE.product);
  assert.equal(item.item_name, "Vánoční kuchařka Fit bez času");
  assert.equal(item.price, COOKBOOK_PRICE_AMOUNT);
  assert.equal(item.quantity, 1);

  // Pushed the way GA4 documents it: the previous ecommerce object cleared
  // first, then the event.
  assert.match(CHECKOUT, /push\(\{ ecommerce: null \}\)/);
  assert.match(CHECKOUT, /event: BEGIN_CHECKOUT_EVENT/);

  // Fired on SimpleShop's own "the form rendered" message, not on mount: a
  // form that failed to load must report nothing at all.
  assert.match(FORM, /"SimpleShop-setHeight"/);
  assert.match(FORM, /event\.origin !== SERVICE_ORIGIN/);
  assert.match(FORM, /data\.iframeID\.startsWith\(`\$\{formKey\}\.`\)/);
  // And exactly once per opening, however many heights they post and
  // however often this re-renders.
  assert.match(FORM, /if \(reported\.current\) return;/);
  assert.match(FORM, /reported\.current = true;\s*\n\s*pushBeginCheckout\(checkout\);/);
  assert.match(FORM, /removeEventListener\("message", handleMessage\)/);

  // The page hands over plain data, so it stays a server component.
  assert.match(ORDER, /beginCheckout=\{COOKBOOK_BEGIN_CHECKOUT\}/);
  assert.ok(!ORDER.includes('"use client"'));

  // Consent stays GTM's decision, exactly like cta_click: no gate of our
  // own, and app code never talks to the pixel directly.
  for (const source of [CHECKOUT, FORM, ORDER]) {
    assert.ok(!code(source).includes("fbq"), "the Meta Pixel is GTM's, not ours to call");
  }
  assert.ok(!code(CHECKOUT).includes("consent"), "consent is decided in GTM");
});
