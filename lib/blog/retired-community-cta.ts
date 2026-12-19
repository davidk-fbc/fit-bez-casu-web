import { EXTERNAL_LINKS } from "../links";
import { SUPPORT_OFFER_PATH } from "../navigation";

/**
 * The paid Komunita Fit bez času is discontinued. Twelve published articles
 * still carry a CTA block in Supabase that sells it, and the blog content is
 * read-only from the deploy environment (the publishable key has no UPDATE
 * grant), so those blocks cannot be rewritten where they live.
 *
 * Until they can be, this module replaces them at render time. It is keyed on
 * the dead sales URLs, so it RETIRES ITSELF: the moment a block's url is
 * changed in the database, nothing here matches it any more and the block
 * renders from its own content again. Delete this file once all twelve are
 * rewritten - see reports/ for the prepared SQL.
 *
 * The replacement is chosen per article, not one product for all twelve,
 * because a CTA has to fit what the reader has just read:
 *   - exercise and movement        -> 21denní výzva
 *   - everyday eating and recipes  -> Fit Talíř
 *   - sticking with a change, being alone in it -> the personal programme,
 *     which is in preparation, so its copy says so instead of promising a
 *     purchase that does not exist yet.
 */
export const RETIRED_COMMUNITY_CTA_URLS = [
  "https://www.fitbezcasu.cz/p/komunita-fit-bez-casu",
  "https://www.fitbezcasu.cz/komunita-fit-bez-casu",
] as const;

export type ReplacementCta = {
  eyebrow: string;
  title: string;
  text: string;
  buttonLabel: string;
  url: string;
};

const CHALLENGE: ReplacementCta = {
  eyebrow: "21denní výzva",
  title: "Chceš se rozhýbat po svém?",
  text: "Jednadvacet dní krátkých cvičení, která se vejdou i do nabitého dne. Žádná posilovna, žádné dohánění ztracených dní.",
  buttonLabel: "Prohlédnout 21denní výzvu",
  url: EXTERNAL_LINKS.challenge,
};

const FIT_TALIR: ReplacementCta = {
  eyebrow: "Fit Talíř",
  title: "Zjednoduš si každodenní stravování",
  text: "Získávej inspiraci na jídlo, objevuj nové recepty a měj přehled o svém stravování. Jednoduše, i když máš nabitý den.",
  buttonLabel: "Vyzkoušet Fit Talíř na 5 dní zdarma",
  url: EXTERNAL_LINKS.app,
};

const PERSONAL_PROGRAM: ReplacementCta = {
  eyebrow: "Osobní program",
  title: "Nemusíš na to být sama",
  text: "Chystáme tříměsíční program v malé skupině žen, kde budeme tvoje jídlo a pohyb pravidelně probírat a upravovat podle toho, co zrovna řešíš. Zatím ho připravujeme - na stránce najdeš, co bude obsahovat a kdy začíná.",
  buttonLabel: "Zjistit, jak program probíhá",
  url: SUPPORT_OFFER_PATH,
};

/** Article slug -> what its closing CTA should offer instead. */
const BY_SLUG: Record<string, ReplacementCta> = {
  // Movement.
  "proc-se-mi-nechce-cvicit": CHALLENGE,
  // Everyday eating.
  "stres-a-prejidani": FIT_TALIR,
  "vycitky-z-jidla": FIT_TALIR,
  "jak-se-motivovat-k-hubnuti": FIT_TALIR,
  "jsem-porad-unavena": FIT_TALIR,
  // Sticking with a change, and not carrying it alone.
  "jak-prestat-odkladat-sebe": PERSONAL_PROGRAM,
  "jak-si-nastavit-hranice": PERSONAL_PROGRAM,
  "jak-ziskat-podporu-doma": PERSONAL_PROGRAM,
  "jak-zvladat-stres-a-byt-mene-unavena": PERSONAL_PROGRAM,
  "perfekcionismus-jak-se-ho-zbavit": PERSONAL_PROGRAM,
  "proc-nevydrzis": PERSONAL_PROGRAM,
  "komunita-fit-bez-casu-jak-funguje": PERSONAL_PROGRAM,
};

/** True when this CTA block still points at the discontinued community. */
export function sellsRetiredCommunity(url: unknown): boolean {
  return typeof url === "string" && RETIRED_COMMUNITY_CTA_URLS.some((dead) => url === dead);
}

/**
 * What to show instead, for an article whose CTA block sells the community.
 * Falls back to Fit Talíř for an article not listed above, so a block that
 * appears later can never render a link to a product nobody can buy.
 */
export function replacementCtaFor(slug: string): ReplacementCta {
  return BY_SLUG[slug] ?? FIT_TALIR;
}
