import { Button } from "@/components/Button";
import { ctaAttrs } from "@/lib/analytics/cta";
import type { CtaLocation } from "@/lib/analytics/cta";
import { COOKBOOK_BUY_LABEL, COOKBOOK_PENDING_SALE_NOTE } from "@/lib/cookbooks/vanocni-kucharka";

type CookbookBuyButtonProps = {
  /** The real checkout URL, or null while it is still missing. */
  href: string | null;
  /** Stable id for this particular button - never generated. */
  id: string;
  /** Which of the three buy surfaces this is. */
  location: Extract<CtaLocation, "cookbook_hero" | "cookbook_menu" | "cookbook_final_cta">;
  className?: string;
};

/**
 * One of the three buy buttons on the Vánoční kuchařka page.
 *
 * All three carry the same label and the same price, and all three lead to
 * the same order. They differ only in `id`/`location`, which is what lets
 * the report tell the hero button from the one next to the menu and from
 * the closing offer. The click pushes `cta_click` through the site's
 * existing delegated listener (components/analytics/cta-tracking.tsx) and
 * nothing else - no `purchase` event is sent from a button, because a click
 * is not a purchase.
 *
 * While lib/links.ts has no checkout URL yet, the button renders inactive
 * instead of pointing at "#" or at another product's cart.
 */
export function CookbookBuyButton({ href, id, location, className = "" }: CookbookBuyButtonProps) {
  const sharedClasses = `min-h-14 justify-center px-8 py-4 text-base font-bold sm:text-lg ${className}`;

  if (!href) {
    const noteId = `${id}-pending`;

    return (
      <div className="flex min-w-0 flex-col gap-2">
        <button
          type="button"
          disabled
          aria-describedby={noteId}
          className={`inline-flex cursor-not-allowed items-center gap-2 rounded-full bg-[#e3dbef] text-[#574d6b] ${sharedClasses}`}
        >
          {COOKBOOK_BUY_LABEL}
        </button>
        <p id={noteId} className="text-sm leading-relaxed text-[var(--color-text-muted)]">
          {COOKBOOK_PENDING_SALE_NOTE}
        </p>
      </div>
    );
  }

  const external = href.startsWith("https://");

  return (
    <Button
      href={href}
      target={external ? "_blank" : undefined}
      rel={external ? "noopener noreferrer" : undefined}
      {...ctaAttrs({ id, location, target: "christmas_cookbook" })}
      variant="gradient"
      className={`shadow-[0_18px_45px_-14px_rgba(139,60,249,0.65)] transition hover:scale-[1.02] ${sharedClasses}`}
    >
      {COOKBOOK_BUY_LABEL}
    </Button>
  );
}
