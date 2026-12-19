import { EXTERNAL_LINKS } from "./links";
import type { CtaMark } from "./analytics/cta";

export type NavLink = {
  label: string;
  href: string;
  /**
   * Set only on the destinations that are an offer we measure. Zdarma, Blog
   * and O nás are pages, not offers, so they carry no mark and fire nothing.
   * The id names the link; the surface rendering it supplies the location,
   * so the same entry reports as desktop_nav or mobile_nav.
   */
  cta?: Omit<CtaMark, "location">;
};

// Single source of truth for header/footer nav. Jídelníček a Aplikace vedou
// na externí produktové URL (viz lib/links.ts), ostatní položky na veřejné
// stránky tohoto webu.
export const SUPPORT_OFFER_PATH = "/nabidka-podpory";
// The three-month personal programme is being prepared and is not on sale
// yet, so the navigation points at the offer page that describes it and
// names its start - never at a checkout.
export const PERSONAL_PROGRAM_PATH = SUPPORT_OFFER_PATH;
// The cookbooks section currently holds exactly one cookbook, so "Kuchařky"
// in the navigation leads straight to it rather than to a one-item index.
// /kucharky itself was a free path and now redirects here (see
// next.config.ts) - when a second cookbook arrives, that redirect becomes a
// real index page and this constant is the only thing the nav needs.
export const CHRISTMAS_COOKBOOK_PATH = "/kucharky/vanocni-kucharka";
// Kontakt a podpora. The footer's last structural entry points here, and the
// page itself is the only place on the site that prints a contact address -
// deliberately not the footer, which carries the link and nothing more.
export const CONTACT_PATH = "/kontakt";
// Restored 19. 12. 2026 to what it was before the community was retired:
// "Chci jídelníček" pointing at the meal plan, measured as header_meal_plan.
// It had been changed to Fit Talíř while the community was being removed;
// the owner asked for the original back, so id and target go back too -
// changing the label alone would have split the history of one button
// across two names in GA4.
export const HEADER_CTA = {
  label: "Chci jídelníček",
  href: EXTERNAL_LINKS.mealPlan,
  cta: { id: "header_meal_plan", target: "meal_plan" } satisfies Omit<CtaMark, "location">,
};

// The products the site promotes, in the order they are offered, then the
// three pages that are not an offer.
//
// Jídelníček is deliberately NOT here (odebráno 19. 12. 2026). It is the one
// product the header already sells twice over: HEADER_CTA right beside this
// list points at the same URL with the same target. Two controls, one
// destination, a hand's width apart - the menu entry only diluted the
// button. Removing the entry and keeping the button is what keeps the
// product promoted; the measurement ids differ (nav_meal_plan vs
// header_meal_plan), so the button's own history is untouched.
export const NAV_LINKS: NavLink[] = [
  { label: "Fit Talíř", href: EXTERNAL_LINKS.app, cta: { id: "nav_fit_talir", target: "fit_talir" } },
  { label: "Kuchařky", href: CHRISTMAS_COOKBOOK_PATH, cta: { id: "nav_cookbooks", target: "christmas_cookbook" } },
  { label: "21denní výzva", href: EXTERNAL_LINKS.challenge, cta: { id: "nav_challenge", target: "challenge_21_day" } },
  // Being prepared, so this leads to the page that describes it and says
  // when it starts, not to a checkout.
  { label: "Osobní program", href: PERSONAL_PROGRAM_PATH, cta: { id: "nav_personal_program", target: "personal_support" } },
  { label: "Zdarma", href: "/zdarma" },
  { label: "Blog", href: "/blog" },
  { label: "O nás", href: "/o-nas" },
];

export const HERO_PRIMARY_CTA = { label: "Mrknout na jídelníček", href: EXTERNAL_LINKS.mealPlan };
export const HERO_SECONDARY_CTA = { label: "Poznat Fit Talíř", href: EXTERNAL_LINKS.app };
