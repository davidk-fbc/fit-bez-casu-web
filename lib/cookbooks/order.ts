/**
 * Most mezi Vánoční kuchařkou a společným katalogem objednávek.
 *
 * Objednávková stránka, formulář, cena i měření kuchařky dnes žijí
 * v lib/orders/catalog.ts spolu s ostatními produkty - jedna šablona, jedna
 * tabulka, jedna routa. Tenhle modul zůstal proto, že na jeho jména se
 * odkazuje prodejní stránka kuchařky a lib/links.ts, a protože by přejmenování
 * sedmi tlačítek kvůli přestěhování konstanty bylo riziko bez užitku.
 *
 * Nic tu nemá vlastní hodnotu. Všechno se odvozuje z katalogu, takže se obě
 * místa nemůžou rozejít v tom, kde se kuchařka objednává ani za kolik.
 */
import { findOrderableProduct, orderPath } from "@/lib/orders/catalog";

const COOKBOOK = findOrderableProduct("vanocni-kucharka");

if (!COOKBOOK) {
  // Spadne při sestavení, ne až v prohlížeči kupující: kuchařka vypadlá
  // z katalogu by znamenala prodejní stránku se sedmi tlačítky, která
  // nevedou nikam.
  throw new Error("Vánoční kuchařka chybí v lib/orders/catalog.ts");
}

/** Kam vede každé tlačítko "koupit" na prodejní stránce. */
export const CHRISTMAS_COOKBOOK_ORDER_PATH = orderPath(COOKBOOK);

/** Klíč prodejního formuláře SimpleShopu. Pravda o něm je v katalogu. */
export const CHRISTMAS_COOKBOOK_SIMPLESHOP_FORM_KEY = COOKBOOK.formKey;

/** Jméno produktu v měření. Totéž jako `item_id` a klíč v products.ts. */
export const COOKBOOK_PRODUCT_KEY = COOKBOOK.productKey;
