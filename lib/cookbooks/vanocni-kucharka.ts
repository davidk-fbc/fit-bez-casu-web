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
 * Rewritten after reading four Czech Christmas-cookbook funnels end to end
 * (nebeskysladke.cz, marsalkovo.cz, shop.catandcook.cz, udrzitelnehubnuti.cz).
 * The two long-form ones both run the same shape: a feeling on the first
 * screen, then proof, then what exactly you get for the price, then the
 * objections, then one more ask. The short e-shop ones give you a cart and
 * nothing to decide with. So this page is long on purpose - but every block
 * carries something new, and nothing in it is a mood sentence.
 *
 * Three things they all do, and we now do too: they name the actual pieces
 * of cukroví instead of selling a count, they answer "I can google a recipe"
 * head on, and they put the price next to the button rather than in a block
 * of its own. One thing none of them does: let you read a whole real page of
 * the book before you pay. That is our strongest argument, so the previews
 * come straight after the first screen and the two sections after them are
 * built on what she can check in those previews herself.
 *
 * EVERY CLAIM BELOW IS CHECKABLE. The anatomy of a recipe, the times, the
 * gram amounts, the three courses of the carp menu and the four groups of
 * the shopping list are all read off the three preview pages in
 * /public/images/kucharky/vanocni-kucharka. Nothing here describes a page
 * of the cookbook that the visitor cannot see for herself.
 *
 * What this file deliberately does NOT contain: weight-loss promises,
 * calorie counts, customer reviews, a struck-through price, a deadline, a
 * money-back guarantee nobody agreed to, or any "ready in ten minutes"
 * claim - all four of those funnels use at least one of them, and none of it
 * is true of us. The page's test asserts their absence.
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

/**
 * The real answer to "a recipe is free on the internet", written as a
 * section rather than a slogan. Each of the four points is visible in the
 * previews right above it, so she can verify the whole section in ten
 * seconds without taking our word for anything.
 */
export const COOKBOOK_ANATOMY = {
  heading: "Jak je napsaný každý recept",
  text:
    "Ukázky nahoře nejsou tři vybrané strany navíc. Takhle vypadá v kuchařce každý recept – a přesně v tomhle se liší od receptu, který si najdeš mezi deseti reklamami.",
  items: [
    {
      id: "kategorie",
      title: "Víš, kde v kuchařce jsi",
      text:
        "V záhlaví strany je kategorie – pečené cukroví, štědrovečerní večeře, nealkoholické nápoje. V patičce odkaz zpátky na obsah, takže se v 49 stranách neztratíš.",
    },
    {
      id: "casy",
      title: "Časy dopředu, ne až v půlce postupu",
      text:
        "Příprava, tepelná úprava, čas navíc a obtížnost. Čas navíc je ten, který tě zaskočí: u rohlíčků těsto přes noc, u punče půl hodiny táhnutí s kořením.",
    },
    {
      id: "suroviny",
      title: "Suroviny v gramech",
      text:
        "300 g mouky, 200 g másla, 1 žloutek. Žádná „hrst“ a „špetka“, takže podle seznamu rovnou nakoupíš a nemusíš nic odhadovat.",
    },
    {
      id: "postup",
      title: "Postup po číslovaných krocích",
      text:
        "Ne jeden dlouhý odstavec. Když tě od linky odvolají a vrátíš se po půl hodině, poznáš, u kterého kroku jsi skončila.",
    },
  ],
} as const;

/**
 * The ask that goes directly under the gallery.
 *
 * Direct-response reason: she has just read a whole page of the book, which
 * is the highest point of interest on the page, and until now the next buy
 * button was four sections and some 4 000 px away. The line gives a reason
 * to decide today without inventing one - the "čas navíc" row is printed on
 * every recipe page she just looked at, so the earlier she picks, the more
 * of them fit before Christmas. No countdown, no deadline, no scarcity.
 */
export const COOKBOOK_AFTER_PREVIEW = {
  text:
    "Vybrat si můžeš hned teď. U každého receptu je i čas navíc – těsto přes noc nebo odležení –, takže čím dřív si vybereš, tím víc toho do Vánoc stihneš.",
} as const;

export const COOKBOOK_CONTENTS_HEADING = "Co si letos připravíš?";

/** Factual, countable, and deliberately not on the first screen. */
export const COOKBOOK_NUMBERS = [
  { value: "49", label: "stran v PDF" },
  { value: "40", label: "receptů" },
  { value: "22", label: "druhů cukroví" },
  { value: "3", label: "štědrovečerní menu" },
  { value: "8", label: "vánočních nápojů" },
] as const;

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

/**
 * The menu half of the book, opened up. Everything here is on the preview
 * page of "Štědrý večer s kaprem" that is two sections above, including the
 * four groups the shopping list is sorted into.
 */
export const COOKBOOK_MENU_SECTION = {
  heading: "Štědrý večer nakoupíš na jeden nákup",
  text:
    "Každé ze tří menu je celá večeře pro čtyři osoby a patří k němu jeden nákupní seznam. Není to výpis surovin pod každým receptem zvlášť – je to jeden seznam na celý večer, rozdělený podle toho, kde co v obchodě najdeš.",
  menuTitle: "Štědrý večer s kaprem",
  courses: [
    "Rybí polévka s kaprem a krutony",
    "Pečený kapr s petrželovou gremolatou",
    "Bramborový salát s jogurtem a jablky",
  ],
  menuNote:
    "Druhé menu stojí na kuřecích řízcích v kukuřičných lupíncích, třetí je netradiční tříchodová večeře s treskou a krevetami.",
  listTitle: "Nákup pro 4 osoby",
  listGroups: [
    "Ryby a vývar",
    "Zelenina, ovoce a bylinky",
    "Mléčné výrobky a vejce",
    "Ze spíže",
  ],
  listNote: "Celý seznam i s gramážemi si můžeš přečíst v ukázce výš.",
} as const;

/**
 * Who it is for, and who should not buy it. The second column is the point:
 * the one competitor selling Christmas cukroví to the same kind of visitor
 * does it through the fear of putting on weight over the holidays, and we
 * are not doing that - so it is better said out loud than left to be
 * assumed. It also saves refunds we would otherwise deserve.
 */
export const COOKBOOK_AUDIENCE = {
  heading: "Pro koho kuchařka je",
  forTitle: "Sedne ti, když",
  forItems: [
    "máš Vánoce spojené s jídlem a těšíš se na ně,",
    "chceš letos upéct i něco jiného než rohlíčky a linecké,",
    "nechceš strávit celý advent u trouby a potřebuješ vědět, co tě u kterého receptu čeká,",
    "vaříš Štědrý večer pro čtyři a nechceš nad nákupem dlouho přemýšlet.",
  ],
  againstTitle: "Nekupuj ji, když",
  againstItems: [
    "hledáš plán, jak přes svátky zhubnout – tohle je kuchařka, ne hubnoucí program,",
    "chceš tištěnou knihu; kuchařka je v PDF a vytisknout si můžeš jednotlivé strany,",
    "pečeš každý rok stejné dva druhy a jsi s nimi spokojená.",
  ],
} as const;

export const COOKBOOK_AUTHORS = {
  heading: "Kdo kuchařku psal",
  paragraphs: [
    "Jsme Klára a David. Fit bez času děláme pro ženy, které toho mají přes den dost – a Vánoce k tomu patří stejně jako zbytek roku.",
    "Kuchařku jsme sestavili tak, aby se podle ní dalo vařit i ve svátečním shonu: suroviny z běžného obchodu, postupy bez cukrářského vybavení a u každého receptu dopředu vidíš, kolik času si na něj máš nechat.",
  ],
  photoAlt: "Klára a David z Fit bez času",
} as const;

export const COOKBOOK_FAQ_HEADING = "Časté otázky";

/**
 * The first question is the objection every one of the four funnels we
 * looked at answers somewhere: a recipe is free, so why pay. It is answered
 * only with things she can check herself in the preview above - no "saves
 * you hours" claims. The question about losing weight is here for the same
 * reason the second column of COOKBOOK_AUDIENCE is: we sell this as a
 * cookbook, and anybody who came for something else should find out now.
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
    question: "Zvládnu to, když mám na pečení jen víkend?",
    answer:
      "U každého receptu vidíš dopředu přípravu, tepelnou úpravu, čas navíc i obtížnost, takže si vybereš podle toho, kolik času zrovna máš. Nepečené druhy zvládneš úplně bez trouby.",
  },
  {
    question: "Zvládnu recepty, i když moc nepeču?",
    answer:
      "U každého receptu najdeš suroviny, číslovaný postup, obtížnost a přehled časů. Můžeš začít třeba nepečenými kuličkami a na vánočku si vyhradit víc času.",
  },
  {
    question: "Je to kuchařka na hubnutí?",
    answer:
      "Není, a tak ji ani neprodáváme. Je to vánoční kuchařka. Recepty píšeme po svém – bramborový salát je s řeckým jogurtem a jablky, rohlíčky z celozrnné špaldové mouky –, ale žádný plán ani jídelníček v ní nehledej.",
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

/**
 * The last thing before the last button: what exactly is being bought, in
 * one list. Both long funnels we read put this block immediately above the
 * order form, and it is the one place on the page where repeating the
 * contents is useful rather than padding.
 */
export const COOKBOOK_CLOSING = {
  heading: "Vyber si letošní cukroví i štědrovečerní menu",
  text:
    "Vánoční kuchařka Fit bez času od Kláry a Davida. Tohle dostaneš, hned jak si ji koupíš:",
  items: [
    "40 receptů na 49 stranách v PDF",
    "22 druhů pečeného i nepečeného cukroví",
    "tvarohovou vánočku s obrazovým postupem pletení",
    "3 štědrovečerní menu pro čtyři, ke každému nákupní seznam",
    "8 vánočních nápojů, s alkoholem i bez",
  ],
  // Somewhere to go other than away. The last button is the end of the
  // page, and a visitor who is still deciding has nothing to click but the
  // back button - so she is sent back to the one thing that decides it.
  undecided: "Ještě váháš?",
} as const;

// One brand mention only - the product's own name already carries it, so no
// "| Fit bez času" suffix on top (the homepage test guards the same rule).
export const COOKBOOK_PAGE_TITLE = "Vánoční kuchařka Fit bez času: cukroví a štědrovečerní menu";
export const COOKBOOK_PAGE_DESCRIPTION =
  "22 druhů vánočního cukroví, domácí vánočka, 3 štědrovečerní menu pro čtyři s nákupním seznamem a 8 svátečních nápojů. Kuchařka v PDF za 197 Kč.";
