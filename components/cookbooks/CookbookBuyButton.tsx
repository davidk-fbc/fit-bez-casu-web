import { Button } from "@/components/Button";
import { ctaAttrs } from "@/lib/analytics/cta";
import type { CtaLocation } from "@/lib/analytics/cta";
import { resolveCookbookCheckout } from "@/lib/cookbooks/checkout";
import { COOKBOOK_BUY_LABEL } from "@/lib/cookbooks/vanocni-kucharka";

type CookbookBuyButtonProps = {
  /** The real checkout URL, or null while it is still missing. */
  href: string | null;
  /** Stable id for this particular button - never generated. */
  id: string;
  /** Which of the buy surfaces this is. */
  location: Extract<
    CtaLocation,
    | "cookbook_hero"
    | "cookbook_after_preview"
    | "cookbook_bonuses"
    | "cookbook_contents"
    | "cookbook_audience"
    | "cookbook_final_cta"
    | "cookbook_sticky"
  >;
  className?: string;
};

/**
 * One of the buy buttons on the Vánoční kuchařka page.
 *
 * All of them carry the same label and the same price, and all of them lead
 * to the same order. They differ only in `id`/`location`, which is what lets
 * the report tell the hero button from the one under the contents and from
 * the closing offer. The click pushes `cta_click` through the site's
 * existing delegated listener (components/analytics/cta-tracking.tsx) and
 * nothing else - no `purchase` event is sent from a button, because a click
 * is not a purchase.
 *
 * WITH AND WITHOUT A CHECKOUT URL
 * -------------------------------
 * The button looks finished either way: same label, same size, same place
 * in the layout. Without a URL it is simply inactive - disabled for the
 * mouse, for the keyboard and for a screen reader - and it carries no
 * "coming soon" note, because this is a sales page, not a status page.
 * Filling in CHRISTMAS_COOKBOOK_CHECKOUT_URL turns every one of them into a
 * live link at once; nothing else on the page changes.
 */
export function CookbookBuyButton({ href, id, location, className = "" }: CookbookBuyButtonProps) {
  const checkout = resolveCookbookCheckout(href);
  // The label is a sentence, not a word, so it has to be allowed to wrap:
  // on a 390 px phone it breaks into two lines, and centred, balanced text
  // with tight leading is what makes that read as a button rather than as
  // a label that outgrew its box.
  const sharedClasses = `min-h-14 justify-center text-balance px-6 py-4 text-center text-base font-bold leading-snug sm:px-8 sm:text-lg ${className}`;

  if (!checkout.active) {
    return (
      <button
        type="button"
        disabled
        aria-disabled="true"
        className={`inline-flex cursor-not-allowed items-center justify-center gap-2 rounded-full text-white opacity-55 shadow-[0_18px_45px_-14px_rgba(139,60,249,0.45)] ${sharedClasses}`}
        style={{ background: "var(--gradient-brand)" }}
      >
        {COOKBOOK_BUY_LABEL}
      </button>
    );
  }

  return (
    <Button
      href={checkout.href}
      target={checkout.external ? "_blank" : undefined}
      rel={checkout.external ? "noopener noreferrer" : undefined}
      {...ctaAttrs({ id, location, target: "christmas_cookbook" })}
      variant="gradient"
      withArrow={false}
      className={`shadow-[0_18px_45px_-14px_rgba(139,60,249,0.65)] transition hover:scale-[1.02] ${sharedClasses}`}
    >
      {COOKBOOK_BUY_LABEL}
    </Button>
  );
}
