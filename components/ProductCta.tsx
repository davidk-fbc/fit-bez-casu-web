import { Button } from "./Button";
import { Container } from "./Container";
import { ForkKnifeIcon } from "./icons";
import { EXTERNAL_LINKS } from "@/lib/links";
import { ctaAttrs } from "@/lib/analytics/cta";
import type { CtaMark } from "@/lib/analytics/cta";

// Was CommunityCta. The paid community it used to sell is discontinued, so
// the defaults now promote Fit Talíř - the product every one of these blocks
// should fall back to when a page does not pass its own copy. The name
// change is the point: a block called CommunityCta with Fit Talíř defaults
// would read as a bug to the next person.
type ProductCtaProps = {
  title?: string;
  description?: string;
  buttonLabel?: string;
  href?: string;
  /**
   * Stacks the icon above the text below `sm`, so a long heading gets the
   * block's full inner width instead of sharing a row with the icon.
   * Opt-in: every other use keeps the icon beside the text at all widths.
   */
  stackOnMobile?: boolean;
  /** Small print under the button, e.g. that no card is needed. */
  note?: string;
  /** Only the homepage's closing CTA is measured; the blog and /o-nás uses are not. */
  cta?: CtaMark;
};

export function ProductCta({
  title = "Zjednoduš si každodenní stravování s Fit Talířem",
  description = "Získávej inspiraci na jídlo, objevuj nové recepty a měj přehled o svém stravování. Jednoduše, i když máš nabitý den.",
  buttonLabel = "Vyzkoušet Fit Talíř na 5 dní zdarma",
  href = EXTERNAL_LINKS.app,
  note,
  stackOnMobile = false,
  cta = { id: "product_cta_fit_talir", location: "shared_product_cta", target: "fit_talir" },
}: ProductCtaProps = {}) {
  return (
    <Container>
      <div
        className="relative overflow-hidden rounded-[2rem] px-8 py-12 sm:px-12 sm:py-14"
        style={{ background: "radial-gradient(120% 160% at 100% 0%, #34179a 0%, #150746 55%, #0a0322 100%)" }}
      >
        <div className="pointer-events-none absolute -right-16 -top-24 h-96 w-96 rounded-full bg-[var(--color-accent-purple)] opacity-40 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 left-1/4 h-64 w-64 rounded-full bg-[var(--color-accent-blue)] opacity-20 blur-3xl" />
        <div className="relative flex flex-col items-start gap-8 sm:flex-row sm:items-center sm:justify-between">
          <div className={`flex items-start gap-5${stackOnMobile ? " flex-col sm:flex-row" : ""}`}>
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-[var(--color-border-dark)]">
              <ForkKnifeIcon className="h-6 w-6 text-white" />
            </div>
            <div className="flex flex-col gap-2">
              <h2 className="text-2xl font-bold leading-tight text-white sm:text-3xl">
                {title}
              </h2>
              <p className="max-w-md text-sm leading-relaxed text-[var(--color-text-on-dark-muted)] sm:text-base">
                {description}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-col items-start gap-2 sm:items-end">
            <Button href={href} {...ctaAttrs(cta)} variant="gradient" className="px-7 py-3.5">
              {buttonLabel}
            </Button>
            {note && (
              <p className="text-xs leading-relaxed text-[var(--color-text-on-dark-muted)]">{note}</p>
            )}
          </div>
        </div>
      </div>
    </Container>
  );
}
