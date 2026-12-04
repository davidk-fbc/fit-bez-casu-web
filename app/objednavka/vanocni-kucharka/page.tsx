import type { Metadata } from "next";
import Image from "next/image";
import { CheckoutAttribution } from "@/components/analytics/checkout-attribution";
import { SimpleShopForm } from "@/components/cookbooks/SimpleShopForm";
import {
  CHRISTMAS_COOKBOOK_SIMPLESHOP_FORM_KEY,
  COOKBOOK_BEGIN_CHECKOUT,
  COOKBOOK_ORDER_PAGE,
  COOKBOOK_PRODUCT_KEY,
} from "@/lib/cookbooks/order";
import { SITE_NAME } from "@/lib/seo";

/**
 * Where the cookbook is actually ordered.
 *
 * Every buy button on the sales page leads here (one line in lib/links.ts),
 * and the form below is SimpleShop's own - see
 * components/cookbooks/SimpleShopForm.tsx for how it is embedded and why the
 * address bar has to stay on our domain while she fills it in.
 *
 * WHAT IS DELIBERATELY NOT ON THIS PAGE
 * -------------------------------------
 * The site header, the footer and the sales page's own cover, sections and
 * sticky buy bar. Selling already happened; from here she has exactly one
 * thing left to do, and a main navigation, another product or a second buy
 * button would only offer her a way out of a half-filled order. The page is
 * the brand, the heading, the product name and the form - in that order, so
 * that on a phone the first field is reached with no scrolling to speak of.
 *
 * WHAT IT MEASURES
 * ----------------
 * One event: `begin_checkout`, once SimpleShop's form has actually rendered
 * - not when this page opens, because a form that failed to load is not a
 * checkout that began. Direct arrivals count the same as clicks from the
 * sales page; the two are told apart by the `cta_click` that precedes one
 * and not the other. See lib/analytics/checkout.ts.
 *
 * Nothing here reports a `purchase`. Opening an order form is not a
 * purchase, and what she actually buys is SimpleShop's to report.
 */

export const metadata: Metadata = {
  title: `${COOKBOOK_ORDER_PAGE.heading} | ${SITE_NAME}`,
  // A checkout has no business in search results: it is a step of a
  // purchase, not a page anyone should land on cold. It is also kept out of
  // the sitemap (app/sitemap.ts lists its URLs one by one), while robots.txt
  // deliberately does not block it - a blocked page is a page whose noindex
  // is never read.
  robots: { index: false, follow: false },
};

export default function ChristmasCookbookOrderPage() {
  return (
    <main className="flex-1 bg-[#fffaf4]">
      <div className="mx-auto w-full max-w-2xl px-6 pb-16 pt-7 sm:px-8 sm:pt-10 sm:pb-20">
        {/* The one piece of brand left on the page. A checkout without it
            reads as somebody else's form, which is the worst possible moment
            for that. Deliberately not a link: there is nowhere to go from
            here but through the form. */}
        <div className="flex items-center justify-center gap-2.5">
          <span className="relative h-9 w-9 shrink-0 overflow-hidden rounded-full sm:h-10 sm:w-10">
            <Image src="/images/brand/logo-fbc.png" alt="" fill sizes="40px" className="object-contain" />
          </span>
          <span className="whitespace-nowrap text-xl font-extrabold tracking-tight text-[var(--color-text)] sm:text-2xl">
            {SITE_NAME}
          </span>
        </div>

        {/* Smaller than the sales page's hero on purpose. Nothing is being
            sold here, so the type only has to say where she is. */}
        <h1 className="mt-6 text-balance text-center text-3xl font-bold leading-[1.1] tracking-[-0.03em] text-[var(--color-text)] sm:mt-8 sm:text-4xl">
          {COOKBOOK_ORDER_PAGE.heading}
        </h1>
        <p className="mt-2 text-center text-lg font-semibold text-[var(--color-text-muted)] sm:text-xl">
          {COOKBOOK_ORDER_PAGE.product}
        </p>

        {/* What the price buys, in four lines. Not a sales section: the
            decision is made, and this is here because the offer is three
            PDFs while the form names one product - somebody who clicked an
            ad promising two bonuses has to see them on the page where she
            pays. Kept small and flat on purpose, so the first field is
            still within reach on a phone. */}
        <div className="mt-6 rounded-[var(--radius-card)] border border-[#ecdfd2] bg-white px-5 py-5 sm:mt-7 sm:px-6">
          <p className="text-sm font-bold uppercase tracking-[0.08em] text-[var(--color-accent-purple)]">
            {COOKBOOK_ORDER_PAGE.summaryTitle}
          </p>
          <ul className="mt-3 space-y-2">
            {COOKBOOK_ORDER_PAGE.summaryItems.map((item) => (
              <li key={item} className="flex gap-2.5 text-base leading-relaxed text-[var(--color-text)]">
                <span aria-hidden="true" className="mt-0.5 shrink-0 text-[var(--color-accent-purple)]">
                  ✓
                </span>
                <span className="min-w-0">{item}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 border-t border-[var(--color-border-light)] pt-4 text-sm leading-relaxed text-[var(--color-text-muted)]">
            {COOKBOOK_ORDER_PAGE.delivery}
          </p>
        </div>

        {/* From here down it is SimpleShop's form. We give it room and the
            distance from the heading, and style nothing inside it. */}
        <div className="mt-7 sm:mt-9">
          <SimpleShopForm
            formKey={CHRISTMAS_COOKBOOK_SIMPLESHOP_FORM_KEY}
            beginCheckout={COOKBOOK_BEGIN_CHECKOUT}
          />
        </div>

        {/* Nic nevykresluje a nic neměří. Jen řekne našemu serveru, kdo se
            dívá na formulář - GA4 client_id, _fbp, UTM a stav souhlasu -
            protože až webhook o zaplacení přijde, nebude to vědět nikdo.
            Viz components/analytics/checkout-attribution.tsx. */}
        <CheckoutAttribution productKey={COOKBOOK_PRODUCT_KEY} />

        {/* Checked in the form's own output: the only link inside it goes to
            SimpleShop.cz, so without this line there is no way from a
            half-finished order to our terms. Hence these two, and nothing
            else. */}
        <div className="mt-12 border-t border-[var(--color-border-light)] pt-5 text-center text-xs leading-relaxed text-[var(--color-text-muted)]">
          <a
            href="https://fittalir.fitbezcasu.cz/obchodni-podminky"
            className="underline underline-offset-4 transition hover:text-[var(--color-text)]"
          >
            Obchodní podmínky
          </a>
          <span aria-hidden="true" className="px-2">
            ·
          </span>
          <a
            href="https://fittalir.fitbezcasu.cz/ochrana-osobnich-udaju"
            className="underline underline-offset-4 transition hover:text-[var(--color-text)]"
          >
            Ochrana osobních údajů
          </a>
        </div>
      </div>
    </main>
  );
}
