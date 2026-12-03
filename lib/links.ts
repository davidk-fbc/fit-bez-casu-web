// Central source of truth for external product links used across the site.
export const EXTERNAL_LINKS = {
  app: "https://fittalir.fitbezcasu.cz/",
  mealPlan: "https://www.fitbezcasu.cz/jidelnicek-pro-zdrave-hubnuti",
  community: "https://www.fitbezcasu.cz/komunita-fit-bez-casu",
  challenge: "https://www.fitbezcasu.cz/21dennivyzva",
} as const;

/**
 * THE one configuration place for the Vánoční kuchařka order link (197 Kč).
 *
 * Checked before this was written: this project has no checkout of its own
 * for the cookbook. Every paid product above is sold on an external page
 * (www.fitbezcasu.cz / fittalir.fitbezcasu.cz), and the only other purchase
 * links on the site come from the private-pages CMS (`salesLinks` in
 * lib/private-pages.ts), which has no entry for a cookbook either.
 *
 * So the real order URL is an input this page is still missing. Until it is
 * filled in here - one line, nowhere else - the sales page deliberately
 * renders its three buy buttons as inactive: no "#", and never another
 * product's cart, which would sell the wrong thing to someone who came for
 * the cookbook. Set it to the real checkout URL and all three buttons (hero,
 * contents, closing offer) become live links at once - the copy, the layout
 * and the buttons themselves are already final, so launching the sale is
 * this line plus a deploy. See lib/cookbooks/checkout.ts for the resolver
 * both states go through.
 */
export const CHRISTMAS_COOKBOOK_CHECKOUT_URL: string | null = null;
