/**
 * The order page for the Vánoční kuchařka (197 Kč).
 *
 * The cookbook is sold through SimpleShop, but the order itself happens on
 * our own domain: every buy button on the sales page leads to the path
 * below, and that page embeds SimpleShop's own form. The address bar stays
 * on web.fitbezcasu.cz while she fills it in; the payment gateway takes
 * over only once she submits, which is SimpleShop's part.
 *
 * Deliberately a module of its own, with no imports: lib/links.ts reads the
 * path from here to point the buy buttons at it, and lib/links.ts must stay
 * importable from everywhere without dragging anything else in.
 */

/** Where every buy button leads. Must match the route folder below /app. */
export const CHRISTMAS_COOKBOOK_ORDER_PATH = "/objednavka/vanocni-kucharka";

/**
 * The SimpleShop form for this one product, as the form's own URL spells it
 * (https://form.simpleshop.cz/LrpNl/buy/) - case-sensitive, and checked
 * against the form's page: it sells "Vánoční kuchařka Fit bez času" for
 * 197 Kč. Another key here would take the order for another product, so it
 * is written once, here, and nowhere else.
 */
export const CHRISTMAS_COOKBOOK_SIMPLESHOP_FORM_KEY = "LrpNl";

/**
 * Everything the order page says in its own words. It is three lines: she
 * arrived having already decided, so the page has nothing left to sell and
 * the form should start as high up the screen as it can.
 */
export const COOKBOOK_ORDER_PAGE = {
  heading: "Dokonči objednávku",
  product: "Vánoční kuchařka Fit bez času",
} as const;
