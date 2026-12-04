/**
 * Every image the Vánoční kuchařka sales page wants, and whether it is
 * actually in the repo yet.
 *
 * WHY THIS IS A MANIFEST AND NOT JUST <Image> CALLS
 * -------------------------------------------------
 * All of these come out of one place: the final cookbook PDF. At the time
 * the page was built that PDF was not in the project (not in /public, not
 * in /lead-magnets, not anywhere on the machine, and nothing in git history
 * ever carried it), so none of these files could be exported. Rather than
 * draw a stand-in cover or invent sample pages - which would put something
 * on a sales page that the product does not contain - the page renders the
 * project's own PlaceholderImage in each slot, labelled with the exact
 * export that belongs there.
 *
 * `requirement` is that label, and it doubles as the hand-off list: every
 * entry below with `available: false` is a file somebody has to export from
 * the final PDF and drop at `src`.
 *
 * Availability is read from the filesystem rather than kept as a flag, so
 * dropping the files in is the only step - there is no boolean to remember
 * to flip, and no way for the page to claim an image it does not have. This
 * module is server-only (node:fs) and the page is static, so the check runs
 * once at build time; the client components it feeds only ever see a
 * resolved `src` or `null`.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";

export type CookbookAsset = {
  id: string;
  /** Public path the page references. */
  src: string;
  /** What has to be exported from the final PDF into this file. */
  requirement: string;
  /** Alt text for the real image, once it is there. */
  alt: string;
  /**
   * Intrinsic size of the file that belongs here, measured on the delivered
   * export. The browser reserves exactly this box before the image loads,
   * so the numbers have to be the real ones: the cover is the cookbook's
   * own A4 page at 150 DPI, while the previews and photos came out of the
   * final PDF at their own sizes. If an export is ever replaced by a
   * differently shaped one, change it here, in this one place, and the page
   * follows.
   */
  width: number;
  height: number;
};

export type ResolvedCookbookAsset = CookbookAsset & {
  /** True only when the file is really in /public. */
  available: boolean;
};

/** The cover: the cookbook's own page shape, A4 portrait at 150 DPI. */
const A4 = { width: 1240, height: 1754 } as const;
const DIR = "/images/kucharky/vanocni-kucharka";

/** The purple cover of the final cookbook - the hero image and the share preview. */
export const COOKBOOK_COVER: CookbookAsset = {
  id: "cover",
  src: `${DIR}/obalka.webp`,
  requirement:
    "Obálka finální kuchařky (fialová, 1. strana PDF), A4 na výšku, 1240 × 1754 px.",
  alt: "Obálka Vánoční kuchařky Fit bez času",
  ...A4,
};

/**
 * The covers of the two bonus PDFs, which are part of the offer since the
 * paid campaigns started.
 *
 * They follow the same rule as the main cover: no stand-in art is ever
 * drawn for a product. Until the real export is in /public, the bonus card
 * renders as text only - which reads as a deliberate layout, not as a
 * broken image - and the moment the file lands the cover appears on its
 * own. The ids are the ones COOKBOOK_BONUSES.items[].cover points at.
 */
export const COOKBOOK_BONUS_COVERS: Readonly<Record<string, CookbookAsset>> = {
  bonusBezMouky: {
    id: "bonus-bez-mouky",
    src: `${DIR}/bonus-cukrovi-bez-mouky.webp`,
    requirement:
      "Obálka bonusu Vánoční cukroví bez mouky (1. strana PDF), na výšku v poměru A4.",
    alt: "Obálka bonusu Vánoční cukroví bez mouky",
    // Dodaný export, beze změny tvaru: obálky obou bonusů vyšly o kousek
    // jinak než A4 a přepočet na A4 by je nepatrně zúžil.
    width: 1060,
    height: 1476,
  },
  bonusRady: {
    id: "bonus-13-rad",
    src: `${DIR}/bonus-13-rad.webp`,
    requirement:
      "Obálka bonusu 13 rad, než začneš péct vánoční cukroví (1. strana PDF), na výšku v poměru A4.",
    alt: "Obálka bonusu 13 rad, než začneš péct vánoční cukroví",
    width: 1008,
    height: 1422,
  },
};

/**
 * The share preview. A 1200 × 630 crop built from the real cover - until it
 * exists the page falls back to the site's default OG image rather than
 * share a broken URL.
 */
export const COOKBOOK_OG_IMAGE: CookbookAsset = {
  id: "og",
  src: `${DIR}/og-vanocni-kucharka.png`,
  requirement:
    "Náhled pro sdílení 1200 × 630 px se skutečnými obálkami všech tří PDF (PNG).",
  alt: "Vánoční kuchařka Fit bez času a oba bonusy – 40 receptů + 2 bonusy za 197 Kč",
  width: 1200,
  height: 630,
};

/**
 * The three previews, in the order they appear. The vanilkové rohlíčky page
 * gets the wide slot: it is the first thing the page promises, and it is
 * the page that answers "why pay for a recipe I can google" - gramáže,
 * numbered steps and the times split into preparation, baking and resting,
 * all checkable before buying.
 */
export type CookbookPreviewAsset = CookbookAsset & {
  name: string;
  caption: string;
  emphasis: boolean;
  /**
   * Aspect ratio of the tile on the page, when the exported page ends in
   * empty paper. The tile then shows the page from the top down to where
   * its content ends; opening the preview still shows the whole page,
   * footer and all. Nothing is cut out of the material - this only decides
   * how much of it fits in the tile.
   */
  tileCrop?: string;
};

export const COOKBOOK_PREVIEWS: readonly CookbookPreviewAsset[] = [
  {
    id: "rohlicky",
    name: "Vanilkové rohlíčky",
    caption: "Suroviny v gramech, časy zvlášť a první krok postupu.",
    emphasis: true,
    src: `${DIR}/ukazka-vanilkove-rohlicky.webp`,
    requirement:
      "Náhled strany s receptem na vanilkové rohlíčky – musí být čitelný časový přehled (příprava, tepelná úprava, obtížnost) a začátek postupu.",
    alt: "Ukázka z kuchařky: recept na vanilkové rohlíčky s časovým přehledem a začátkem postupu",
    width: 1786,
    height: 1667,
  },
  {
    id: "stedry-vecer",
    name: "Štědrý večer s kaprem",
    caption: "Celé menu a nákupní seznam pro čtyři osoby.",
    emphasis: false,
    src: `${DIR}/ukazka-stedry-vecer-s-kaprem.webp`,
    requirement:
      "Náhled menu Štědrý večer s kaprem – přehled celého menu a nákupní seznam pro čtyři osoby. Nejhustší strana z celé ukázky, musí být čitelná i na telefonu.",
    alt: "Ukázka z kuchařky: menu Štědrý večer s kaprem a nákupní seznam pro čtyři osoby",
    width: 1786,
    height: 2526,
    // The menu page ends about three quarters down; the rest is blank
    // paper, which in a tile just reads as a hole next to the other two.
    tileCrop: "1786 / 1980",
  },
  {
    id: "punc",
    name: "Horký jablečný punč s pomerančem",
    caption: "Nápoj, suroviny a začátek postupu.",
    emphasis: false,
    src: `${DIR}/ukazka-horky-jablecny-punc.webp`,
    requirement:
      "Náhled strany s horkým jablečným punčem s pomerančem – fotka nápoje a část receptu.",
    alt: "Ukázka z kuchařky: horký jablečný punč s pomerančem a část receptu",
    width: 1786,
    height: 1593,
  },
];

/**
 * One photo per block in "Co si letos připravíš?". Each one has to be the
 * dish the block names - a photo of a different dish next to a recipe is
 * the one mistake this page cannot make.
 */
export const COOKBOOK_CONTENT_PHOTOS: Readonly<Record<string, CookbookAsset>> = {
  cukrovi: {
    id: "foto-cukrovi",
    src: `${DIR}/foto-cukrovi.webp`,
    requirement:
      "Fotografie cukroví z finální kuchařky (vanilkové rohlíčky, linecké nebo perníčky).",
    alt: "Vánoční cukroví z Vánoční kuchařky Fit bez času",
    width: 753,
    height: 734,
  },
  vanocka: {
    id: "foto-vanocka",
    src: `${DIR}/foto-vanocka.webp`,
    requirement: "Fotografie domácí tvarohové vánočky z finální kuchařky.",
    alt: "Domácí tvarohová vánočka z Vánoční kuchařky Fit bez času",
    width: 753,
    height: 824,
  },
  menu: {
    id: "foto-kapr",
    src: `${DIR}/foto-kapr.webp`,
    requirement:
      "Opravený obrázek kapra z finální kuchařky (ne původní verze) – u menu s kaprem a bramborovým salátem.",
    alt: "Pečený kapr s petrželovou gremolatou ze štědrovečerního menu Fit bez času",
    width: 753,
    height: 734,
  },
  napoje: {
    id: "foto-napoje",
    src: `${DIR}/foto-napoje.webp`,
    requirement:
      "Fotografie vánočního nápoje z finální kuchařky – v záběru má dominovat samotný nápoj.",
    alt: "Horký jablečný punč s pomerančem z Vánoční kuchařky Fit bez času",
    width: 508,
    height: 380,
  },
};

function isInPublic(src: string): boolean {
  return existsSync(join(process.cwd(), "public", src.replace(/^\//, "")));
}

export function resolveAsset(asset: CookbookAsset): ResolvedCookbookAsset {
  return { ...asset, available: isInPublic(asset.src) };
}

/** Every asset the page wants, resolved - the hand-off list in one call. */
export function resolveCookbookAssets() {
  return {
    cover: resolveAsset(COOKBOOK_COVER),
    ogImage: resolveAsset(COOKBOOK_OG_IMAGE),
    previews: COOKBOOK_PREVIEWS.map((preview) => ({ ...preview, available: isInPublic(preview.src) })),
    contentPhotos: Object.fromEntries(
      Object.entries(COOKBOOK_CONTENT_PHOTOS).map(([key, asset]) => [key, resolveAsset(asset)]),
    ) as Record<string, ResolvedCookbookAsset>,
    bonusCovers: Object.fromEntries(
      Object.entries(COOKBOOK_BONUS_COVERS).map(([key, asset]) => [key, resolveAsset(asset)]),
    ) as Record<string, ResolvedCookbookAsset>,
  };
}

/** The files still missing, for the launch checklist. */
export function missingCookbookAssets(): ResolvedCookbookAsset[] {
  const { cover, ogImage, previews, contentPhotos, bonusCovers } = resolveCookbookAssets();
  return [
    cover,
    ogImage,
    ...previews,
    ...Object.values(contentPhotos),
    ...Object.values(bonusCovers),
  ].filter((asset) => !asset.available);
}
