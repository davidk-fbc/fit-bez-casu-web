/**
 * Veřejná měřicí ID, která už dnes stojí v publikovaném GTM kontejneru a
 * letí v každém požadavku z prohlížeče.
 *
 * Vlastní modul, protože tyhle konstanty potřebuje i kód v prohlížeči
 * (jméno session cookie GA4 se skládá z měřicího ID), zatímco ostatní
 * nastavení měření je výhradně serverové. A protože konstanta na jednom
 * místě je jediná pojistka proti tomu, aby se někde objevila druhá property
 * nebo druhý pixel.
 */

/** Jediná GA4 property tohoto webu. */
export const GA4_MEASUREMENT_ID = "G-FL220KZZ8C";

/** Jediný dataset Mety. Žádný druhý pixel se nepřidává. */
export const META_PIXEL_ID = "709837008538034";
