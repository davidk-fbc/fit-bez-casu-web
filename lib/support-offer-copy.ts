import type { OverviewCard, OverviewContent, PrivatePage, RenewalContent, ServiceDetailContent } from "@/lib/private-pages";

export const SUPPORT_OFFER_SLUG = "nabidka-podpory";
export const PERSONAL_DIET_REVIEW_SLUG = "nabidka-podpory/osobni-rozbor-jidelnicku";
export const FOUR_WEEK_SUPPORT_SLUG = "nabidka-podpory/emailova-konzultace";
export const FOUR_WEEK_RENEWAL_SLUG = "nabidka-podpory/obnoveni-emailove-konzultace";
export const SUPPORT_OFFER_TITLE = "Potřebuješ poradit s tím, co řešíš právě teď?";
export const SUPPORT_OFFER_SUBTITLE =
  "Nemusíš na všechno přicházet sama. Vyber si podle toho, jestli chceš jednorázově zjistit, co můžeš ve svém jídelníčku zlepšit, nebo chceš průběžnou podporu během několika týdnů.";
export const SUPPORT_OFFER_CLOSING_TITLE =
  "Každá služba řeší jinou situaci. Vyber si podle toho, co potřebuješ právě teď.";
export const SUPPORT_OFFER_CLOSING_TEXT =
  "Pokud si nejsi jistá, kde začít, pomůže ti jednoduché rozdělení. Osobní rozbor jídelníčku je pro chvíli, kdy chceš zjistit, co konkrétně ve svém jídelníčku změnit. 4týdenní podpora se hodí, když chceš mít během několika týdnů pravidelnou zpětnou vazbu a prostor řešit otázky, které přicházejí v běžném životě.\n\nOsobní vedení připravujeme pro ženy, které chtějí dlouhodobější spolupráci v malé skupině a osobní přístup zaměřený na to, aby se skutečně posouvaly k výsledkům, kterých chtějí dosáhnout.";

export type SupportOfferAction = {
  label: string;
  href: string;
  ariaLabel: string;
  external: boolean;
  icon: "mail" | "instagram";
};

export type SupportOfferCard = OverviewCard & {
  preBenefitsText: string;
  emphasisText: string;
  contactText: string;
  contactActions: SupportOfferAction[];
};

export type SupportOfferOverviewContent = Omit<OverviewContent, "cards"> & {
  cards: SupportOfferCard[];
};

export type SupportOfferPage = Omit<PrivatePage, "content" | "pageType"> & {
  pageType: "support_overview";
  content: SupportOfferOverviewContent;
};

export type PersonalDietReviewContent = ServiceDetailContent & {
  benefitsIntro: string;
  authorsTitle: string;
  authorsParagraphs: string[];
  authorsSignature: string;
  authorsPhotoAlt: string;
  purchaseTitle: string;
  purchaseText: string;
  purchaseItems: string[];
  /** Pod velkou cenou: ze se plati jednou a nic se neobnovuje. */
  pricePaymentNote: string;
  purchaseSupportText: string;
  faq: Array<{ question: string; answer: string }>;
  finalTitle: string;
  finalText: string;
  finalCtaTitle: string;
  finalPriceText: string;
  heroCtaSupportText: string;
};

export type PersonalDietReviewPage = Omit<PrivatePage, "content" | "pageType"> & {
  pageType: "service_detail";
  content: PersonalDietReviewContent;
};

export type FourWeekSupportContent = ServiceDetailContent & {
  benefitsIntro: string;
  purchaseTitle: string;
  purchaseText: string;
  purchaseItems: string[];
  /** Pod velkou cenou: ze se plati jednou a nic se samo neprodluzuje. */
  pricePaymentNote: string;
  purchaseSupportText: string;
  everydayLifeTitle: string;
  everydayLifeText: string[];
  faq: Array<{ question: string; answer: string }>;
  finalTitle: string;
  finalText: string;
  finalCtaTitle: string;
  finalPriceText: string;
  heroCtaSupportText: string;
};

export type FourWeekSupportPage = Omit<PrivatePage, "content" | "pageType"> & {
  pageType: "service_detail";
  content: FourWeekSupportContent;
};

/**
 * Stránka obnovy nemá vlastní typ obsahu: bere `RenewalContent` tak, jak
 * ho čte databáze. Přepisují se jen schválené texty, zbytek (nadpisy obou
 * sekcí, cena, cíl tlačítka, poznámka pod stránkou) zůstává z řádku.
 */
export type FourWeekRenewalPage = Omit<PrivatePage, "content" | "pageType"> & {
  pageType: "service_renewal";
  content: RenewalContent;
};

const PERSONAL_DIET_REVIEW_CTA_LABEL = "Chci svůj osobní rozbor";
const PERSONAL_DIET_REVIEW_PRICE = "490 Kč";
// Materiály (dotazník, instrukce, přístup do Fit Talíře) odcházejí až po
// potvrzení platby, ne při vytvoření objednávky. Celá prodejní stránka to
// musí říkat stejně - jinak zákaznice při převodu čeká e-mail, který ještě
// nemůže přijít.
const PERSONAL_DIET_REVIEW_SUPPORT_TEXT =
  "Po zaplacení objednávky ti přijde e-mail se vstupním dotazníkem, instrukcemi a přístupem do Fit Talíře na 30 dní.";
const FOUR_WEEK_SUPPORT_CTA_LABEL = "Chci 4týdenní podporu";
const FOUR_WEEK_SUPPORT_PRICE = "990 Kč";
// Informace k zahájení odcházejí až po potvrzení platby, ne při vytvoření
// objednávky. Celá stránka to říká stejně - jinak zákaznice při převodu
// čeká e-mail, který ještě nemůže přijít.
const FOUR_WEEK_SUPPORT_SUPPORT_TEXT =
  "Po zaplacení ti e-mailem pošleme všechny informace k zahájení spolupráce.";

const CARD_COPY: Record<OverviewCard["variant"], Omit<SupportOfferCard, keyof OverviewCard>> = {
  light: {
    preBenefitsText: "",
    emphasisText: "",
    contactText: "",
    contactActions: [],
  },
  gradient: {
    preBenefitsText: "",
    emphasisText: "",
    contactText: "",
    contactActions: [],
  },
  dark: {
    preBenefitsText:
      "Nechceme zatím slibovat konkrétní podobu programu, dokud nebude celý systém spolupráce připravený. Už teď ale víme, že půjde o menší skupinu a o intenzivnější formu podpory než u našich ostatních služeb.",
    emphasisText: "Osobní vedení spouštíme 1. ledna 2027.",
    // Replaced the old "napiš nám na e-mail nebo Instagram" prompt: that
    // was the manual way of collecting the same interest, and keeping both
    // would give two competing ways onto one list, only one of which is
    // findable later by a tag.
    contactText:
      "Chceš vědět, až otevřeme první místa? Nech nám svůj e-mail a ozveme se ti mezi prvními.",
    contactActions: [],
  },
};

export function applySupportOfferCopy(page: PrivatePage): PrivatePage {
  if (page.pageType === "service_detail" && page.slug === PERSONAL_DIET_REVIEW_SLUG) {
    return applyPersonalDietReviewCopy(page);
  }

  if (page.pageType === "service_detail" && page.slug === FOUR_WEEK_SUPPORT_SLUG) {
    return applyFourWeekSupportCopy(page);
  }

  if (page.pageType === "service_renewal" && page.slug === FOUR_WEEK_RENEWAL_SLUG) {
    return applyFourWeekRenewalCopy(page);
  }

  if (page.pageType !== "support_overview" || page.slug !== SUPPORT_OFFER_SLUG) return page;

  const content = page.content as OverviewContent;
  const cards = content.cards.map((card): SupportOfferCard => ({
    ...card,
    ...copyForCard(card),
    ...CARD_COPY[card.variant],
  }));

  return {
    ...page,
    pageType: "support_overview",
    title: SUPPORT_OFFER_TITLE,
    subtitle: SUPPORT_OFFER_SUBTITLE,
    content: {
      ...content,
      afterCards: renameEmailConsultation(content.afterCards),
      closingTitle: SUPPORT_OFFER_CLOSING_TITLE,
      closingText: SUPPORT_OFFER_CLOSING_TEXT,
      cards,
    },
  } satisfies SupportOfferPage;
}

export function isPersonalDietReviewPage(page: PrivatePage): page is PersonalDietReviewPage {
  return page.pageType === "service_detail" && page.slug === PERSONAL_DIET_REVIEW_SLUG;
}

export function isFourWeekSupportPage(page: PrivatePage): page is FourWeekSupportPage {
  return page.pageType === "service_detail" && page.slug === FOUR_WEEK_SUPPORT_SLUG;
}

export function isFourWeekRenewalPage(page: PrivatePage): page is FourWeekRenewalPage {
  return page.pageType === "service_renewal" && page.slug === FOUR_WEEK_RENEWAL_SLUG;
}

function applyPersonalDietReviewCopy(page: PrivatePage): PersonalDietReviewPage {
  const content = page.content as ServiceDetailContent;

  return {
    ...page,
    pageType: "service_detail",
    title: "Zjisti, co ve tvém jídelníčku opravdu brzdí výsledky",
    subtitle:
      "Možná se snažíš jíst lépe, hlídáš si porce a vybíráš zdravější jídla. Přesto máš večer hlad, honí tě chutě nebo se váha nehýbe tak, jak sis představovala.\n\nZ pěti běžných dní zjistíme, kde může být skutečný problém, co už děláš dobře a které změny pro tebe mají největší smysl.",
    content: {
      ...content,
      eyebrow: "OSOBNÍ ROZBOR TVÉHO JÍDELNÍČKU",
      sections: {
        ...content.sections,
        audience: true,
        benefits: true,
        process: true,
        inclusions: false,
        price: true,
        cta: true,
      },
      audienceTitle: "Je osobní rozbor vhodný právě pro tebe?",
      audience: [
        "Snažíš se jíst zdravě, ale nejsi si jistá, jestli máš jídelníček sestavený správně.",
        "Nevíš, proč máš během dne hlad, chutě nebo potřebu večer něco dojíst.",
        "Máš za sebou několik pokusů, ale nechceš znovu začínat další přísnou dietou.",
        "Potřebuješ odlišit důležité chyby od drobností, které teď nemusíš řešit.",
        "Chceš konkrétní doporučení podle svého skutečného jídelníčku, ne další obecný návod.",
      ],
      benefitsTitle: "Co přesně z rozboru získáš",
      benefitsIntro:
        "Na konci nebudeš mít jen seznam toho, co děláš špatně. Budeš vědět, co ponechat, co změnit a na co se zaměřit jako první.",
      // Pořadí je záměrné a schválené: Fit Talíř je až poslední. Hlavní
      // produkt je osobní rozbor, aplikace je bonus, který k němu patří -
      // a když stála první, četlo se to jako prodej aplikace.
      benefits: [
        {
          title: "Osobní zhodnocení pěti běžných dní",
          text: "Podíváme se na tvoje skutečné stravování, nejen na jeden ukázkový den.",
        },
        {
          title: "3 věci, které už děláš dobře",
          text: "Ukážeme ti, na čem můžeš stavět a co má smysl zachovat.",
        },
        {
          title: "3 hlavní brzdy tvých výsledků",
          text: "Zjistíš, které oblasti tvého stravování stojí za pozornost.",
        },
        {
          title: "3 konkrétní doporučení přímo pro tebe",
          text: "Dostaneš praktické změny vycházející z tvého vlastního jídelníčku.",
        },
        {
          title: "Akční plán na 7 dní",
          text: "Budeš přesně vědět, jak s doporučeními začít pracovat v běžném životě.",
        },
        {
          title: "Přehledný osobní rozbor v PDF",
          text: "Ke všem doporučením se můžeš kdykoliv vrátit.",
        },
        {
          title: "Bonus: 30 dní aplikace Fit Talíř",
          text: "Získáš přístup do základní verze aplikace pro jednoduchý zápis jídel a přehled o svém stravování.",
        },
      ],
      processTitle: "Jak osobní rozbor probíhá",
      process: [
        {
          title: "Objednáš si Osobní rozbor jídelníčku",
          text: "Po zaplacení objednávky ti přijde e-mail se vstupním dotazníkem a všemi instrukcemi.",
        },
        {
          title: "Získáš přístup do Fit Talíře na 30 dní",
          text: "Ve Fit Talíři si zapíšeš 5 běžných dní svého jídla. Ideálně tak, aby mezi nimi byl alespoň jeden víkendový den.",
        },
        {
          title: "Doplníš pár informací o sobě a svém režimu",
          text: "V dotazníku nám popíšeš svůj cíl, spánek, stres, pohyb, hlad, chutě a další věci, které mohou mít na tvoje stravování vliv.",
        },
        {
          title: "Podklady nám pošleš e-mailem",
          text: "Po 5 dnech uděláš screenshoty jednotlivých dnů z Fit Talíře a spolu s vyplněným dotazníkem nám je pošleš na e-mail.",
        },
        {
          title: "Připravíme tvůj osobní rozbor",
          // Lhůta běží od ÚPLNÝCH podkladů, ne od nákupu. Totéž říká i
          // odpověď v nejčastějších otázkách, kde navíc zůstává druhá
          // polovina dohody: podklady dodáš do 30 dnů od nákupu.
          text: "Podíváme se na celý obraz tvého stravování a připravíme konkrétní vyhodnocení toho, co už funguje, co tě nejvíc brzdí a jaké kroky mají smysl udělat jako první. Hotový osobní rozbor ti pošleme e-mailem v PDF do 5 pracovních dnů od obdržení všech potřebných podkladů.",
        },
      ],
      closingTitle: "",
      closingText: "",
      objectionTitle: "",
      objectionText: "",
      // Kdo rozbor píše. Stojí mezi průběhem služby a cenou záměrně: ve
      // chvíli, kdy už ví, co dostane, a rozhoduje se, jestli tomu věří.
      // Fotka je ta, kterou web používá i na homepage a v kuchařce -
      // skutečná společná fotografie, žádná fotobanka.
      authorsTitle: "Kdo se podívá na tvůj jídelníček?",
      authorsParagraphs: [
        "Jsme Klára a David, zakladatelé Fit bez času.",
        "Věříme, že zdravé stravování má být součástí běžného života, ne další povinností, která ti bere čas a energii.",
        "Každý osobní rozbor připravujeme společně. Zajímá nás nejen to, co jíš, ale také tvůj každodenní režim, možnosti, návyky a cíle.",
        "Chceme ti ukázat konkrétní změny, které dávají smysl právě pro tebe a které dokážeš dlouhodobě udržet.",
        "Těšíme se, až ti pomůžeme najít cestu k lepšímu stravování.",
      ],
      authorsSignature: "Klára a David 💙",
      authorsPhotoAlt: "Klára a David, zakladatelé Fit bez času",
      price: PERSONAL_DIET_REVIEW_PRICE,
      cta: {
        ...content.cta,
        active: true,
        label: PERSONAL_DIET_REVIEW_CTA_LABEL,
      },
      buttonNote: PERSONAL_DIET_REVIEW_SUPPORT_TEXT,
      heroCtaSupportText:
        "Osobní rozbor jídelníčku za 490 Kč. Po zaplacení objednávky ti pošleme vstupní dotazník a přesný postup.",
      purchaseTitle: "Osobní rozbor jídelníčku za 490 Kč",
      purchaseText:
        "Získáš kompletní osobní rozbor svého jídelníčku, konkrétní doporučení a akční plán na 7 dní. Navíc dostaneš přístup do aplikace Fit Talíř na 30 dní v ceně.",
      // Stejné pořadí a stejné názvy jako v sekci benefitů výš. Vstupní
      // dotazník zůstává první (je to první věc, která se stane), Fit
      // Talíř poslední.
      purchaseItems: [
        "Vstupní dotazník a přesné instrukce",
        "Osobní zhodnocení pěti běžných dní",
        "3 věci, které už děláš dobře",
        "3 hlavní brzdy tvých výsledků",
        "3 konkrétní doporučení přímo pro tebe",
        "Akční plán na 7 dní",
        "Přehledný osobní rozbor v PDF",
        "Bonus: 30 dní aplikace Fit Talíř",
      ],
      // Ověřeno v kódu Fit Talíře: nákup zakládá pevné 30denní oprávnění
      // (app_access / bonus_30_days, permanent: false) a produkt není mezi
      // RECURRING_PRODUCT_CODES. Nic se tedy samo neobnovuje.
      pricePaymentNote: "Jednorázová platba. Bez předplatného.",
      purchaseSupportText: PERSONAL_DIET_REVIEW_SUPPORT_TEXT,
      faq: [
        {
          question: "Co přesně v osobním rozboru dostanu?",
          answer:
            "Dostaneš osobní zhodnocení toho, jak teď skutečně jíš. Podíváme se na tvůj vyplněný dotazník a běžné dny jídelníčku, zhodnotíme jednotlivá jídla i jídelníček jako celek a ukážeme ti, co dává smysl upravit jako první. Výstup dostaneš přehledně v PDF e-mailem.",
        },
        {
          question: "Dostanu jídelníček na míru?",
          answer:
            "Ne. Osobní rozbor není nový jídelníček na míru. Pracujeme s tím, jak jíš teď, a ukážeme ti, co ve svém současném jídelníčku můžeš změnit a na co se zaměřit jako první.",
        },
        {
          question: "Kam si budu zapisovat jídlo?",
          answer:
            "Po zaplacení objednávky dostaneš na 30 dní přístup do základního Fit Talíře. Do něj si zapíšeš 5 běžných dní, ideálně tak, aby mezi nimi byl alespoň jeden víkendový den. Nechceme „ukázkový“ jídelníček. Potřebujeme vidět, jak jíš doopravdy.",
        },
        {
          question: "Jak vám jídelníček pošlu?",
          answer:
            "Po zaplacení objednávky dostaneš přesné instrukce. Vyplníš vstupní dotazník a pošleš nám e-mailem potřebné podklady a screenshoty jídelníčku z Fit Talíře.",
        },
        {
          question: "Musím se před rozborem snažit jíst dokonale?",
          answer:
            "Ne. Právě naopak. Čím běžnější dny nám ukážeš, tím lépe můžeme posoudit, co ti už funguje a kde mají změny největší smysl.",
        },
        {
          question: "Jak dlouho budu na rozbor čekat?",
          answer:
            "Hotový rozbor dostaneš do 5 pracovních dnů od chvíle, kdy od tebe máme všechny potřebné podklady. Podklady je potřeba dodat do 30 dnů od nákupu.",
        },
        {
          question: "Dostanu jen seznam toho, co dělám špatně?",
          answer:
            "Ne. Podíváme se i na to, co už máš nastavené dobře. Cílem není hledat chyby, ale ukázat ti několik konkrétních věcí, které mají pro tebe největší smysl řešit jako první.",
        },
        {
          question: "Můžu se po rozboru ještě na něco doptat?",
          answer:
            "Ano. Pokud ti po přečtení rozboru nebude něco jasné, můžeš nám napsat e-mail a doptat se.",
        },
        {
          question: "Je rozbor vhodný, i když už si hlídám kalorie?",
          answer:
            "Ano. Samotná čísla neříkají všechno. U rozboru se díváme na to, jak vypadají tvoje jídla a jídelníček jako celek a co by pro tebe dávalo smysl upravit.",
        },
        {
          question: "Je rozbor vhodný při zdravotních problémech?",
          answer:
            "Rozbor nenahrazuje lékařskou péči ani péči nutričního terapeuta. Pokud máš zdravotní stav, který vyžaduje odborně vedenou dietu nebo léčebný jídelníček, je potřeba řešit ho s příslušným zdravotnickým odborníkem.",
        },
      ],
      finalTitle: "Nemusíš jíst dokonale. Potřebuješ vědět, co má smysl řešit jako první.",
      finalText:
        "Rozbor ti nedá další přísný režim ani seznam zákazů. Dá ti jasno v tom, co už funguje, co upravit a kde začít, aby ses nemusela snažit měnit všechno najednou.",
      finalCtaTitle: "Chceš konečně vědět, co ve svém jídelníčku změnit?",
      finalPriceText: "Osobní rozbor jídelníčku za 490 Kč",
    },
  };
}

function applyFourWeekSupportCopy(page: PrivatePage): FourWeekSupportPage {
  const content = page.content as ServiceDetailContent;

  return {
    ...page,
    pageType: "service_detail",
    title: "4 týdny osobní podpory, které ti pomohou zvládnout hubnutí v běžném životě",
    subtitle:
      // The hero renders this directly (see PrivatePageRenderer's
      // HeroSubtitle): a blank line starts a paragraph, **like this** is
      // emphasised. Schválené znění z 23. 12. 2026 nezvýrazňuje nic, takže
      // tu žádné ** nejsou - je to úmysl, ne opomenutí.
      "Možná víš, co bys chtěla změnit, ale ne vždy se ti to daří. Přijdou chutě, náročné dny, víkendy nebo chvíle, kdy si nejsi jistá, jestli postupuješ správně.\n\nBěhem 4 týdnů budeme společně řešit tvoje konkrétní situace. Každý týden získáš osobní zpětnou vazbu, doporučení a jasný směr, jak pokračovat dál.\n\nKdykoliv budeš potřebovat poradit, můžeš nám napsat přes WhatsApp – do skupiny nebo soukromě.",
    content: {
      ...content,
      eyebrow: "KDYŽ NECHCEŠ NA HUBNUTÍ BÝT SAMA",
      sections: {
        ...content.sections,
        audience: true,
        benefits: true,
        process: true,
        inclusions: false,
        price: true,
        cta: true,
      },
      audienceTitle: "Je 4týdenní podpora vhodná právě pro tebe?",
      audience: [
        "Chceš mít během hubnutí někoho, s kým můžeš pravidelně probrat svůj postup.",
        "Často si nejsi jistá, jestli děláš správné změny nebo jestli máš něco upravit.",
        "Potřebuješ řešit konkrétní situace, které přicházejí během běžného týdne.",
        "Nechceš čekat několik týdnů s otázkou, která tě právě teď brzdí.",
        "Pomohlo by ti mít každý týden jasnou prioritu, na kterou se zaměřit dál.",
        "Chceš podporu, která reaguje na to, co se u tebe skutečně děje, ne další obecný plán.",
        "Chceš mít možnost napsat i soukromý dotaz, který nechceš sdílet s ostatními.",
      ],
      benefitsTitle: "Co během 4 týdnů získáš",
      benefitsIntro:
        "Nebudeš dostávat další obecné rady, které si musíš sama převést do praxe. Budeme společně řešit to, co se děje právě u tebe, a každý týden budeš vědět, na co se zaměřit dál.",
      benefits: [
        {
          title: "Pravidelná týdenní zpětná vazba",
          text: "Každý týden dostaneš e-mailem konkrétní zpětnou vazbu podle své aktuální situace.",
        },
        {
          title: "Jasná priorita pro další týden",
          text: "Nebudeš se snažit měnit deset věcí najednou. Pomůžeme ti vybrat to, na co má největší smysl zaměřit se právě teď.",
        },
        {
          title: "Odpovědi na konkrétní otázky",
          text: "Můžeš řešit situace, které přicházejí v běžném životě, a nemusíš všechno hledat sama nebo postupovat metodou pokus-omyl.",
        },
        {
          title: "Průběžná podpora přes WhatsApp",
          text: "Když se během týdne objeví otázka, můžeš ji napsat do WhatsApp skupiny a nemusíš čekat až na další týdenní shrnutí.",
        },
        {
          title: "Soukromé dotazy přímo nám",
          text: "Pokud řešíš něco osobnějšího nebo svůj dotaz nechceš sdílet ve skupině, můžeš nám napsat přímo do soukromé zprávy na WhatsApp.",
        },
        {
          title: "Doporučení podle toho, co se skutečně děje",
          text: "Když něco nefunguje podle plánu, můžeme další kroky upravit podle reality místo toho, abys měla pocit, že jsi „selhala“.",
        },
        {
          title: "Čtyři týdny, během kterých na to nejsi sama",
          text: "Budeš mít prostor pravidelně svůj postup vyhodnocovat, řešit problémy včas a udržet směr i ve chvílích, kdy běžný život nejde podle plánu.",
        },
      ],
      processTitle: "Jak 4týdenní podpora probíhá",
      process: [
        {
          title: "Po zaplacení dostaneš informace k zahájení",
          text: "Vysvětlíme ti, jak bude spolupráce během následujících 4 týdnů fungovat a co od tebe budeme potřebovat.",
        },
        {
          title: "Každý týden nám pošleš krátké shrnutí",
          text: "Napíšeš, co se ti dařilo, co bylo náročné, co se změnilo a s čím potřebuješ poradit.",
        },
        {
          title: "Dostaneš osobní zpětnou vazbu",
          text: "E-mailem ti odpovíme na to, co právě řešíš, a doporučíme konkrétní další kroky podle tvé situace.",
        },
        {
          title: "Během týdne můžeš využít WhatsApp",
          text: "Pokud se objeví otázka nebo situace, se kterou si nejsi jistá, můžeš ji napsat do WhatsApp skupiny. Pokud ji nechceš řešit před ostatními, napíšeš nám jednoduše soukromě.",
        },
        {
          title: "Postupně upravujeme další kroky",
          text: "Každý týden navazujeme na to, co se podařilo, co nefungovalo a co má teď největší smysl řešit dál.",
        },
      ],
      closingTitle: "",
      closingText: "",
      objectionTitle: "",
      objectionText: "",
      price: FOUR_WEEK_SUPPORT_PRICE,
      cta: {
        ...content.cta,
        active: true,
        label: FOUR_WEEK_SUPPORT_CTA_LABEL,
      },
      buttonNote: FOUR_WEEK_SUPPORT_SUPPORT_TEXT,
      heroCtaSupportText: "4 týdny osobní podpory za 990 Kč. Jednorázová platba.",
      purchaseTitle: "Vše, co získáš během 4 týdnů podpory",
      purchaseText:
        "Po dobu 4 týdnů budeš mít pravidelnou zpětnou vazbu, prostor řešit konkrétní otázky a podporu při situacích, které přicházejí v běžném životě.",
      purchaseItems: [
        "4 týdny podpory",
        "Pravidelná týdenní zpětná vazba e-mailem",
        "Konkrétní doporučení podle tvé situace",
        "Jasná priorita pro další týden",
        "Odpovědi na otázky z běžného života",
        "Průběžné otázky ve WhatsApp skupině",
        "Možnost napsat nám soukromě na WhatsApp",
      ],
      // Ověřeno: 4týdenní podpora je jednorázový produkt (153111) a její
      // pokračování je samostatná objednávka obnovy (153112), kterou
      // posíláme ručně e-mailem. Nic se samo neprodlužuje a žádná platba
      // se neopakuje. (Název obchodu se sem psát nesmí - hlídka níž hlídá,
      // aby v těchhle textech nebyla adresa formuláře.)
      pricePaymentNote: "Jednorázová platba. Bez automatického prodlužování.",
      purchaseSupportText: FOUR_WEEK_SUPPORT_SUPPORT_TEXT,
      everydayLifeTitle: "Vědět, co dělat, je jedna věc. Zvládnout to v běžném životě je druhá.",
      everydayLifeText: [
        "Hubnutí většinou nekomplikuje jeden špatný den. Náročnější bývají chvíle, kdy se změní režim, přijde stres, víkend, návštěva, větší hlad nebo období, kdy motivace není tak silná.",
        "Právě v těchto chvílích může být užitečné mít možnost situaci probrat, zjistit, co má smysl upravit, a pokračovat dál bez pocitu, že musíš začínat znovu od začátku.",
      ],
      faq: [
        {
          question: "Co přesně během 4 týdnů dostanu?",
          answer:
            "Po dobu 4 týdnů máš pravidelnou podporu nad tím, co právě řešíš ve stravování. Každý týden od nás dostaneš osobní zhodnocení e-mailem a během týdne se nás můžeš průběžně ptát přes WhatsApp.",
        },
        {
          question: "Jak probíhá týdenní zpětná vazba?",
          answer:
            "Každý týden nám pošleš krátké shrnutí toho, jak se ti dařilo, co fungovalo a s čím jsi bojovala. My ti e-mailem pošleme zpětnou vazbu a doporučení, na co se zaměřit dál.",
        },
        {
          question: "Můžu se ptát i během týdne?",
          answer:
            "Ano. Během celé spolupráce nám můžeš psát přes WhatsApp a ptát se na věci, které právě řešíš. Obvykle odpovídáme do 24 hodin. Pokud jde o něco osobnějšího, můžeš nám napsat soukromě.",
        },
        {
          // Dobrovolnost skupiny stojí hned u otázky, jestli se dá ptát
          // během týdne - obě jsou o témže kanálu a čtou se spolu.
          question: "Je WhatsApp skupina povinná?",
          answer:
            "Ne. Zapojení do WhatsApp skupiny je zcela dobrovolné. Pokud ti více vyhovuje soukromá komunikace, můžeš nám psát přímo.",
        },
        {
          question: "Je součástí spolupráce nový jídelníček?",
          answer:
            "Ne. V rámci 4týdenní podpory ti nevytváříme nový jídelníček na míru. Pracujeme s tím, co už jíš, co máš nastavené a co během spolupráce skutečně řešíš.",
        },
        {
          question: "Musím každý týden všechno dodržet dokonale?",
          answer:
            "Ne. Smyslem spolupráce není mít čtyři perfektní týdny. Právě z běžného života, problémů a situací, které během týdne nastanou, dokážeme nejlépe zjistit, co potřebuješ upravit.",
        },
        {
          question: "Je podpora vhodná, i když už mám svůj jídelníček?",
          answer:
            "Ano. Nemusíme ti vytvářet nový plán. Můžeme pracovat s tím, co už máš, a během čtyř týdnů řešit, jak ti to funguje v praxi, kde se zasekáváš a co potřebuješ upravit.",
        },
        {
          question: "Kdy 4 týdny začínají běžet?",
          answer:
            "Spolupráce začíná dnem uhrazení objednávky a trvá 4 týdny.",
        },
        {
          question: "Co když během spolupráce onemocním nebo budu potřebovat pauzu?",
          answer:
            "Ozvi se nám. Pokud nastane nemoc, dovolená nebo jiná výjimečná situace, případné přerušení spolupráce řešíme individuálně po domluvě.",
        },
        {
          question: "Co když budu chtít pokračovat i po 4 týdnech?",
          answer:
            "Pokud ti spolupráce vyhovuje, můžeš si podporu prodloužit o další 4 týdny. Prodloužení je dobrovolné a platba se automaticky neopakuje.",
        },
        {
          question: "Je podpora vhodná při zdravotních problémech?",
          answer:
            "Podpora nenahrazuje lékařskou péči ani péči nutričního terapeuta. Pokud máš zdravotní stav, který vyžaduje léčebnou dietu nebo odborně vedenou výživu, je potřeba řešit ho s příslušným zdravotnickým odborníkem.",
        },
      ],
      finalTitle: "Nemusíš mít každý týden perfektní. Důležité je vědět, jak pokračovat dál.",
      finalText:
        "Během 4 týdnů nebudeš na každou otázku a problém sama. Můžeš využít WhatsApp skupinu, napsat nám soukromě a každý týden dostaneš osobní zpětnou vazbu podle toho, co právě řešíš.",
      finalCtaTitle: "Chceš mít během dalších 4 týdnů pravidelnou podporu?",
      finalPriceText: "4týdenní podpora za 990 Kč",
    },
  };
}


/**
 * Prodejní stránka obnovy 4týdenní podpory.
 *
 * PROČ TO STOJÍ TADY A NE V DATABÁZI
 * ----------------------------------
 * Texty téhle stránky jako jediné z nabídky podpory žily jen v řádku
 * Supabase. Úprava textů by tak znamenala zápis do produkční databáze -
 * bez historie, bez revize a bez možnosti vrátit se o verzi zpět. Ostatní
 * dvě prodejní stránky už se přepisují tady, takže obnova jde stejnou
 * cestou: řádek v databázi se nemění a nemusí.
 *
 * CO SE PŘEPISUJE A CO NE
 * -----------------------
 * Jen schválené texty (23. 12. 2026): malý a hlavní nadpis, text hero,
 * šest bodů výčtu, text "Proč má pokračování smysl", nadpis cenové sekce,
 * poznámka pod cenou, text tlačítka a věta pod ním.
 *
 * NEPŘEPISUJE se cena, nadpisy obou sekcí, `cta.active` ani
 * `cta.salesLinkKey` - z nich plyne adresa tlačítka, a ta má zůstat tím,
 * čím byla. Měření tlačítka je v rendereru, ne tady.
 */
function applyFourWeekRenewalCopy(page: PrivatePage): FourWeekRenewalPage {
  const content = page.content as RenewalContent;

  return {
    ...page,
    pageType: "service_renewal",
    title: "Navážeme na to, co už se ti podařilo, a společně se posuneme dál",
    // Prázdný řádek odděluje odstavce, stejně jako u 4týdenní podpory.
    subtitle:
      "První čtyři týdny máme za sebou nebo se blížíme k jejich konci. Už lépe víme, co ti funguje, kde potřebuješ podporu a na čem má smysl dál pracovat.\n\nBěhem dalších 4 týdnů budeme pokračovat v pravidelné zpětné vazbě, řešit tvoje otázky a pomáhat ti upevňovat návyky, které zapadají do tvého běžného života.",
    content: {
      ...content,
      eyebrow: "POKRAČUJ DALŠÍ 4 TÝDNY",
      benefits: [
        "Pravidelná týdenní osobní zpětná vazba e-mailem.",
        "Konkrétní doporučení podle tvé aktuální situace.",
        "Jasná priorita, na kterou se každý týden zaměříme.",
        "Průběžná podpora ve WhatsApp skupině.",
        "Možnost napsat nám soukromě na WhatsApp.",
        "Postupné upevňování návyků, které ti fungují.",
      ],
      continuityText:
        "První čtyři týdny nám pomáhají zjistit, co ti skutečně funguje a kde ještě potřebuješ podporu.\n\nDalší čtyři týdny jsou příležitostí upevnit nové návyky, navázat na dosavadní pokroky a získat větší jistotu v každodenním stravování.\n\nNemusíme začínat od začátku. Navážeme tam, kde jsme skončili.",
      priceTitle: "Další 4 týdny osobní podpory",
      priceNote: "Jednorázová platba. Bez automatického prodlužování.",
      cta: { ...content.cta, label: "Chci pokračovat další 4 týdny" },
      ctaSupportText: "Po zaplacení ti e-mailem potvrdíme pokračování spolupráce.",
    },
  };
}

export function isSupportOfferPage(page: PrivatePage): page is SupportOfferPage {
  return page.pageType === "support_overview" && page.slug === SUPPORT_OFFER_SLUG;
}

function copyForCard(card: OverviewCard): Partial<OverviewCard> {
  switch (card.variant) {
    case "light":
      return {
        eyebrow: "KDYŽ CHCEŠ KONEČNĚ VĚDĚT, KDE JE PROBLÉM",
        title: "Osobní rozbor jídelníčku",
        description:
          "Máš pocit, že se stravuješ docela dobře, ale výsledky tomu neodpovídají? Podíváme se na 5 skutečných dní tvého jídelníčku a ukážeme ti, co už děláš správně, co tě může brzdit a co má smysl změnit jako první.",
        benefitsHeading: "Z ROZBORU SI ODNESEŠ",
        benefits: [
          "Jasné zhodnocení tvého běžného jídelníčku",
          "3 věci, které už děláš dobře",
          "3 hlavní důvody, které mohou brzdit tvůj posun",
          "3 konkrétní změny, na které se zaměřit",
          "Jednoduchý plán pro další dny",
          "Přehledný osobní výstup, ke kterému se můžeš vracet",
        ],
        supportingText:
          "Nebudeme ti zakazovat jídla, která máš ráda, ani hledat chybu v každém soustu. Zaměříme se na změny, které pro tebe mohou mít největší přínos.",
        ctaLabel: "Zjistit více o osobním rozboru",
      };
    case "gradient":
      return {
        eyebrow: "KDYŽ NECHCEŠ VŠECHNO ŘEŠIT SAMA",
        title: "4týdenní podpora",
        description:
          "Potřebuješ se pravidelně poradit, zkontrolovat svůj postup nebo vyřešit situace, které přijdou během běžného týdne? Po dobu 4 týdnů budeš mít prostor ptát se, získávat zpětnou vazbu a podle potřeby upravovat další kroky.",
        benefitsHeading: "BĚHEM 4 TÝDNŮ ZÍSKÁŠ",
        benefits: [
          "Pravidelnou týdenní zpětnou vazbu",
          "Odpovědi na otázky, které se objeví v praxi",
          "Pomoc s konkrétními situacemi z tvého týdne",
          "Doporučení upravená podle toho, co právě řešíš",
          "Jasnou prioritu, na kterou se zaměřit dál",
          "Možnost průběžně se ptát ve WhatsApp skupině i soukromě",
        ],
        supportingText:
          "Nebudeš tápat, jestli postupuješ správně. Každý týden budeš vědět, co si ponechat, co upravit a čemu teď věnovat největší pozornost.",
        ctaLabel: "Zjistit více o 4týdenní podpoře",
      };
    case "dark":
      return {
        eyebrow: "ZAČÍNÁME 1. LEDNA 2027",
        title: "Osobní vedení",
        description:
          "3měsíční program v malé skupině žen, kde se budeme pravidelně věnovat i tvé konkrétní situaci.",
        benefitsHeading: "OSOBNÍ VEDENÍ BUDE URČENÉ PRO ŽENY, KTERÉ CHTĚJÍ",
        benefits: [
          "Pravidelnou osobní podporu",
          "Řešit svou konkrétní situaci více do hloubky",
          "Mít prostor průběžně konzultovat další kroky",
          "Dlouhodobější spolupráci během 3 měsíců",
          "Podporu přizpůsobenou tomu, co právě řeší",
        ],
        supportingText: "Nezávazně. Jen ti dáme vědět, až bude možné se přihlásit.",
        ctaLabel: "CHCI VĚDĚT, AŽ OTEVŘETE MÍSTA",
      };
  }
}

function renameEmailConsultation(value: string): string {
  return value.replaceAll("e-mailová konzultace", "4týdenní podpora").replaceAll("E-mailová konzultace", "4týdenní podpora");
}
