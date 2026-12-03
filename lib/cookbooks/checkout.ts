import { CHRISTMAS_COOKBOOK_CHECKOUT_URL } from "@/lib/links";

/**
 * The two states every buy button on the cookbook page can be in.
 *
 * There is one switch for the whole page - CHRISTMAS_COOKBOOK_CHECKOUT_URL
 * in lib/links.ts - and this resolves it. Launching the sale is filling in
 * that one line: no copy to rewrite, no button to move, no component to
 * edit. Both states are exercised in the page's test, because the state we
 * are not currently in is the one that would break unnoticed.
 */
export type CookbookCheckout =
  | { active: true; href: string; external: boolean }
  | { active: false; href: null; external: false };

export function resolveCookbookCheckout(
  url: string | null = CHRISTMAS_COOKBOOK_CHECKOUT_URL,
): CookbookCheckout {
  if (!url) {
    // Inactive, never a fake link: no "#", and never another product's cart.
    return { active: false, href: null, external: false };
  }

  return { active: true, href: url, external: url.startsWith("https://") };
}
