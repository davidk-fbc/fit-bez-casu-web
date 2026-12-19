import { EXTERNAL_LINKS } from "./links";
import { PERSONAL_PROGRAM_PATH } from "./navigation";

/**
 * The four products Fit bez času promotes, named once so every page calls
 * them the same thing. The paid Komunita Fit bez času is deliberately not
 * here - it is discontinued and no longer sold.
 *
 * `availability` exists because the three-month programme is still being
 * prepared. A page that lists it has to say so rather than imply it can be
 * bought today, so the state travels with the product instead of being
 * remembered separately on each page.
 */
export type ProductAvailability = "available" | "in-preparation";

export type Product = {
  name: string;
  tagline: string;
  benefit: string;
  href: string;
  availability: ProductAvailability;
  /** Shown only where availability is "in-preparation". */
  availabilityNote?: string;
};

export const PRODUCTS: Product[] = [
  {
    name: "Fit Talíř",
    tagline: "Aplikace pro každodenní stravování",
    benefit:
      "Získávej inspiraci na jídlo, objevuj nové recepty a měj přehled o svém stravování. Jednoduše, i když máš nabitý den.",
    href: EXTERNAL_LINKS.app,
    availability: "available",
  },
  {
    name: "Jídelníček pro zdravé hubnutí",
    tagline: "Konkrétní plán, co jíst",
    benefit:
      "Jídelníček sestavený podle tvého cíle a denního režimu, s konkrétními porcemi a recepty. Budeš vědět, co si dát, i ve dnech, kdy na vymýšlení není čas.",
    href: EXTERNAL_LINKS.mealPlan,
    availability: "available",
  },
  {
    name: "21denní výzva Fit bez času",
    tagline: "Rozhýbej se po svém",
    benefit:
      "Jednadvacet dní krátkých cvičení, která zvládneš doma i v nabitém dni. Bez složitého vybavení a bez dohánění ztracených dní.",
    href: EXTERNAL_LINKS.challenge,
    availability: "available",
  },
  {
    name: "Tříměsíční osobní program",
    tagline: "Osobní vedení v malé skupině",
    benefit:
      "Tři měsíce, během kterých budeme tvoje jídlo a pohyb pravidelně probírat a upravovat podle toho, co zrovna řešíš.",
    href: PERSONAL_PROGRAM_PATH,
    availability: "in-preparation",
    availabilityNote: "Program zatím připravujeme. Na stránce najdeš, co bude obsahovat a kdy začíná.",
  },
];
