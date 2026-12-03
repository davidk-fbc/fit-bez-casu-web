import type { Metadata } from "next";
import Image from "next/image";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Container } from "@/components/Container";
import { JsonLd } from "@/components/JsonLd";
import { PlaceholderImage } from "@/components/PlaceholderImage";
import { CookbookBuyButton } from "@/components/cookbooks/CookbookBuyButton";
import { CookbookPreviewGallery } from "@/components/cookbooks/CookbookPreviewGallery";
import { ctaAttrs } from "@/lib/analytics/cta";
import { resolveCookbookAssets } from "@/lib/cookbooks/assets";
import {
  COOKBOOK_CLOSING,
  COOKBOOK_CONTENTS,
  COOKBOOK_CONTENTS_HEADING,
  COOKBOOK_FAQ,
  COOKBOOK_FAQ_HEADING,
  COOKBOOK_HERO,
  COOKBOOK_PAGE_DESCRIPTION,
  COOKBOOK_PAGE_TITLE,
  COOKBOOK_PLAN,
  COOKBOOK_PREVIEW_ANCHOR,
  COOKBOOK_PREVIEW_SECTION,
  COOKBOOK_PRICE_AMOUNT,
  COOKBOOK_PRICE_CURRENCY,
  COOKBOOK_PRICE_WITH_NOTE,
} from "@/lib/cookbooks/vanocni-kucharka";
import { CHRISTMAS_COOKBOOK_CHECKOUT_URL } from "@/lib/links";
import { CHRISTMAS_COOKBOOK_PATH } from "@/lib/navigation";
import { DEFAULT_OG_IMAGE, SITE_NAME } from "@/lib/seo";
import {
  absoluteUrl,
  getBreadcrumbListSchema,
  getFaqPageSchema,
  getPageSchema,
  getProductSchema,
} from "@/lib/structured-data";

const PAGE_URL = absoluteUrl(CHRISTMAS_COOKBOOK_PATH);

// Resolved once, at build time - this page is static. `available` is read
// from /public, so each slot below either has the real export from the final
// cookbook PDF or says which one is missing. See lib/cookbooks/assets.ts.
const ASSETS = resolveCookbookAssets();

// The share preview is meant to carry the real cover. Until that crop
// exists, the site's default image is used rather than a URL that 404s in
// every social preview - one file at ASSETS.ogImage.src switches it over.
const SHARE_IMAGE = ASSETS.ogImage.available
  ? {
      url: ASSETS.ogImage.src,
      width: ASSETS.ogImage.width,
      height: ASSETS.ogImage.height,
      alt: ASSETS.ogImage.alt,
    }
  : DEFAULT_OG_IMAGE;

export const metadata: Metadata = {
  title: COOKBOOK_PAGE_TITLE,
  description: COOKBOOK_PAGE_DESCRIPTION,
  alternates: {
    canonical: PAGE_URL,
  },
  openGraph: {
    title: COOKBOOK_PAGE_TITLE,
    description: COOKBOOK_PAGE_DESCRIPTION,
    url: PAGE_URL,
    siteName: SITE_NAME,
    locale: "cs_CZ",
    type: "website",
    images: [SHARE_IMAGE],
  },
  // The layout declares one site-wide `twitter` object and Next replaces
  // nested metadata rather than merging it, so a page with its own share
  // image has to repeat the card here - otherwise X would keep showing the
  // site's default picture for a page that has the cookbook's own cover.
  twitter: {
    card: "summary_large_image",
    title: COOKBOOK_PAGE_TITLE,
    description: COOKBOOK_PAGE_DESCRIPTION,
    images: [SHARE_IMAGE],
  },
};

const PAGE_SCHEMA = getPageSchema({
  type: "WebPage",
  path: CHRISTMAS_COOKBOOK_PATH,
  name: COOKBOOK_PAGE_TITLE,
  description: COOKBOOK_PAGE_DESCRIPTION,
  breadcrumbPath: CHRISTMAS_COOKBOOK_PATH,
});

const BREADCRUMB_SCHEMA = getBreadcrumbListSchema(CHRISTMAS_COOKBOOK_PATH, [
  { name: "Domů", path: "/" },
  { name: "Kuchařky", path: CHRISTMAS_COOKBOOK_PATH },
  { name: "Vánoční kuchařka", path: CHRISTMAS_COOKBOOK_PATH },
]);

const FAQ_SCHEMA = getFaqPageSchema(CHRISTMAS_COOKBOOK_PATH, COOKBOOK_FAQ);

// Product carries an Offer only once there is a real checkout and a real
// cover to show for it - see lib/structured-data.ts.
const PRODUCT_SCHEMA = ASSETS.cover.available
  ? getProductSchema({
      path: CHRISTMAS_COOKBOOK_PATH,
      name: COOKBOOK_HERO.title,
      description: COOKBOOK_PAGE_DESCRIPTION,
      image: absoluteUrl(ASSETS.cover.src),
      price: COOKBOOK_PRICE_AMOUNT,
      priceCurrency: COOKBOOK_PRICE_CURRENCY,
      ...(CHRISTMAS_COOKBOOK_CHECKOUT_URL ? { offerUrl: CHRISTMAS_COOKBOOK_CHECKOUT_URL } : {}),
    })
  : null;

export default function ChristmasCookbookPage() {
  return (
    <>
      <JsonLd data={PAGE_SCHEMA} />
      <JsonLd data={BREADCRUMB_SCHEMA} />
      <JsonLd data={FAQ_SCHEMA} />
      {PRODUCT_SCHEMA && <JsonLd data={PRODUCT_SCHEMA} />}
      <Header />

      <main className="min-w-0 flex-1 overflow-x-clip bg-[#fffaf4]">
        {/* 1. First screen. On a phone the name, the promise, the price and
            the button all come before the cover, because the text column is
            the first child; on a desktop the cover sits beside them. */}
        <section className="relative overflow-hidden bg-[linear-gradient(175deg,#fdf6ec_0%,#faf2ff_62%,#f6edff_100%)] py-16 sm:py-20 lg:py-24">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 -top-32 h-[30rem] w-[30rem] rounded-full bg-[var(--color-accent-purple)] opacity-[0.12] blur-3xl"
          />
          <Container className="relative">
            <div className="grid min-w-0 items-center gap-12 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-16">
              <div className="min-w-0">
                <h1 className="text-balance text-4xl font-bold leading-[1.08] tracking-[-0.03em] text-[var(--color-text)] sm:text-5xl lg:text-[3.4rem]">
                  {COOKBOOK_HERO.title}
                </h1>
                <p className="mt-6 text-balance text-xl font-semibold leading-snug text-[var(--color-text)] sm:text-2xl">
                  {COOKBOOK_HERO.promise}
                </p>
                <p className="mt-5 max-w-xl text-base leading-relaxed text-[var(--color-text-muted)] sm:text-lg">
                  {COOKBOOK_HERO.intro}
                </p>

                <p className="mt-8 text-2xl font-bold text-[var(--color-text)] sm:text-3xl">
                  {COOKBOOK_PRICE_WITH_NOTE}
                </p>

                <div className="mt-6 flex flex-col items-stretch gap-4 sm:flex-row sm:items-center">
                  <CookbookBuyButton
                    href={CHRISTMAS_COOKBOOK_CHECKOUT_URL}
                    id="cookbook_hero_buy"
                    location="cookbook_hero"
                  />
                  <a
                    href={`#${COOKBOOK_PREVIEW_ANCHOR}`}
                    {...ctaAttrs({
                      id: "cookbook_hero_preview_link",
                      location: "cookbook_preview",
                      target: "christmas_cookbook",
                    })}
                    className="inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-sm text-base font-semibold text-[var(--color-accent-purple)] underline decoration-[var(--color-accent-purple)]/35 underline-offset-4 transition hover:decoration-[var(--color-accent-purple)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--color-accent-purple)] sm:text-lg"
                  >
                    {COOKBOOK_HERO.previewLinkLabel}
                  </a>
                </div>

                <p className="mt-5 text-sm font-medium text-[var(--color-text-muted)] sm:text-base">
                  {COOKBOOK_HERO.formatNote}
                </p>
              </div>

              <div className="min-w-0">
                <figure className="relative mx-auto w-full max-w-[22rem] sm:max-w-[26rem] lg:max-w-none">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute left-1/2 top-1/2 h-[80%] w-[86%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[linear-gradient(135deg,rgba(139,60,249,0.28),rgba(31,110,249,0.16))] blur-3xl"
                  />
                  {ASSETS.cover.available ? (
                    <Image
                      src={ASSETS.cover.src}
                      alt={ASSETS.cover.alt}
                      width={ASSETS.cover.width}
                      height={ASSETS.cover.height}
                      loading="eager"
                      fetchPriority="high"
                      sizes="(max-width: 640px) 88vw, (max-width: 1024px) 26rem, 40vw"
                      className="relative h-auto w-full rounded-[0.9rem] shadow-[0_40px_90px_-30px_rgba(60,20,90,0.55)]"
                    />
                  ) : (
                    <PlaceholderImage
                      label={ASSETS.cover.requirement}
                      tone="brand-purple"
                      className="aspect-[1240/1754] w-full rounded-[0.9rem] shadow-[0_40px_90px_-30px_rgba(60,20,90,0.45)]"
                    />
                  )}
                </figure>
              </div>
            </div>
          </Container>
        </section>

        {/* 2. What cooking from it looks like. */}
        <section
          id={COOKBOOK_PREVIEW_ANCHOR}
          aria-labelledby="cookbook-preview-heading"
          className="scroll-mt-8 bg-[#fffaf4] py-[var(--space-section)]"
        >
          <Container>
            <div className="max-w-3xl">
              <h2
                id="cookbook-preview-heading"
                className="text-balance text-3xl font-bold leading-[1.12] tracking-[-0.03em] text-[var(--color-text)] sm:text-4xl lg:text-[2.6rem]"
              >
                {COOKBOOK_PREVIEW_SECTION.heading}
              </h2>
              <p className="mt-6 text-base leading-relaxed text-[var(--color-text-muted)] sm:text-lg">
                {COOKBOOK_PREVIEW_SECTION.text}
              </p>
            </div>

            <div className="mt-12">
              <CookbookPreviewGallery
                previews={ASSETS.previews}
                zoomHint={COOKBOOK_PREVIEW_SECTION.zoomHint}
              />
            </div>
          </Container>
        </section>

        {/* 3. What is in it. Cukroví and the štědrovečerní menu are the two
            halves people buy this for, so they get the wide cards. */}
        <section
          aria-labelledby="cookbook-contents-heading"
          className="bg-[linear-gradient(180deg,#faf2ff_0%,#fdf6ec_100%)] py-[var(--space-section)]"
        >
          <Container>
            <h2
              id="cookbook-contents-heading"
              className="max-w-3xl text-balance text-3xl font-bold leading-[1.12] tracking-[-0.03em] text-[var(--color-text)] sm:text-4xl lg:text-[2.6rem]"
            >
              {COOKBOOK_CONTENTS_HEADING}
            </h2>

            <ul className="mt-12 grid min-w-0 gap-6 lg:grid-cols-5">
              {COOKBOOK_CONTENTS.map((block) => {
                const photo = ASSETS.contentPhotos[block.id];
                const major = block.weight === "major";

                return (
                  <li
                    key={block.id}
                    className={`min-w-0 overflow-hidden rounded-[var(--radius-card)] border border-[#ecdfd2] bg-white shadow-[0_22px_55px_-32px_rgba(60,30,80,0.4)] ${
                      major ? "lg:col-span-3" : "lg:col-span-2"
                    }`}
                  >
                    <div className={`relative w-full ${major ? "aspect-[16/9]" : "aspect-[4/3]"}`}>
                      {photo.available ? (
                        <Image
                          src={photo.src}
                          alt={photo.alt}
                          fill
                          sizes={major ? "(max-width: 1023px) 92vw, 55vw" : "(max-width: 1023px) 92vw, 38vw"}
                          className="object-cover"
                        />
                      ) : (
                        <PlaceholderImage label={photo.requirement} fill />
                      )}
                    </div>
                    <div className={`${major ? "p-7 sm:p-9" : "p-6 sm:p-7"}`}>
                      <h3
                        className={`text-balance font-bold leading-snug tracking-[-0.02em] text-[var(--color-text)] ${
                          major ? "text-2xl sm:text-[1.75rem]" : "text-xl sm:text-2xl"
                        }`}
                      >
                        {block.title}
                      </h3>
                      <p
                        className={`mt-4 leading-relaxed text-[var(--color-text-muted)] ${
                          major ? "text-base sm:text-lg" : "text-base"
                        }`}
                      >
                        {block.text}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Container>
        </section>

        {/* 4. The main argument: the day before. The plan page itself is
            already shown full-size in the previews above, so this one names
            the two days instead of repeating that photograph. */}
        <section
          aria-labelledby="cookbook-plan-heading"
          className="bg-[#fffaf4] py-[var(--space-section)]"
        >
          <Container>
            <div className="grid min-w-0 items-start gap-10 lg:grid-cols-2 lg:gap-16">
              <div className="min-w-0">
                <h2
                  id="cookbook-plan-heading"
                  className="text-balance text-3xl font-bold leading-[1.12] tracking-[-0.03em] text-[var(--color-text)] sm:text-4xl lg:text-[2.6rem]"
                >
                  {COOKBOOK_PLAN.heading}
                </h2>
                <p className="mt-6 text-base leading-relaxed text-[var(--color-text-muted)] sm:text-lg">
                  {COOKBOOK_PLAN.text}
                </p>
                <div className="mt-9">
                  <CookbookBuyButton
                    href={CHRISTMAS_COOKBOOK_CHECKOUT_URL}
                    id="cookbook_menu_buy"
                    location="cookbook_menu"
                  />
                </div>
              </div>

              {/* Two rows, one per day: the real plan is several sentences
                  long, so each day reads across the card instead of being
                  squeezed into a narrow column next to the other. */}
              <ul className="grid min-w-0 gap-4">
                {COOKBOOK_PLAN.days.map((day) => (
                  <li
                    key={day.day}
                    className="min-w-0 rounded-[var(--radius-card)] border border-[#e4d7f3] bg-white p-6 shadow-[0_18px_45px_-32px_rgba(60,30,80,0.4)] sm:flex sm:gap-6 sm:p-7"
                  >
                    <p className="shrink-0 text-sm font-bold uppercase tracking-[0.14em] whitespace-nowrap text-[var(--color-accent-purple)] sm:w-36 sm:pt-1">
                      {day.day}
                    </p>
                    <p className="mt-3 min-w-0 text-base leading-relaxed text-[var(--color-text)] sm:mt-0 sm:text-lg">
                      {day.task}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          </Container>
        </section>

        {/* 5. FAQ - the same dl/dt/dd shape the support pages use. */}
        <section
          aria-labelledby="cookbook-faq-heading"
          className="bg-[linear-gradient(180deg,#fdf6ec_0%,#faf2ff_100%)] py-[var(--space-section)]"
        >
          <Container className="max-w-4xl">
            <h2
              id="cookbook-faq-heading"
              className="text-balance text-3xl font-bold leading-[1.12] tracking-[-0.03em] text-[var(--color-text)] sm:text-4xl"
            >
              {COOKBOOK_FAQ_HEADING}
            </h2>
            <dl className="mt-10 divide-y divide-[var(--color-border-light)] border-y border-[var(--color-border-light)]">
              {COOKBOOK_FAQ.map((item) => (
                <div key={item.question} className="py-7">
                  <dt className="text-lg font-bold text-[var(--color-text)] sm:text-xl">{item.question}</dt>
                  <dd className="mt-3 text-base leading-relaxed text-[var(--color-text-muted)] sm:text-lg">
                    {item.answer}
                  </dd>
                </div>
              ))}
            </dl>
          </Container>
        </section>

        {/* 6. Closing offer. */}
        <section
          aria-labelledby="cookbook-closing-heading"
          className="bg-[#fffaf4] py-[var(--space-section)]"
        >
          <Container>
            <div className="relative overflow-hidden rounded-[var(--radius-card)] border border-[#e4d7f3] bg-[linear-gradient(135deg,#f7f0ff,#fdf6ec)] p-8 text-center shadow-[0_26px_60px_-34px_rgba(60,30,80,0.45)] sm:p-12 lg:p-16">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-[var(--color-accent-purple)] opacity-[0.14] blur-3xl"
              />
              <div className="relative mx-auto max-w-3xl">
                <h2
                  id="cookbook-closing-heading"
                  className="text-balance text-3xl font-bold leading-[1.12] tracking-[-0.03em] text-[var(--color-text)] sm:text-4xl lg:text-[2.6rem]"
                >
                  {COOKBOOK_CLOSING.heading}
                </h2>
                <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-[var(--color-text-muted)] sm:text-lg">
                  {COOKBOOK_CLOSING.text}
                </p>
                <p className="mt-8 text-2xl font-bold text-[var(--color-text)] sm:text-3xl">
                  {COOKBOOK_PRICE_WITH_NOTE}
                </p>
                <div className="mt-7 flex justify-center">
                  <CookbookBuyButton
                    href={CHRISTMAS_COOKBOOK_CHECKOUT_URL}
                    id="cookbook_final_buy"
                    location="cookbook_final_cta"
                    className="sm:min-w-80"
                  />
                </div>
                <p className="mt-5 text-sm font-medium text-[var(--color-text-muted)] sm:text-base">
                  {COOKBOOK_HERO.formatNote}
                </p>
              </div>
            </div>
          </Container>
        </section>
      </main>

      <Footer />
    </>
  );
}
