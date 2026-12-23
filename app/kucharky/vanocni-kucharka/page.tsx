import type { Metadata } from "next";
import Image from "next/image";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Container } from "@/components/Container";
import { JsonLd } from "@/components/JsonLd";
import { PlaceholderImage } from "@/components/PlaceholderImage";
import { CookbookBuyButton } from "@/components/cookbooks/CookbookBuyButton";
import { CookbookPreviewGallery } from "@/components/cookbooks/CookbookPreviewGallery";
import { CookbookStickyBuyBar } from "@/components/cookbooks/CookbookStickyBuyBar";
import { ctaAttrs } from "@/lib/analytics/cta";
import { resolveCookbookAssets } from "@/lib/cookbooks/assets";
import {
  COOKBOOK_AFTER_PREVIEW,
  COOKBOOK_ANATOMY,
  COOKBOOK_AUDIENCE,
  COOKBOOK_AUTHORS,
  COOKBOOK_BONUSES,
  COOKBOOK_BONUSES_ANCHOR,
  COOKBOOK_CLOSING,
  COOKBOOK_CONTENTS,
  COOKBOOK_CONTENTS_HEADING,
  COOKBOOK_FAQ,
  COOKBOOK_FAQ_HEADING,
  COOKBOOK_HERO,
  COOKBOOK_MENU_SECTION,
  COOKBOOK_NUMBERS,
  COOKBOOK_PAGE_DESCRIPTION,
  COOKBOOK_PAGE_TITLE,
  COOKBOOK_PREVIEW_ANCHOR,
  COOKBOOK_PREVIEW_SECTION,
  COOKBOOK_PRICE_AMOUNT,
  COOKBOOK_PRICE_CURRENCY,
  COOKBOOK_PRODUCT_NAME,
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

/**
 * The bonus covers that really are in /public, in the order the bonuses are
 * sold. Nothing is drawn in their place: a card without its cover is a
 * one-column card, and the hero simply shows the main cover alone. The
 * moment the exports land, both appear - here and on the bonus cards.
 */
/**
 * Závěrečná nabídka (23. 12. 2026): hlavní kuchařka v jedné široké kartě,
 * oba bonusy pod ní jako dvě rovnocenné karty. Tři sloupce vedle sebe
 * vycházely výškově nevyrovnané - kuchařka má šest položek, každý bonus
 * jednu - a půlka nejdůležitější karty byla prázdná.
 */
const [CLOSING_MAIN, ...CLOSING_BONUSES] = COOKBOOK_CLOSING.groups;

const HERO_BONUS_COVERS = COOKBOOK_BONUSES.items
  .map((bonus) => ASSETS.bonusCovers[bonus.cover])
  .filter((cover) => cover?.available);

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
      name: COOKBOOK_PRODUCT_NAME,
      description: COOKBOOK_PAGE_DESCRIPTION,
      image: absoluteUrl(ASSETS.cover.src),
      price: COOKBOOK_PRICE_AMOUNT,
      priceCurrency: COOKBOOK_PRICE_CURRENCY,
      // Absolute: the checkout is a path on this site now, and an Offer url
      // has to be a full URL for anyone reading the markup off-site.
      ...(CHRISTMAS_COOKBOOK_CHECKOUT_URL
        ? { offerUrl: absoluteUrl(CHRISTMAS_COOKBOOK_CHECKOUT_URL) }
        : {}),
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
                {/* The product's name and the whole point of the offer, in
                    the one line that is read before the headline. The
                    headline itself sells the result, so this is also where
                    somebody who arrived from an ad confirms she is on the
                    page the ad promised. */}
                <p className="inline-flex items-center rounded-full border border-[#e4d7f3] bg-white/80 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.08em] text-[var(--color-accent-purple)] sm:px-4 sm:py-2 sm:text-sm">
                  {COOKBOOK_HERO.eyebrow}
                </p>
                <h1 className="mt-6 text-balance text-4xl font-bold leading-[1.08] tracking-[-0.03em] text-[var(--color-text)] sm:text-5xl lg:text-[3.4rem]">
                  {COOKBOOK_HERO.title}
                </h1>
                <p className="mt-6 text-balance text-xl font-semibold leading-snug text-[var(--color-text)] sm:text-2xl">
                  {COOKBOOK_HERO.promise}
                </p>
                <p className="mt-5 max-w-xl text-base leading-relaxed text-[var(--color-text-muted)] sm:text-lg">
                  {COOKBOOK_HERO.intro}
                </p>

                {/* Three lines, each one a thing she can do - not a thing
                    the PDF contains. The countable facts wait until the
                    contents section, where counting is useful. */}
                <ul className="mt-7 max-w-xl space-y-3">
                  {COOKBOOK_HERO.benefits.map((benefit) => (
                    <li
                      key={benefit}
                      className="flex gap-3 text-base leading-relaxed text-[var(--color-text)] sm:text-lg"
                    >
                      <span aria-hidden="true" className="mt-1 shrink-0 text-[var(--color-accent-purple)]">
                        ✓
                      </span>
                      <span className="min-w-0">{benefit}</span>
                    </li>
                  ))}
                </ul>

                <div
                  id="cookbook-hero-cta"
                  className="mt-9 flex flex-col items-stretch gap-4 sm:flex-row sm:items-center sm:gap-6"
                >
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

                  {/* The two bonuses, shown small so the cookbook stays the
                      product. Rendered only when the real exports are in
                      /public - never as drawn stand-ins. */}
                  {HERO_BONUS_COVERS.length > 0 && (
                    <div className="relative mt-5 flex items-start justify-center gap-4">
                      {HERO_BONUS_COVERS.map((cover) => (
                        <Image
                          key={cover.id}
                          src={cover.src}
                          alt={cover.alt}
                          width={cover.width}
                          height={cover.height}
                          loading="eager"
                          sizes="(max-width: 640px) 22vw, 7rem"
                          className="h-auto w-[22%] max-w-[7rem] rounded-[0.5rem] shadow-[0_18px_40px_-20px_rgba(60,20,90,0.55)]"
                        />
                      ))}
                    </div>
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

            {/* The ask at the highest point of interest on the page: she has
                just read a whole page of the book. Before this, the next buy
                button was four sections away. */}
            <div className="mt-14 flex flex-col items-center gap-6 text-center">
              <p className="max-w-2xl text-base leading-relaxed text-[var(--color-text-muted)] sm:text-lg">
                {COOKBOOK_AFTER_PREVIEW.text}
              </p>
              <CookbookBuyButton
                href={CHRISTMAS_COOKBOOK_CHECKOUT_URL}
                id="cookbook_after_preview_buy"
                location="cookbook_after_preview"
              />
            </div>
          </Container>
        </section>

        {/* 3. The two bonuses, right after the previews - the moment the
            offer is worth the most, because she has just read a whole real
            page of the book and decided it is good. Each bonus is sold the
            way the cookbook is: what it lets her do, then the proof. */}
        <section
          id={COOKBOOK_BONUSES_ANCHOR}
          aria-labelledby="cookbook-bonuses-heading"
          className="scroll-mt-8 bg-[#faf2ff] py-[var(--space-section)]"
        >
          <Container>
            <div className="max-w-3xl">
              <h2
                id="cookbook-bonuses-heading"
                className="text-balance text-3xl font-bold leading-[1.12] tracking-[-0.03em] text-[var(--color-text)] sm:text-4xl lg:text-[2.6rem]"
              >
                {COOKBOOK_BONUSES.heading}
              </h2>
              <p className="mt-6 text-base leading-relaxed text-[var(--color-text-muted)] sm:text-lg">
                {COOKBOOK_BONUSES.text}
              </p>
            </div>

            <div className="mt-12 space-y-8">
              {COOKBOOK_BONUSES.items.map((bonus) => {
                const cover = ASSETS.bonusCovers[bonus.cover];
                const hasCover = Boolean(cover?.available);

                return (
                  <article
                    key={bonus.id}
                    className="min-w-0 rounded-[var(--radius-card)] border border-[#e4d7f3] bg-white p-7 shadow-[0_22px_55px_-32px_rgba(60,30,80,0.4)] sm:p-9 lg:p-10"
                  >
                    <div
                      className={`grid min-w-0 items-start gap-8 ${
                        hasCover ? "lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] lg:gap-12" : ""
                      }`}
                    >
                      {hasCover && cover && (
                        <Image
                          src={cover.src}
                          alt={cover.alt}
                          width={cover.width}
                          height={cover.height}
                          loading="lazy"
                          sizes="(max-width: 1023px) 60vw, 15rem"
                          className="mx-auto h-auto w-full max-w-[14rem] rounded-[0.7rem] shadow-[0_26px_55px_-26px_rgba(60,20,90,0.5)] lg:max-w-none"
                        />
                      )}

                      <div className="min-w-0">
                        <p className="inline-flex items-center rounded-full bg-[var(--color-accent-purple)]/10 px-4 py-2 text-xs font-bold uppercase tracking-[0.08em] text-[var(--color-accent-purple)] sm:text-sm">
                          {bonus.badge}
                        </p>
                        <h3 className="mt-5 text-balance text-2xl font-bold leading-snug tracking-[-0.02em] text-[var(--color-text)] sm:text-[1.75rem]">
                          {bonus.heading}
                        </h3>
                        <p className="mt-5 text-lg font-bold text-[var(--color-text)] sm:text-xl">
                          {bonus.productName}
                        </p>
                        <p className="mt-1 text-base font-medium text-[var(--color-accent-purple)]">
                          {bonus.subtitle}
                        </p>

                        {bonus.paragraphs.map((paragraph) => (
                          <p
                            key={paragraph}
                            className="mt-4 text-base leading-relaxed text-[var(--color-text-muted)] sm:text-lg"
                          >
                            {paragraph}
                          </p>
                        ))}

                        <p className="mt-7 text-base font-bold text-[var(--color-text)] sm:text-lg">
                          {COOKBOOK_BONUSES.benefitsTitle}
                        </p>
                        <ul className="mt-4 space-y-3">
                          {bonus.benefits.map((benefit) => (
                            <li
                              key={benefit}
                              className="flex gap-3 text-base leading-relaxed text-[var(--color-text)] sm:text-lg"
                            >
                              <span aria-hidden="true" className="mt-1 shrink-0 text-[var(--color-accent-purple)]">
                                ✓
                              </span>
                              <span className="min-w-0">{benefit}</span>
                            </li>
                          ))}
                        </ul>

                        <p className="mt-7 border-t border-[var(--color-border-light)] pt-6 text-base font-semibold leading-relaxed text-[var(--color-text)] sm:text-lg">
                          {bonus.closing}
                        </p>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </Container>
        </section>

        {/* Mezi 3. a 5. nic nechybí: sekci 4, pruh se čtyřmi čísly
            celé nabídky, nahradila 23. 12. 2026 závěrečná nabídka, která
            táž čísla ukazuje zvýrazněná. Číslování zůstalo, aby se dalo
            porovnat se starší podobou stránky. */}

        {/* 5. Why this beats a free recipe - and every point of it is
            visible in the three previews directly above, so the section can
            be checked rather than believed. */}
        <section
          aria-labelledby="cookbook-anatomy-heading"
          className="bg-[#fdf6ec] py-[var(--space-section)]"
        >
          <Container>
            <h2
              id="cookbook-anatomy-heading"
              className="max-w-3xl text-balance text-3xl font-bold leading-[1.12] tracking-[-0.03em] text-[var(--color-text)] sm:text-4xl lg:text-[2.6rem]"
            >
              {COOKBOOK_ANATOMY.heading}
            </h2>

            {/* Three across from md up, stacked below it - at no width does
                the row end in an empty cell where the fourth point was. */}
            <ol className="mt-12 grid min-w-0 gap-6 md:grid-cols-3">
              {COOKBOOK_ANATOMY.items.map((item, index) => (
                <li
                  key={item.id}
                  className="min-w-0 rounded-[var(--radius-card)] border border-[#ecdfd2] bg-white p-6 shadow-[0_18px_45px_-32px_rgba(60,30,80,0.4)] sm:p-7"
                >
                  <span
                    aria-hidden="true"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--color-accent-purple)]/10 text-base font-bold text-[var(--color-accent-purple)]"
                  >
                    {index + 1}
                  </span>
                  <h3 className="mt-5 text-balance text-lg font-bold leading-snug tracking-[-0.02em] text-[var(--color-text)] sm:text-xl">
                    {item.title}
                  </h3>
                  <p className="mt-3 text-base leading-relaxed text-[var(--color-text-muted)]">
                    {item.text}
                  </p>
                </li>
              ))}
            </ol>
          </Container>
        </section>

        {/* 6. What is in it. Cukroví and the štědrovečerní menu are the two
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

            <dl className="mt-10 grid grid-cols-2 gap-x-6 gap-y-8 border-y border-[#e7d9c8] py-8 sm:grid-cols-3 lg:grid-cols-5 lg:gap-x-4">
              {COOKBOOK_NUMBERS.map((item) => (
                <div key={item.label} className="min-w-0">
                  <dt className="text-3xl font-bold tracking-[-0.03em] text-[var(--color-accent-purple)] sm:text-4xl">
                    {item.value}
                  </dt>
                  <dd className="mt-1 text-sm font-medium leading-snug text-[var(--color-text-muted)] sm:text-base">
                    {item.label}
                  </dd>
                </div>
              ))}
            </dl>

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

            {/* The buy button the removed plan section used to carry. It
                reports from where she really clicks - right after reading
                what is in the book. */}
            <div className="mt-12 flex justify-center">
              <CookbookBuyButton
                href={CHRISTMAS_COOKBOOK_CHECKOUT_URL}
                id="cookbook_contents_buy"
                location="cookbook_contents"
              />
            </div>
          </Container>
        </section>

        {/* 7. The menu half, opened up. Everything named here is on the
            "Štědrý večer s kaprem" preview three sections above - the three
            courses and the four groups the shopping list is sorted into. */}
        <section
          aria-labelledby="cookbook-menu-heading"
          className="bg-[#fffaf4] py-[var(--space-section)]"
        >
          <Container>
            <div className="max-w-3xl">
              <h2
                id="cookbook-menu-heading"
                className="text-balance text-3xl font-bold leading-[1.12] tracking-[-0.03em] text-[var(--color-text)] sm:text-4xl lg:text-[2.6rem]"
              >
                {COOKBOOK_MENU_SECTION.heading}
              </h2>
              <p className="mt-6 text-base leading-relaxed text-[var(--color-text-muted)] sm:text-lg">
                {COOKBOOK_MENU_SECTION.text}
              </p>
            </div>

            <div className="mt-12 grid min-w-0 gap-6 lg:grid-cols-2">
              <div className="min-w-0 rounded-[var(--radius-card)] border border-[#ecdfd2] bg-white p-7 shadow-[0_22px_55px_-34px_rgba(60,30,80,0.4)] sm:p-9">
                <h3 className="text-balance text-xl font-bold leading-snug tracking-[-0.02em] text-[var(--color-text)] sm:text-2xl">
                  {COOKBOOK_MENU_SECTION.menuTitle}
                </h3>
                <ol className="mt-6 space-y-4">
                  {COOKBOOK_MENU_SECTION.courses.map((course, index) => (
                    <li key={course} className="flex gap-4 text-base text-[var(--color-text)] sm:text-lg">
                      <span
                        aria-hidden="true"
                        className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--color-accent-purple)]/10 text-sm font-bold text-[var(--color-accent-purple)]"
                      >
                        {index + 1}
                      </span>
                      <span className="min-w-0 leading-snug">{course}</span>
                    </li>
                  ))}
                </ol>
                <p className="mt-7 border-t border-[var(--color-border-light)] pt-6 text-base leading-relaxed text-[var(--color-text-muted)]">
                  {COOKBOOK_MENU_SECTION.menuNote}
                </p>
              </div>

              <div className="min-w-0 rounded-[var(--radius-card)] border border-[#e4d7f3] bg-[linear-gradient(135deg,#f7f0ff,#fdf6ec)] p-7 shadow-[0_22px_55px_-34px_rgba(60,30,80,0.4)] sm:p-9">
                <h3 className="text-balance text-xl font-bold leading-snug tracking-[-0.02em] text-[var(--color-text)] sm:text-2xl">
                  {COOKBOOK_MENU_SECTION.listTitle}
                </h3>
                <ul className="mt-6 space-y-3">
                  {COOKBOOK_MENU_SECTION.listGroups.map((group) => (
                    <li
                      key={group}
                      className="rounded-full bg-white/80 px-5 py-3 text-base font-semibold text-[var(--color-text)] shadow-[0_8px_22px_-18px_rgba(60,30,80,0.5)]"
                    >
                      {group}
                    </li>
                  ))}
                </ul>
                <p className="mt-7 text-base leading-relaxed text-[var(--color-text-muted)]">
                  {COOKBOOK_MENU_SECTION.listNote}{" "}
                  <a
                    href={`#${COOKBOOK_PREVIEW_ANCHOR}`}
                    {...ctaAttrs({
                      id: "cookbook_shopping_preview_link",
                      location: "cookbook_preview",
                      target: "christmas_cookbook",
                    })}
                    className="font-semibold text-[var(--color-accent-purple)] underline decoration-[var(--color-accent-purple)]/35 underline-offset-4 transition hover:decoration-[var(--color-accent-purple)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--color-accent-purple)]"
                  >
                    {COOKBOOK_HERO.previewLinkLabel}
                  </a>
                </p>
              </div>
            </div>
          </Container>
        </section>

        {/* 8. Who it is for - and who should not buy it. The second column
            is deliberate: the one competitor aiming at the same visitor
            sells through the fear of putting on weight over Christmas, and
            we are not doing that, so it is said out loud. */}
        <section
          aria-labelledby="cookbook-audience-heading"
          className="bg-[#faf2ff] py-[var(--space-section)]"
        >
          <Container>
            <h2
              id="cookbook-audience-heading"
              className="max-w-3xl text-balance text-3xl font-bold leading-[1.12] tracking-[-0.03em] text-[var(--color-text)] sm:text-4xl lg:text-[2.6rem]"
            >
              {COOKBOOK_AUDIENCE.heading}
            </h2>

            {/* Jedna karta přes celou šířku (23. 12. 2026). Druhá karta
                "Nekupuj ji, když" je pryč a po ní nezbyl poloprázdný
                sloupec: výčet se na širokém displeji sází do dvou sloupců,
                takže karta šířku skutečně zaplní a sekce je zároveň nižší
                než dřív. Na telefonu zůstává jeden sloupec. */}
            <div className="mt-12 min-w-0 rounded-[var(--radius-card)] border border-[#ecdfd2] bg-white p-7 shadow-[0_22px_55px_-34px_rgba(60,30,80,0.4)] sm:p-9 lg:p-11">
              <h3 className="text-xl font-bold tracking-[-0.02em] text-[var(--color-text)] sm:text-2xl">
                {COOKBOOK_AUDIENCE.forTitle}
              </h3>
              <ul className="mt-6 grid min-w-0 gap-x-10 gap-y-4 sm:grid-cols-2">
                {COOKBOOK_AUDIENCE.forItems.map((item) => (
                  <li key={item} className="flex gap-3 text-base leading-relaxed text-[var(--color-text)] sm:text-lg">
                    <span aria-hidden="true" className="mt-1 shrink-0 text-[var(--color-accent-purple)]">
                      ✓
                    </span>
                    <span className="min-w-0">{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-12 flex justify-center">
              <CookbookBuyButton
                href={CHRISTMAS_COOKBOOK_CHECKOUT_URL}
                id="cookbook_audience_buy"
                location="cookbook_audience"
              />
            </div>
          </Container>
        </section>

        {/* 9. Who wrote it. Compact on purpose: at this point she is
            deciding, not reading a profile. The round brand portrait is the
            one the homepage already uses; the holiday snapshot from /o-nas
            is a summer photo and fights a Christmas page. */}
        <section
          aria-labelledby="cookbook-authors-heading"
          className="bg-[#fffaf4] py-[var(--space-section)]"
        >
          <Container>
            <div className="mx-auto max-w-3xl text-center">
              <div className="relative mx-auto h-28 w-28 overflow-hidden rounded-full shadow-[0_20px_45px_-22px_rgba(60,30,80,0.55)] sm:h-32 sm:w-32">
                <Image
                  src="/images/about/klara-david.png"
                  alt={COOKBOOK_AUTHORS.photoAlt}
                  fill
                  sizes="8rem"
                  className="object-cover"
                />
              </div>
              <h2
                id="cookbook-authors-heading"
                className="mt-8 text-balance text-3xl font-bold leading-[1.12] tracking-[-0.03em] text-[var(--color-text)] sm:text-4xl"
              >
                {COOKBOOK_AUTHORS.heading}
              </h2>
              {COOKBOOK_AUTHORS.paragraphs.map((paragraph) => (
                <p
                  key={paragraph}
                  className="mt-5 text-base leading-relaxed text-[var(--color-text-muted)] sm:text-lg"
                >
                  {paragraph}
                </p>
              ))}
              {/* Přání a podpis. Dvě řádky, ne odstavec: podpis se čte
                  jako podpis, ne jako další argument. */}
              <p className="mt-7 text-base leading-relaxed text-[var(--color-text-muted)] sm:text-lg">
                {COOKBOOK_AUTHORS.signatureLead}
              </p>
              <p className="mt-1 text-lg font-bold tracking-[-0.02em] text-[var(--color-text)] sm:text-xl">
                {COOKBOOK_AUTHORS.signature}
              </p>
            </div>
          </Container>
        </section>

        {/* 10. FAQ jako rozbalovací accordion (23. 12. 2026).

            Postavený na <details>/<summary>, ne na vlastním přepínači:
            klávesnice, čtečky obrazovky i hledání v stránce ho umí samy od
            sebe, funguje bez jediného řádku JavaScriptu a na telefonu se
            chová stejně jako na počítači. Všech 12 otázek je ve výchozím
            stavu zavřených - žádné `open`. Sdílené `name` dělá z bloku
            skutečný accordion: otevřená odpověď je vždy jedna. Odpovědi
            zůstávají v HTML, takže strukturovaná data FAQ odpovídají tomu,
            co je na stránce. */}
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
            <div className="mt-10 divide-y divide-[var(--color-border-light)] border-y border-[var(--color-border-light)]">
              {COOKBOOK_FAQ.map((item) => (
                <details key={item.question} name="cookbook-faq" className="group">
                  <summary className="flex cursor-pointer list-none items-start justify-between gap-5 py-5 text-lg font-bold text-[var(--color-text)] transition hover:text-[var(--color-accent-purple)] focus-visible:rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent-purple)] sm:text-xl [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0">{item.question}</span>
                    <span
                      aria-hidden="true"
                      className="mt-1 shrink-0 text-base text-[var(--color-accent-purple)] transition-transform duration-200 group-open:rotate-180"
                    >
                      ▾
                    </span>
                  </summary>
                  <p className="pb-6 pr-9 text-base leading-relaxed text-[var(--color-text-muted)] sm:text-lg">
                    {item.answer}
                  </p>
                </details>
              ))}
            </div>
          </Container>
        </section>

        {/* 11. Closing offer: what exactly is bought, then the last button. */}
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
                {/* The cover again, at the one place where she is deciding
                    and the hero is 9 000 px behind her. No placeholder
                    here: if the export is ever missing, the hero already
                    says so, and a second stand-in on the closing offer
                    would be noise rather than a hand-off note. */}
                <div className="mb-9 flex items-end justify-center gap-4 sm:gap-5">
                  {ASSETS.cover.available && (
                    <Image
                      src={ASSETS.cover.src}
                      alt={ASSETS.cover.alt}
                      width={ASSETS.cover.width}
                      height={ASSETS.cover.height}
                      loading="lazy"
                      sizes="12rem"
                      className="h-auto w-36 rounded-[0.6rem] shadow-[0_24px_55px_-24px_rgba(60,20,90,0.5)] sm:w-44"
                    />
                  )}
                  {HERO_BONUS_COVERS.map((cover) => (
                    <Image
                      key={cover.id}
                      src={cover.src}
                      alt={cover.alt}
                      width={cover.width}
                      height={cover.height}
                      loading="lazy"
                      sizes="7rem"
                      className="h-auto w-20 rounded-[0.5rem] shadow-[0_20px_45px_-22px_rgba(60,20,90,0.5)] sm:w-24"
                    />
                  ))}
                </div>
                <h2
                  id="cookbook-closing-heading"
                  className="text-balance text-3xl font-bold leading-[1.12] tracking-[-0.03em] text-[var(--color-text)] sm:text-4xl lg:text-[2.6rem]"
                >
                  {COOKBOOK_CLOSING.heading}
                </h2>
                <p className="mx-auto mt-6 max-w-2xl text-balance text-lg font-semibold leading-snug text-[var(--color-text)] sm:text-xl">
                  {COOKBOOK_CLOSING.text}
                </p>

                {/* Všechny tři PDF, ale ne jako tři stejné sloupce:
                    kuchařka má šest položek a každý bonus jednu, takže
                    kuchařka dostane celou šířku a bonusy stojí pod ní
                    vedle sebe jako rovnocenná dvojice. */}
                <div className="mt-10 min-w-0 space-y-5 text-left">
                  <div className="min-w-0 rounded-[var(--radius-card)] border border-[#e7d9c8] bg-white/80 p-6 sm:p-8">
                    <h3 className="text-sm font-bold uppercase tracking-[0.08em] text-[var(--color-accent-purple)]">
                      {CLOSING_MAIN.title}
                    </h3>
                    <ul className="mt-4 grid min-w-0 gap-x-10 gap-y-3 sm:grid-cols-2">
                      {CLOSING_MAIN.items.map((item) => (
                        <li key={item} className="flex gap-3 text-base leading-relaxed text-[var(--color-text)]">
                          <span aria-hidden="true" className="mt-1 shrink-0 text-[var(--color-accent-purple)]">
                            ✓
                          </span>
                          <span className="min-w-0">{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="grid min-w-0 items-stretch gap-5 sm:grid-cols-2">
                    {CLOSING_BONUSES.map((group) => (
                      <div
                        key={group.id}
                        className="min-w-0 rounded-[var(--radius-card)] border border-[#e7d9c8] bg-white/70 p-6 sm:p-7"
                      >
                        <h3 className="text-sm font-bold uppercase tracking-[0.08em] text-[var(--color-accent-purple)]">
                          {group.title}
                        </h3>
                        <ul className="mt-4 space-y-3">
                          {group.items.map((item) => (
                            <li
                              key={item}
                              className="flex gap-3 text-base leading-relaxed text-[var(--color-text)]"
                            >
                              <span aria-hidden="true" className="mt-1 shrink-0 text-[var(--color-accent-purple)]">
                                ✓
                              </span>
                              <span className="min-w-0">{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Tři čísla za celou nabídku, vytažená ze souhrnné věty.
                    Jsou to součty za všechny tři dokumenty, ne za hlavní
                    kuchařku - popisky to říkají, aby se nedaly přečíst
                    jako čísla ze strip sekce výš. */}
                <dl className="mx-auto mt-9 grid max-w-2xl min-w-0 grid-cols-3 gap-3 sm:gap-5">
                  {COOKBOOK_CLOSING.highlights.map((item) => (
                    <div
                      key={item.label}
                      className="min-w-0 rounded-[var(--radius-card)] border border-[#e4d7f3] bg-white/70 px-2 py-5 sm:px-4"
                    >
                      <dt className="text-3xl font-bold tracking-[-0.03em] text-[var(--color-accent-purple)] sm:text-4xl">
                        {item.value}
                      </dt>
                      <dd className="mt-1 text-xs font-medium leading-snug text-[var(--color-text-muted)] sm:text-base">
                        {item.label}
                      </dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-6 text-3xl font-bold tracking-[-0.03em] text-[var(--color-text)] sm:text-4xl">
                  {COOKBOOK_CLOSING.price}
                </p>
                <div id="cookbook-closing-cta" className="mt-8 flex justify-center">
                  <CookbookBuyButton
                    href={CHRISTMAS_COOKBOOK_CHECKOUT_URL}
                    id="cookbook_final_buy"
                    location="cookbook_final_cta"
                    className="sm:min-w-80"
                  />
                </div>
                <p className="mt-5 text-sm font-medium text-[var(--color-text-muted)] sm:text-base">
                  {COOKBOOK_CLOSING.formatNote}
                </p>
                {/* Somewhere to go other than away: this is the end of the
                    page, and a visitor still deciding has nothing else to
                    click. It is a read, not purchase intent, so it reports
                    as cookbook_preview like the other two. */}
                <p className="mt-4 text-sm font-medium text-[var(--color-text-muted)] sm:text-base">
                  {COOKBOOK_CLOSING.undecided}{" "}
                  <a
                    href={`#${COOKBOOK_PREVIEW_ANCHOR}`}
                    {...ctaAttrs({
                      id: "cookbook_closing_preview_link",
                      location: "cookbook_preview",
                      target: "christmas_cookbook",
                    })}
                    className="font-semibold text-[var(--color-accent-purple)] underline decoration-[var(--color-accent-purple)]/35 underline-offset-4 transition hover:decoration-[var(--color-accent-purple)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--color-accent-purple)]"
                  >
                    {COOKBOOK_HERO.previewLinkLabel}
                  </a>
                </p>
              </div>
            </div>
          </Container>
        </section>
      </main>

      {/* Phones only, and only once there is a real checkout - see the
          component. It watches the two ids above. */}
      <CookbookStickyBuyBar
        href={CHRISTMAS_COOKBOOK_CHECKOUT_URL}
        heroCtaId="cookbook-hero-cta"
        closingCtaId="cookbook-closing-cta"
      />

      <Footer />
    </>
  );
}
