/**
 * The order page for the Vánoční kuchařka (197 Kč).
 *
 * The cookbook is sold through SimpleShop, but the order itself happens on
 * our own domain: every buy button on the sales page leads to the path
 * below, and that page embeds SimpleShop's own form. The address bar stays
 * on web.fitbezcasu.cz while she fills it in; the payment gateway takes
 * over only once she submits, which is SimpleShop's part.
 *
 * Deliberately a module of its own: lib/links.ts reads the path from here to
 * point the buy buttons at it, and what it pulls in is the cookbook's own
 * copy module (plain constants) and two types, which compile away - so
 * lib/links.ts stays importable from everywhere without dragging anything
 * runtime-heavy in.
 */
import type { BeginCheckout } from "@/lib/analytics/checkout";
import {
  COOKBOOK_PRICE_AMOUNT,
  COOKBOOK_PRICE_CURRENCY,
} from "@/lib/cookbooks/vanocni-kucharka";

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
 * Jak se tenhle produkt jmenuje v měření. Je to týž řetězec jako GA4
 * `item_id` níž a jako klíč v lib/purchases/products.ts, protože jedna
 * objednávka, jedna položka v reportu a jedno pravidlo na serveru musí
 * mluvit o tomtéž produktu.
 */
export const COOKBOOK_PRODUCT_KEY = "vanocni-kucharka";

/**
 * Everything the order page says in its own words. It is three lines: she
 * arrived having already decided, so the page has nothing left to sell and
 * the form should start as high up the screen as it can.
 */
export const COOKBOOK_ORDER_PAGE = {
  heading: "Dokonči objednávku",
  product: "Vánoční kuchařka Fit bez času",
} as const;

/**
 * What the order page reports to GA4 the moment SimpleShop's form really is
 * in front of her - see lib/analytics/checkout.ts for the event itself, and
 * components/cookbooks/SimpleShopForm.tsx for what counts as "really".
 *
 * The price is the page's own constant, not a number typed again here, so
 * the report and the sales page can never disagree about what the cookbook
 * costs. What SimpleShop charges is still SimpleShop's to say: if the two
 * ever part ways, this is measurement being wrong, not the order.
 */
export const COOKBOOK_BEGIN_CHECKOUT = {
  currency: COOKBOOK_PRICE_CURRENCY,
  value: COOKBOOK_PRICE_AMOUNT,
  items: [
    {
      item_id: COOKBOOK_PRODUCT_KEY,
      item_name: COOKBOOK_ORDER_PAGE.product,
      item_category: "kucharky",
      price: COOKBOOK_PRICE_AMOUNT,
      quantity: 1,
    },
  ],
} as const satisfies BeginCheckout;
