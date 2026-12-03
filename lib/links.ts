// Central source of truth for external product links used across the site.
export const EXTERNAL_LINKS = {
  app: "https://fittalir.fitbezcasu.cz/",
  mealPlan: "https://www.fitbezcasu.cz/jidelnicek-pro-zdrave-hubnuti",
  community: "https://www.fitbezcasu.cz/komunita-fit-bez-casu",
  challenge: "https://www.fitbezcasu.cz/21dennivyzva",
} as const;

// Shared by every purchase button on the Christmas cookbook page.
export const CHRISTMAS_COOKBOOK_CHECKOUT_URL: string | null =
  "https://form.simpleshop.cz/LrpNl/buy/";
