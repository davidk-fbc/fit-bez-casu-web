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
 * THE OFFER IS THREE PDFs, AND THE NUMBERS ARE ADDED UP ONCE
 * ---------------------------------------------------------
 * Since the paid campaigns started the price buys the cookbook and two
 * bonuses. The counting rule is absolute and the test enforces it: the
 * bonus recipes are already inside 52 receptů and 34 druhů cukroví, so
 * nothing on this page may ever say "52 receptů + 2 bonusy". Where a number
 * describes only the main cookbook (22 druhů, 40 receptů, 49 stran), the
 * block it sits in says so.
 *
 *   hlavní kuchařka   49 stran, 40 receptů, 22 druhů cukroví
 *   bonus 1           27 stran, 12 druhů cukroví bez mouky
 *   bonus 2            3 strany, 13 rad
 *   dohromady         79 stran, 52 receptů, 34 druhů cukroví, 13 rad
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

/** 197 Kč for all three PDFs. Used in the buttons and in schema.org. */
export const COOKBOOK_PRICE_AMOUNT = 197;
export const COOKBOOK_PRICE_CURRENCY = "CZK";

/**
 * The product's own name. The first screen now leads with a benefit
 * headline rather than the title, so the name lives here and is used where
 * a name is what is needed: schema.org, the share preview, the badge above
 * the headline.
 */
export const COOKBOOK_PRODUCT_NAME = "Vánoční kuchařka Fit bez času";

/**
 * The one purchase label, reused by every buy button. They differ in where
 * they sit (and therefore in what they report to GTM), never in what they
 * promise. The price lives here, in the button - the page carries no price
 * block of its own except the summary over the bonuses, where the whole
 * offer is being added up.
 */
export const COOKBOOK_BUY_LABEL = "Chci kuchařku i oba bonusy za 197 Kč";

/** Anchors the page links to, and usable deep links for the ads. */
export const COOKBOOK_PREVIEW_ANCHOR = "ukazka";
export const COOKBOOK_BONUSES_ANCHOR = "bonusy";

/**
 * The first screen, written for cold traffic from Facebook and Instagram:
 * what she gets, what it does for her, and why now - above the fold.
 *
 * The headline is the result, not the product; the badge above it carries
 * the product name and the fact that the bonuses are included, which is the
 * single strongest thing the offer has to say. The three benefit lines are
 * deliberately the only list on this screen - the countable facts live
 * halfway down the page, where counting is useful rather than noise.
 */
export const COOKBOOK_HERO = {
  eyebrow: "Vánoční kuchařka + 2 bonusy v ceně",
  title: "Upeč si Vánoce, na které se bude těšit celá rodina.",
  promise:
    "34 druhů vánočního cukroví včetně bonusu, domácí vánočka, štědrovečerní menu i sváteční nápoje.",
  intro:
    "Přehledné recepty, díky kterým strávíš méně času hledáním a víc ho zbude na to, co máš na Vánocích ráda.",
  benefits: [
    "Vyber si z 34 druhů cukroví, od oblíbené klasiky po nové chutě.",
    "Naplánuj si pečení podle času, který opravdu máš.",
    "Měj všechny recepty i praktické rady přehledně na jednom místě.",
  ],
  previewLinkLabel: "Prolistovat ukázku",
  formatNote: "3 PDF dokumenty · 79 stran · Ihned v e-mailu",
} as const;

export const COOKBOOK_PREVIEW_SECTION = {
  heading: "Prolistuj si kuchařku dřív, než ji koupíš",
  text:
    "Otevři si ukázku vanilkových rohlíčků, štědrovečerního menu s kaprem nebo horkého jablečného punče s pomerančem.",
  zoomHint: "Klepnutím náhled zvětšíš.",
} as const;

/**
 * The two bonuses, directly after the previews of the main cookbook.
 *
 * They sit there because that is the moment the offer is worth the most:
 * she has just read a real page of the book and decided it is good, and the
 * next thing she learns is that she gets two more PDFs for the same money.
 * Each one is sold the way the cookbook is - what it lets her do, not what
 * it contains - and each ends on the picture she is meant to keep.
 *
 * `cover` is the id in lib/cookbooks/assets.ts. Until that file is really in
 * /public the card renders as text only: no stand-in cover art is ever
 * drawn for a product, which is the same rule the main cover follows.
 */
export const COOKBOOK_BONUSES = {
  heading: "Aby tě letošní vánoční pečení ještě víc bavilo, dostaneš i dva bonusy",
  text:
    "Nechtěli jsme ti dát jen další recepty. Chtěli jsme ti usnadnit celé vánoční pečení od výběru cukroví až po poslední ozdobený kousek. Proto jsme ke kuchařce připravili ještě dva praktické bonusy, které dostaneš v ceně.",
  benefitsTitle: "Co ti bonus přinese",
  items: [
    {
      id: "bez-mouky",
      cover: "bonusBezMouky",
      badge: "Bonus 1 · v ceně kuchařky",
      heading: "Překvap rodinu cukrovím, které letos ještě neochutnala",
      productName: "Vánoční cukroví bez mouky",
      subtitle: "12 dalších druhů cukroví na 27 stranách",
      paragraphs: [
        "Vanilkové rohlíčky a linecké mají na vánočním stole své místo. Co kdybys ale letos přidala i něco, co rodina ještě nezná?",
        "Vyzkoušej mandlové křupinky s pomerančem, mátové pusinky nebo čokoládové medailonky s pistáciemi a brusinkami.",
        "Všech 12 receptů připravíš bez mouky. Na svátečním tácu tak můžeš nabídnout i něco nového.",
      ],
      benefits: [
        // 23. 12. 2026: odrážka "Potěšíš rodinu i návštěvy novými chutěmi."
        // je pryč - totéž říká odstavec nad ní i závěrečná věta pod ní.
        "Rozšíříš svůj repertoár vánočního cukroví.",
        "Vybereš si recept podle chuti, obtížnosti a času.",
        "Díky podrobným postupům nebudeš muset složitě přemýšlet, jak začít.",
        "Některé druhy připravíš, i když máš troubu právě plnou.",
      ],
      closing: "Představ si plný tác domácího cukroví, ze kterého si každý najde svého favorita.",
    },
    {
      id: "13-rad",
      cover: "bonusRady",
      badge: "Bonus 2 · v ceně kuchařky",
      heading: "Méně zbytečných chyb. Více radosti z pečení",
      productName: "13 rad, než začneš péct vánoční cukroví",
      subtitle: "Praktický tahák, který můžeš mít přímo na kuchyňské lince",
      paragraphs: [
        "Kolik těsta dát do formičky? Kdy namáčet cukroví do čokolády? Jak si zorganizovat práci, abys nemusela pořád něco hledat nebo napravovat?",
        "Právě tyhle drobnosti často rozhodují o tom, jestli si pečení užiješ, nebo nad ním ztratíš celé odpoledne.",
        "Proto jsme pro tebe připravili 13 praktických rad, které využiješ od prvního nákupu až po zdobení posledního kousku cukroví.",
      ],
      benefits: [
        "Lépe si zorganizuješ nákup a přípravu surovin.",
        "Můžeš předejít některým běžným chybám při pečení.",
        "Usnadníš si práci s formičkami, plněním a zdobením.",
        // 23. 12. 2026: "Praktické rady budeš mít kdykoliv po ruce." je
        // pryč - závěrečná věta o taháku na lince říká totéž konkrétněji.
        "Při pečení se budeš cítit jistější, i když některé druhy připravuješ poprvé.",
      ],
      closing:
        "Tahák si jednoduše vytiskni, polož na kuchyňskou linku a mrkni do něj pokaždé, když si nebudeš jistá.",
    },
  ],
} as const;

/*
 * Pruh "Letos máš inspiraci na celé Vánoce" se čtyřmi čísly (34/52/13/79)
 * byl tady a 23. 12. 2026 byl odstraněn: závěrečná nabídka říká totéž,
 * a od úpravy z téhož dne dokonce týmiž zvýrazněnými čísly.
 *
 * PRAVIDLO POČÍTÁNÍ ale nezmizelo s ním. Recepty z bonusů jsou už uvnitř
 * 52 a 34, takže se k těm číslům nikdy nesmí přičítat ještě jednou. Rozpis
 * "22 + 12 = 34" dnes stránka říká v odpovědi "Kolik receptů na cukroví
 * celkem dostanu?" a hlídá to KUCHARKA 23.
 */

/**
 * The real answer to "a recipe is free on the internet", written as a
 * section rather than a slogan. Three points, each one read straight off
 * the vanilkové rohlíčky page in the gallery above it - the dough resting
 * overnight, the three gram amounts, the numbered steps - so she can check
 * the whole section in ten seconds without taking our word for anything.
 * Each point now says what it saves her, because a fact on a sales page
 * that is not tied to her afternoon is just a feature.
 */
export const COOKBOOK_ANATOMY = {
  heading: "Jak je napsaný každý recept",
  items: [
    {
      id: "casy",
      title: "Časy znáš předem",
      text:
        "Dopředu víš, co zvládneš během jednoho odpoledne a co je potřeba připravit už večer. U vanilkových rohlíčků hned vidíš, že těsto musí přes noc do lednice. Pečení si pak rozvrhneš mezi ostatní vánoční povinnosti.",
    },
    {
      id: "suroviny",
      title: "Víš, kolik čeho potřebuješ",
      text:
        "Na vanilkové rohlíčky si připravíš 300 g celozrnné špaldové mouky, 100 g mletých vlašských ořechů a 200 g másla. Nemusíš odhadovat ani uprostřed pečení dobíhat do obchodu.",
    },
    {
      id: "postup",
      title: "Postup máš krok za krokem",
      text:
        "V receptu se neztratíš. Číslované kroky tě provedou přípravou a snadno se k nim vrátíš, i když musíš od těsta na chvíli odběhnout.",
    },
  ],
} as const;

/**
 * The ask that goes directly under the gallery.
 *
 * Direct-response reason: she has just read a whole page of the book, which
 * is the highest point of interest on the page, and until now the next buy
 * button was four sections and some 4 000 px away. The line gives a reason
 * to plan rather than an invented deadline: every recipe page she has just
 * read prints the time the dough needs on top of the baking itself, so
 * picking early is simply how more of them fit before Christmas. No
 * countdown, no deadline, no scarcity.
 */
export const COOKBOOK_AFTER_PREVIEW = {
  text:
    "U každého receptu najdeš také čas potřebný na odležení těsta nebo další přípravu. Snadno si tak naplánuješ pečení a do Vánoc všechno lépe stihneš.",
} as const;

export const COOKBOOK_CONTENTS_HEADING = "Co si letos připravíš z hlavní kuchařky?";

/**
 * Factual, countable, and deliberately not on the first screen. These are
 * the main cookbook's own numbers - the labels say so, because the page
 * also carries the figure for all three PDFs together and the two must
 * never be read as one.
 */
export const COOKBOOK_NUMBERS = [
  { value: "49", label: "stran hlavní kuchařky" },
  { value: "40", label: "receptů v kuchařce" },
  { value: "22", label: "druhů cukroví" },
  { value: "3", label: "štědrovečerní menu" },
  { value: "8", label: "vánočních nápojů" },
] as const;

/**
 * The four parts of the main cookbook. `weight` drives the layout, not
 * decoration: cukroví and the štědrovečerní menu are the two halves people
 * buy this for, so they get the wide cards, and vánočka and the drinks sit
 * beside them as what comes with it. Each text now opens with what she gets
 * out of it and only then names the dishes - the names are the proof, not
 * the pitch.
 */
export const COOKBOOK_CONTENTS = [
  {
    id: "cukrovi",
    weight: "major",
    title: "22 druhů pečeného i nepečeného cukroví",
    text:
      "Vyber si cukroví podle chuti i podle času, ať už chceš strávit odpoledne pečením, nebo připravit něco dobrého bez zapínání trouby. Najdeš tu vanilkové rohlíčky, linecké a medové perníčky, vosí hnízda, fíkové kuličky v kokosu i čokoládové kostky s perníkovým kořením.",
  },
  {
    id: "vanocka",
    weight: "minor",
    title: "Domácí tvarohová vánočka",
    text:
      "Představ si vánoční ráno, kdy si celá rodina pochutnává na čerstvé domácí vánočce. Upleteš ji podle obrázkového postupu krok za krokem.",
  },
  {
    id: "menu",
    weight: "major",
    title: "3 štědrovečerní menu pro čtyři",
    text:
      "Nemusíš vymýšlet, co na Štědrý den uvaříš, ani skládat nákupní seznam. Vyber si jedno ze tří menu: kapra s bramborovým salátem, kuřecí řízky v kukuřičných lupíncích nebo tříchodovou večeři s treskou a krevetami. U každého najdeš recepty i suroviny pro čtyři osoby.",
  },
  {
    id: "napoje",
    weight: "minor",
    title: "8 vánočních nápojů",
    text:
      "Vychutnej si chvíli klidu s domácím vaječňákem, svařeným vínem, horkým jablečným punčem nebo nealkoholickým glöggem s mandlemi a rozinkami.",
  },
] as const;

/**
 * The menu half of the book, opened up. Everything here is on the preview
 * page of "Štědrý večer s kaprem", including the four groups the shopping
 * list is sorted into.
 */
export const COOKBOOK_MENU_SECTION = {
  heading: "Jeden nákupní seznam na celou štědrovečerní večeři",
  text:
    "U každého menu hned víš, co všechno nakoupit pro čtyři osoby. Seznam je rozdělený podle toho, kde suroviny v obchodě najdeš.",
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
 * Who it is for. Schváleno 23. 12. 2026: druhá karta "Nekupuj ji, když"
 * je pryč, sekce stojí na pozitivních argumentech.
 *
 * Obě věci, které ta karta říkala nahlas, se tím neztratily - čte je dál
 * každý, kdo dojde k častým otázkám: že tohle není hubnoucí program
 * (odpověď "Je to kuchařka na hubnutí?") a že jde o PDF, ne o tištěnou
 * knihu (odpověď "V jaké podobě kuchařku dostanu?"). KUCHARKA 19 to hlídá
 * tam, kde to teď stojí, takže ani jedno nemůže zmizet potichu.
 */
export const COOKBOOK_AUDIENCE = {
  heading: "Pro koho kuchařka je",
  forTitle: "Kuchařku si oblíbíš, pokud",
  forItems: [
    "chceš letos potěšit rodinu domácím cukrovím,",
    "ráda zkoušíš nové recepty, ale nechceš je hodiny hledat,",
    "chceš vedle oblíbené klasiky připravit i něco netradičního,",
    "potřebuješ si pečení rozvrhnout podle svého času,",
    "chceš vyzkoušet také cukroví bez mouky,",
    "oceníš praktické rady a přehledné postupy,",
    "chceš si užít vánoční přípravy bez zbytečného chaosu.",
  ],
} as const;

/** Schválené znění z 23. 12. 2026, podepsané. */
export const COOKBOOK_AUTHORS = {
  heading: "Kdo stojí za vánoční kuchařkou?",
  paragraphs: [
    "Jsme Klára a David, zakladatelé Fit bez času.",
    "Věříme, že dobré jídlo, zdravý životní styl a radost ze společných chvil patří k sobě. A o Vánocích to platí dvojnásob.",
    "Proto jsme vytvořili kuchařku plnou oblíbených vánočních klasik i nových chutí, které zvládneš připravit z běžně dostupných surovin.",
    "Chceme, aby sis Vánoce užila nejen u svátečního stolu, ale i při samotných přípravách.",
  ],
  signatureLead: "Krásné a pohodové Vánoce ti přejí",
  signature: "Klára a David 💜",
  photoAlt: "Klára a David z Fit bez času",
} as const;

export const COOKBOOK_FAQ_HEADING = "Časté otázky";

/**
 * The bonuses come first: they are the newest part of the offer and the
 * thing an ad promised her, so "do I really get both?" and "how many
 * recipes is that in total?" are answered before anything else - and the
 * second answer is where the 22 + 12 = 34 sum is spelled out again.
 *
 * Then the objection every one of the four funnels we looked at answers
 * somewhere: a recipe is free, so why pay. It is answered only with things
 * she can check herself in the preview above - no "saves you hours" claims.
 * The question about losing weight is here for the same reason the second
 * column of COOKBOOK_AUDIENCE is: we sell this as a cookbook, and anybody
 * who came for something else should find out now.
 */
export const COOKBOOK_FAQ = [
  {
    question: "Dostanu oba bonusy v ceně?",
    answer:
      "Ano. Za 197 Kč získáš hlavní Vánoční kuchařku, 12 dalších receptů na cukroví bez mouky a praktický tahák s 13 radami pro vánoční pečení.",
  },
  {
    question: "Kolik receptů na cukroví celkem dostanu?",
    answer:
      "V hlavní kuchařce najdeš 22 druhů pečeného i nepečeného cukroví. V bonusu přibude dalších 12 druhů bez mouky. Celkem tedy 34 druhů vánočního cukroví.",
  },
  {
    question: "Jsou všechny recepty bez mouky?",
    answer:
      "Ne. Bez mouky je všech 12 receptů ze samostatného bonusu. Hlavní kuchařka s moukou počítá, vanilkové rohlíčky jsou v ní například z celozrnné špaldové mouky.",
  },
  {
    question: "Proč kupovat kuchařku, když jsou recepty na internetu zdarma?",
    answer:
      "Neplatíš jen za samotné recepty. Dostaneš celou vánoční inspiraci pohromadě: rozepsané postupy, časy přípravy, nákupní seznamy ke štědrovečerním menu a dva praktické bonusy. Místo hledání a porovnávání receptů se můžeš rovnou pustit do příprav. Jak recepty vypadají, si můžeš prohlédnout v ukázkách výš.",
  },
  {
    question: "Kdy kuchařku a bonusy dostanu?",
    answer:
      "Všechny tři PDF dokumenty ti dorazí e-mailem ihned po zaplacení.",
  },
  {
    question: "V jaké podobě kuchařku dostanu?",
    answer:
      "Jsou to tři elektronické dokumenty ve formátu PDF. Otevřeš je na telefonu, tabletu i počítači. Vytisknout si můžeš i jednotlivé stránky, třeba tahák s radami.",
  },
  {
    question: "Můžu recepty využít i příští rok?",
    answer:
      "Ano. Kuchařku i bonusy si můžeš uložit do telefonu, tabletu nebo počítače a vracet se k nim každé další Vánoce.",
  },
  {
    question: "Zvládnu to, když mám na pečení jen víkend?",
    answer:
      "U každého receptu dopředu vidíš čas přípravy, tepelné úpravy i čas navíc a k tomu obtížnost. Vybereš si tak podle toho, kolik času zrovna máš. Nepečené druhy zvládneš úplně bez trouby.",
  },
  {
    question: "Zvládnu recepty, i když moc nepeču?",
    answer:
      "Věříme, že ano. U receptů najdeš suroviny, číslovaný postup, obtížnost i přehled časů. Začít můžeš třeba nepečenými kuličkami a na vánočku si nechat víc času. V bonusu máš navíc 13 rad, které ti pečení usnadní.",
  },
  {
    question: "Je to kuchařka na hubnutí?",
    // Schválené znění z 23. 12. 2026. Odmítnutí stojí až na konci, ale
    // stojí tam natvrdo - a od chvíle, co zmizela karta "Nekupuj ji,
    // když", je tahle odpověď jediné místo, kde to na stránce zazní.
    answer:
      "Kuchařku jsme vytvořili především pro radost z vánočního vaření a pečení. Najdeš v ní tradiční i odlehčené varianty oblíbených receptů, které si můžeš vychutnat společně s celou rodinou. Nejedná se o hubnoucí program ani redukční jídelníček.",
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
 * three groups - the cookbook and the two bonuses, each named - and then
 * the sum underneath, so the figure she takes away is the whole offer. Both
 * long funnels we read put this block immediately above the order form, and
 * it is the one place on the page where repeating the contents is useful
 * rather than padding.
 */
export const COOKBOOK_CLOSING = {
  heading: "Letos si Vánoce opravdu vychutnej",
  text:
    "Méně hledání receptů. Více vůně čerstvého cukroví, domácí pohody a společných chvil.",
  groups: [
    {
      id: "kucharka",
      title: "Vánoční kuchařka",
      items: [
        "40 vánočních receptů",
        "22 druhů cukroví",
        "domácí tvarohová vánočka",
        "3 štědrovečerní menu pro čtyři",
        "8 vánočních nápojů",
        "podrobné postupy a nákupní seznamy k menu",
      ],
    },
    {
      id: "bonus-1",
      title: "Bonus 1",
      items: ["12 dalších druhů vánočního cukroví bez mouky"],
    },
    {
      id: "bonus-2",
      title: "Bonus 2",
      items: ["13 praktických rad pro vánoční pečení"],
    },
  ],
  // Tři čísla, která si má odnést, vytažená ze souhrnné věty do vlastních
  // dlaždic (23. 12. 2026). Jsou to součty za všechny tři dokumenty, ne za
  // hlavní kuchařku - proto to říkají i popisky.
  highlights: [
    { value: "52", label: "receptů včetně bonusu" },
    { value: "34", label: "druhů cukroví" },
    { value: "79", label: "stran inspirace a rad" },
  ],
  price: "197 Kč",
  formatNote: "Jednorázová platba · 3 PDF dokumenty · Ihned po zaplacení",
  // Somewhere to go other than away. The last button is the end of the
  // page, and a visitor who is still deciding has nothing to click but the
  // back button - so she is sent back to the one thing that decides it.
  undecided: "Ještě váháš?",
} as const;

// One brand mention only - the product's own name already carries it, so no
// "| Fit bez času" suffix on top (the homepage test guards the same rule).
export const COOKBOOK_PAGE_TITLE = "Vánoční kuchařka Fit bez času + 2 bonusy v ceně";
export const COOKBOOK_PAGE_DESCRIPTION =
  "34 druhů vánočního cukroví včetně bonusu, domácí vánočka, 3 štědrovečerní menu pro čtyři a 8 svátečních nápojů. 3 PDF, 79 stran a 52 receptů za 197 Kč.";
