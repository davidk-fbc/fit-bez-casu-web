/**
 * Vánoční kuchařka Fit bez času - the sales copy for
 * /kucharky/vanocni-kucharka, kept out of the page component for the same
 * reason lib/support-offer-copy.ts and lib/free-lead-magnets.ts exist: the
 * copy is reviewed as text, and a page that hardcodes it drifts from what
 * was approved (see lib/hero-copy.test.ts for how that already happened
 * once on this site). Every string below is the live wording - edit it
 * here, never in the page.
 *
 * WHY THE COPY READS THE WAY IT DOES
 * ----------------------------------
 * Rewritten after looking at four Czech Christmas-cookbook funnels
 * (nebeskysladke.cz, marsalkovo.cz, shop.catandcook.cz, udrzitelnehubnuti.cz).
 * Three things they all do, and we now do too: they name the actual pieces
 * of cukroví instead of selling a count, they answer "I can google a recipe"
 * head on, and they put the price next to the button rather than in a block
 * of its own. One thing none of them does: let you read a whole real page of
 * the book before you pay. That is our strongest argument, so the previews
 * come straight after the first screen and the copy points at them.
 *
 * What this file deliberately does NOT contain: weight-loss promises,
 * calorie counts, customer reviews, a struck-through price, a deadline, or
 * any "ready in ten minutes" claim - all four of those funnels use at least
 * one of them, and none of it is true of us. The page's test asserts their
 * absence.
 */

/** 197 Kč for the PDF. Used in the buttons and in schema.org. */
export const COOKBOOK_PRICE_AMOUNT = 197;
export const COOKBOOK_PRICE_CURRENCY = "CZK";

/**
 * The one purchase label, reused by every buy button. They differ in where
 * they sit (and therefore in what they report to GTM), never in what they
 * promise. The price lives here, in the button - the page carries no price
 * block of its own.
 */
export const COOKBOOK_BUY_LABEL = "Koupit kuchařku za 197 Kč";

/** Anchor the hero's secondary link scrolls to, and a usable deep link. */
export const COOKBOOK_PREVIEW_ANCHOR = "ukazka";

export const COOKBOOK_HERO = {
  title: "Vánoční kuchařka Fit bez času",
  // Works for somebody who has never heard of us: everybody knows what a
  // tác of vanilkové rohlíčky is, and the question is about choosing, which
  // is exactly what the book is for.
  promise: "Co letos přidáš na tác k vanilkovým rohlíčkům?",
  intro:
    "Fíkové kuličky v kokosu, čokoládové kostky s perníkovým kořením nebo medové perníčky. Vybereš si z 22 druhů cukroví a upečeš k nim i domácí vánočku.",
  previewLinkLabel: "Prolistovat ukázku",
  formatNote: "Elektronická kuchařka v PDF · 49 stran · 40 receptů",
} as const;

export const COOKBOOK_PREVIEW_SECTION = {
  heading: "Prolistuj si tři strany dřív, než ji koupíš",
  text:
    "Tohle jsou celé strany z kuchařky, přesně jak je dostaneš. Otevři si kteroukoli a přečti si gramáže surovin, číslovaný postup i časy – zvlášť přípravu, pečení a odležení.",
  zoomHint: "Klepnutím náhled zvětšíš.",
} as const;

export const COOKBOOK_CONTENTS_HEADING = "Co si letos připravíš?";

/**
 * The four parts of the offer. `weight` drives the layout, not decoration:
 * cukroví and the štědrovečerní menu are the two halves people buy this
 * for, so they get the wide cards, and vánočka and the drinks sit beside
 * them as what comes with it.
 */
export const COOKBOOK_CONTENTS = [
  {
    id: "cukrovi",
    weight: "major",
    title: "22 druhů pečeného i nepečeného cukroví",
    text:
      "Vanilkové rohlíčky, linecké a medové perníčky, vosí hnízda, fíkové kuličky v kokosu nebo čokoládové kostky s perníkovým kořením. Vybereš si podle chuti i podle toho, jestli chceš zapínat troubu.",
  },
  {
    id: "vanocka",
    weight: "minor",
    title: "Domácí tvarohová vánočka",
    text:
      "Od zadělání těsta až po upečení. Pletení má vlastní obrazový postup, ke kterému se můžeš při práci vrátit.",
  },
  {
    id: "menu",
    weight: "major",
    title: "3 štědrovečerní menu pro čtyři",
    text:
      "Vyber si kapra s bramborovým salátem, kuřecí řízky v kukuřičných lupíncích nebo netradiční tříchodovou večeři s treskou a krevetami. Ke každé variantě patří společný nákupní seznam pro čtyři osoby.",
  },
  {
    id: "napoje",
    weight: "minor",
    title: "8 vánočních nápojů",
    text:
      "Od svařeného vína a domácího vaječňáku po horký jablečný punč nebo nealkoholický glögg s mandlemi a rozinkami.",
  },
] as const;

export const COOKBOOK_FAQ_HEADING = "Časté otázky";

/**
 * The first question is the objection every one of the four funnels we
 * looked at answers somewhere: a recipe is free, so why pay. It is answered
 * only with things she can check herself in the preview above - no "saves
 * you hours" claims.
 */
export const COOKBOOK_FAQ = [
  {
    question: "Recepty si přece najdu na internetu zdarma. Proč kupovat kuchařku?",
    answer:
      "Podívej se do ukázky výš – vidíš celou stranu tak, jak ji dostaneš. Suroviny máš v gramech na jednom místě, postup je rozepsaný po krocích a časy jsou zvlášť na přípravu, pečení a odležení, takže dopředu poznáš, co je potřeba udělat den předem.",
  },
  {
    question: "V jaké podobě kuchařku dostanu?",
    answer:
      "Je to elektronická kuchařka ve formátu PDF. Otevřeš ji na telefonu, tabletu i počítači. Vybrané stránky si můžeš vytisknout.",
  },
  {
    question: "Zvládnu recepty, i když moc nepeču?",
    answer:
      "U každého receptu najdeš suroviny, číslovaný postup, obtížnost a přehled časů. Můžeš začít třeba nepečenými kuličkami a na vánočku si vyhradit víc času.",
  },
  {
    question: "Jsou v kuchařce i nealkoholické nápoje?",
    answer:
      "Ano. Najdeš v ní například horký jablečný punč s pomerančem, nealkoholický glögg a jamajský sorrel z ibišku a zázvoru.",
  },
  {
    question: "Pro kolik lidí jsou připravená menu?",
    answer:
      "Všechna tři štědrovečerní menu i jejich nákupní seznamy jsou sestavené pro čtyři osoby.",
  },
] as const;

export const COOKBOOK_CLOSING = {
  heading: "Vyber si letošní cukroví i štědrovečerní menu",
  text:
    "Vánoční kuchařka Fit bez času od Kláry a Davida. 40 receptů, tři štědrovečerní menu a ke každému nákupní seznam pro čtyři.",
} as const;

// One brand mention only - the product's own name already carries it, so no
// "| Fit bez času" suffix on top (the homepage test guards the same rule).
export const COOKBOOK_PAGE_TITLE = "Vánoční kuchařka Fit bez času: cukroví a štědrovečerní menu";
export const COOKBOOK_PAGE_DESCRIPTION =
  "22 druhů vánočního cukroví, domácí vánočka, 3 štědrovečerní menu pro čtyři s nákupním seznamem a 8 svátečních nápojů. Kuchařka v PDF za 197 Kč.";
