import { CHRISTMAS_COOKBOOK_ORDER_PATH } from "./cookbooks/order";

// Central source of truth for external product links used across the site.
export const EXTERNAL_LINKS = {
  app: "https://fittalir.fitbezcasu.cz/",
  mealPlan: "https://www.fitbezcasu.cz/jidelnicek-pro-zdrave-hubnuti",
  challenge: "https://www.fitbezcasu.cz/21dennivyzva",
} as const;

// The paid Komunita Fit bez času (197 Kč/month) is no longer sold, so the
// site must not link to its sales page from anywhere. The constant is gone
// rather than emptied, so a new reference fails to compile instead of
// quietly shipping a link to a product that cannot be bought. Existing
// members keep their access - that lives in the product, not in this file.

/**
 * THE one configuration place for where the Vánoční kuchařka (197 Kč) is
 * ordered. Every buy button on the sales page and the sticky bar on a phone
 * read this one line.
 *
 * It points at a page of our own, not at SimpleShop. The order form on
 * /objednavka/vanocni-kucharka is SimpleShop's, embedded into our page, so
 * the address bar stays on web.fitbezcasu.cz while she fills it in and only
 * the payment gateway after submitting is theirs. Linking her straight to
 * form.simpleshop.cz would change brand in the address bar at the exact
 * moment she is asked for her e-mail and her money. The path itself lives
 * next to the form key in lib/cookbooks/order.ts, so the route, the buttons
 * and the order page cannot drift apart.
 *
 * The type stays `string | null` because the not-launched state is real and
 * still has to work: set this to null and all five buy buttons go inactive
 * and the sticky bar disappears - no "#", and never another product's cart,
 * which would sell the wrong thing to somebody who came for the cookbook.
 * Both states are exercised in the page's test. See
 * lib/cookbooks/checkout.ts for the resolver they go through.
 */
export const CHRISTMAS_COOKBOOK_CHECKOUT_URL: string | null = CHRISTMAS_COOKBOOK_ORDER_PATH;
