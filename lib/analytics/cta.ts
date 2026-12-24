// Marking for the main calls to action, read by components/analytics/
// cta-tracking.tsx and forwarded to GTM as a `cta_click` custom event.
//
// Elements are marked with data attributes rather than onClick handlers so
// that server components (Header, Hero, the homepage sections) stay server
// components - a single delegated listener in one client component does the
// work for all of them. It also means one listener per page instead of one
// per button, and a click on an icon *inside* a button still resolves to the
// button, because the listener walks up with closest().

export const CTA_EVENT = "cta_click";

/** The surface the element sits on. */
export type CtaLocation =
  | "desktop_nav"
  | "mobile_nav"
  | "header_cta"
  | "hero"
  | "home_cards"
  | "home_paths"
  | "home_app"
  | "home_final_cta"
  // The shared ProductCta block, wherever a page drops it in (blog index,
  // category pages, an article with no CTA of its own).
  | "shared_product_cta"
  | "footer"
  // Vánoční kuchařka sales page (/kucharky/vanocni-kucharka). Seven surfaces
  // kept apart deliberately: the hero button at the top, the one right
  // after she has read a whole real page of the book, the button under the
  // contents, the one under "pro koho kuchařka je", the closing offer, and
  // the bar that follows her up the page on a phone, and opening a preview
  // - the last one is not a purchase intent at all, so it must stay
  // distinguishable from the six that are. Each location is named after the
  // place the visitor actually clicked, so when a section moves or goes
  // away, the name moves with it. On a long page that is the whole point:
  // it says how far she had to read before she was convinced.
  //
  // Osmá plocha, cookbook_bonuses, odešla 23. 12. 2026 se sekcí, ve které
  // to tlačítko stálo. Jméno odešlo s ní schválně: kdyby zůstalo, hlásila
  // by se pod ním příště jiná část stránky a staré řádky v měření by se
  // smíchaly s novými.
  | "cookbook_hero"
  | "cookbook_after_preview"
  | "cookbook_contents"
  | "cookbook_audience"
  | "cookbook_final_cta"
  | "cookbook_sticky"
  | "cookbook_preview"
  // Prodejní stránky osobní podpory. Tři plochy na každou službu, odlišené
  // schválně: tlačítko v úvodu patří těm, kdo přišli rozhodnutí, tlačítko
  // u ceny těm, kdo si přečetli, co služba obsahuje, a závěrečné těm, kdo
  // došli na konec stránky. Na dlouhé stránce je právě tohle ta informace -
  // kolik toho musela přečíst, než se rozhodla.
  | "support_hero"
  | "support_purchase"
  | "support_final"
  // Rozcestník /nabidka-podpory. Jedna plocha na všechna tři tlačítka:
  // stojí vedle sebe v jedné mřížce karet, takže je od sebe odlišuje `id`,
  // ne místo na stránce. Klik odsud je rozhodnutí "tohle si chci přečíst",
  // ne nákup - ten se měří až na prodejní stránce služby, a právě proto má
  // rozcestník vlastní plochu: jinak by se jeho kliky slily s tlačítky
  // prodejních stránek a report by neřekl, kolik žen se rozhodlo tady.
  | "support_overview";

/** Which offer the click is heading for - not the URL, which may change. */
export type CtaTarget =
  | "meal_plan"
  | "personal_support"
  | "fit_talir"
  | "challenge_21_day"
  | "christmas_cookbook"
  // Dvě placené služby osobní podpory. Vlastní cíle, a ne společné
  // `personal_support`, protože se liší cenou i procesem - jeden report pro
  // obě by neřekl, která z nich se vlastně prodává.
  | "personal_diet_review"
  | "four_week_support"
  // Obnova 4týdenní podpory. Vlastní cíl, ne `four_week_support`, protože
  // jde o jiný nákup jiné zákaznice: tyhle stránky dostává e-mailem ta,
  // která už čtyři týdny prošla. Společný cíl by smíchal první prodej
  // s pokračováním, a to jsou dvě úplně jiné čísla.
  | "four_week_renewal"
  // Osobní vedení. Jediný cíl, který se zatím neprodává: tlačítko otevírá
  // přihlášku zájemkyň, takže `cta_click` s tímto cílem znamená "otevřela
  // přihlášku", ne "přihlásila se". Dokončená registrace vlastní měření
  // nemá - lib/waitlist/ ani components/waitlist/ nikam nic neposílají -
  // a kdyby ho dostala, patří jí vlastní událost, ne druhý cta_click:
  // jinak by jeden zájem spadl do stejného čísla dvakrát.
  | "personal_coaching";

export type CtaMark = {
  /** Stable id for this element, e.g. "header_meal_plan". Never generated. */
  id: string;
  location: CtaLocation;
  target: CtaTarget;
};

export type CtaDataAttributes = {
  "data-cta-id": string;
  "data-cta-location": CtaLocation;
  "data-cta-target": CtaTarget;
};

/**
 * Spread onto the anchor that is the call to action:
 *   <Button href={...} {...ctaAttrs({ id, location, target })}>
 *
 * Passing `undefined` yields no attributes, so a shared component can take an
 * optional mark and stay untracked wherever it is not passed one.
 */
export function ctaAttrs(mark: CtaMark): CtaDataAttributes;
export function ctaAttrs(mark: CtaMark | undefined): Partial<CtaDataAttributes>;
export function ctaAttrs(mark: CtaMark | undefined): Partial<CtaDataAttributes> {
  if (!mark) {
    return {};
  }

  return {
    "data-cta-id": mark.id,
    "data-cta-location": mark.location,
    "data-cta-target": mark.target,
  };
}
