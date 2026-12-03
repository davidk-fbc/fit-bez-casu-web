"use client";

import { useEffect, useState } from "react";
import { CookbookBuyButton } from "@/components/cookbooks/CookbookBuyButton";
import { resolveCookbookCheckout } from "@/lib/cookbooks/checkout";

type CookbookStickyBuyBarProps = {
  /** The real checkout URL, or null while it is still missing. */
  href: string | null;
  /** Element that holds the hero's buy button. */
  heroCtaId: string;
  /** Element that holds the closing offer's buy button. */
  closingCtaId: string;
};

/**
 * The buy button, kept within reach of a thumb on a phone.
 *
 * Why it exists: this page is around 14 000 px tall on a 390 px phone -
 * some sixteen screens. Five buy buttons still leave stretches where
 * somebody decides mid-section and then has to go hunting for where the
 * thing is actually bought. The bar removes that hunt.
 *
 * Why it is empty today: it renders nothing at all unless the checkout is
 * really configured. A grey, disabled button glued across the bottom of
 * every screen looks like a broken site, and it would be the one part of
 * the page that cannot be ignored. So the bar follows the same single
 * switch as everything else - fill in CHRISTMAS_COOKBOOK_CHECKOUT_URL and
 * it starts appearing on its own, with no further edit here.
 *
 * It shows only between the two ends of the page: once the hero's button
 * has scrolled away, and not while the closing offer is on screen, where
 * it would sit on top of the button it duplicates. Phones only (md:hidden)
 * - on a desktop the page is half as tall and a fixed bar just eats the
 * viewport.
 *
 * Its clicks report `cta_click` from their own location, `cookbook_sticky`,
 * so the report can tell a sale made from the bar from one made in a
 * section she had just read.
 */
export function CookbookStickyBuyBar({ href, heroCtaId, closingCtaId }: CookbookStickyBuyBarProps) {
  const [visible, setVisible] = useState(false);
  const active = resolveCookbookCheckout(href).active;

  useEffect(() => {
    if (!active) return;

    const hero = document.getElementById(heroCtaId);
    const closing = document.getElementById(closingCtaId);
    if (!hero || !closing) return;

    // Both ends are watched at once: the bar belongs to the middle of the
    // page, so it is on only while neither of the real buttons is in view.
    const onScreen = new Map<Element, boolean>([
      [hero, true],
      [closing, false],
    ]);
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) onScreen.set(entry.target, entry.isIntersecting);
        setVisible(!onScreen.get(hero) && !onScreen.get(closing));
      },
      // The closing button counts as "in view" slightly before it really
      // is, so the bar is gone by the time she reads the last offer.
      { rootMargin: "0px 0px 120px 0px" },
    );
    observer.observe(hero);
    observer.observe(closing);
    return () => observer.disconnect();
  }, [active, heroCtaId, closingCtaId]);

  // Not launched yet: nothing is rendered, not even a hidden element.
  if (!active || !visible) return null;

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[#ecdfd2] bg-[#fffaf4]/95 px-4 pb-[max(0.85rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-12px_32px_-18px_rgba(60,30,80,0.55)] backdrop-blur md:hidden"
    >
      <CookbookBuyButton
        href={href}
        id="cookbook_sticky_buy"
        location="cookbook_sticky"
        className="w-full"
      />
    </div>
  );
}
