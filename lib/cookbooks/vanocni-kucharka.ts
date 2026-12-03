/**
 * Vánoční kuchařka Fit bez času - the approved sales copy for
 * /kucharky/vanocni-kucharka, kept out of the page component for the same
 * reason lib/support-offer-copy.ts and lib/free-lead-magnets.ts exist: the
 * copy is reviewed as text, and a page that hardcodes it drifts from what
 * was approved (see lib/hero-copy.test.ts for how that already happened
 * once on this site). Every string below is the approved wording - edit it
 * here, never in the page.
 *
 * What this file deliberately does NOT contain: weight-loss promises,
 * calorie counts, customer reviews, a struck-through price, a deadline, or
 * any "ready in ten minutes" claim. None of that was approved, and the
 * page's test asserts their absence.
 */

/** 197 Kč, one payment, for the PDF. Used in copy, schema.org and the buttons. */
export const COOKBOOK_PRICE_AMOUNT = 197;
export const COOKBOOK_PRICE_CURRENCY = "CZK";
export const COOKBOOK_PRICE = "197 Kč";
export const COOKBOOK_PRICE_WITH_NOTE = "197 Kč · jednorázově";

/**
 * The one purchase label, reused by all three buy buttons. They differ in
 * where they sit (and therefore in what they report to GTM), never in what
 * they promise.
 */
export const COOKBOOK_BUY_LABEL = "Koupit kuchařku za 197 Kč";

/** Anchor the hero's secondary link scrolls to. */
// Shown under the buy button while there is no checkout URL yet. The page
// is public, so this is what a visitor reads - not a note to ourselves.
export const COOKBOOK_PENDING_SALE_NOTE = "Prodej připravujeme";

export const COOKBOOK_PREVIEW_ANCHOR = "ukazka";

export const COOKBOOK_HERO = {
  title: "Vánoční kuchařka Fit bez času",
  promise: "22 druhů cukroví, 3 štědrovečerní menu a plán, co připravit den předem.",
  intro:
    "Vyber si, co letos upečeš a co dáš na štědrovečerní stůl. Ke každému menu máš nákupní seznam pro čtyři a plán na 23. a 24. prosince. V kuchařce najdeš i domácí vánočku a osm svátečních nápojů.",
  previewLinkLabel: "Prolistovat ukázku",
  formatNote: "Elektronická kuchařka v PDF · 49 stran · 40 receptů",
} as const;

export const COOKBOOK_PREVIEW_SECTION = {
  heading: "Takhle se ti podle ní bude vařit",
  text:
    "U každého receptu vidíš zvlášť přípravu, tepelnou úpravu a obtížnost. Když těsto potřebuje přes noc odležet nebo má salát před podáváním vychladnout, víš to ještě před začátkem.",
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
      "Vanilkové rohlíčky, linecké a medové perníčky doplňují vosí hnízda, fíkové kuličky v kokosu i čokoládové kostky s perníkovým kořením. Můžeš si vybrat podle chuti i podle toho, kdy chceš péct.",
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
      "Vyber si kapra s bramborovým salátem, kuřecí řízky v kukuřičných lupíncích nebo netradiční tříchodovou večeři s treskou a krevetami. Ke každé variantě patří společný nákupní seznam.",
  },
  {
    id: "napoje",
    weight: "minor",
    title: "8 vánočních nápojů",
    text:
      "Od svařeného vína a domácího vaječňáku po horký jablečný punč nebo nealkoholický glögg s mandlemi a rozinkami.",
  },
] as const;

/**
 * The main argument. The two day rows are the approved paragraph's own
 * tasks, split onto the two days it names - the plan page itself is already
 * shown full-size in the previews above, so the photo is not repeated here.
 * If the wording in the final PDF's plan differs, the plan wins: change
 * these two lines to match it.
 */
export const COOKBOOK_PLAN = {
  heading: "Co můžeš udělat už 23. prosince?",
  text:
    "Třeba u menu s kaprem si den předem uvaříš brambory na salát. Na Štědrý den už víš, kdy salát promíchat a nechat odležet a kdy dát kapra do trouby. Nákup na polévku, rybu i přílohu máš pohromadě v jednom seznamu pro čtyři.",
  // Ověřeno proti plánu na straně 29 finální kuchařky (menu Štědrý večer
  // s kaprem) - stránka nese zkrácené znění, ne vymyšlené kroky.
  days: [
    {
      day: "23. prosince",
      task:
        "Uvař brambory ve slupce alespoň 12 hodin před přípravou salátu. Uvař vejce natvrdo. Brambory i vejce nech vychladnout a ulož do lednice. Připrav si rybí vývar.",
    },
    {
      day: "24. prosince",
      task:
        "Smíchej salát a nech ho alespoň hodinu v lednici. Uvař rybí polévku. Než ji podáš, dej péct kapra s gremolatou a nasucho opeč krutony. Kapr se peče asi 20 minut.",
    },
  ],
} as const;

export const COOKBOOK_FAQ_HEADING = "Časté otázky";

export const COOKBOOK_FAQ = [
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
    "Vánoční kuchařka Fit bez času od Kláry a Davida. 40 receptů, tři nákupní seznamy a plán příprav na 23. a 24. prosince.",
} as const;

// One brand mention only - the product's own name already carries it, so no
// "| Fit bez času" suffix on top (the homepage test guards the same rule).
export const COOKBOOK_PAGE_TITLE = "Vánoční kuchařka Fit bez času: cukroví a štědrovečerní menu";
export const COOKBOOK_PAGE_DESCRIPTION =
  "22 druhů vánočního cukroví, 3 štědrovečerní menu pro čtyři s nákupním seznamem a plán příprav na 23. a 24. prosince. Elektronická kuchařka v PDF za 197 Kč.";
