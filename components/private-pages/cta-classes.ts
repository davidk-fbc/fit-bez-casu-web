/**
 * Tvar tlačítka na kartách nabídky podpory - sdílený, ne opsaný.
 *
 * Dvě ze tří karet vedou odkazem na prodejní stránku, třetí otevírá dialog
 * přihlášení mezi zájemkyně, takže je to <button>, ne <a>. Dokud měla každá
 * větev vlastní třídy, lišily se: odkaz byl vysoký 56 px s textem 16/18 px,
 * tlačítko 44 px s textem 14 px, a ve trojici karet to bylo vidět.
 *
 * Soubor je schválně bez "use client" a bez importů: může ho číst serverová
 * i klientská komponenta, takže obě vykreslí tentýž tvar.
 */

/**
 * Základ z components/Button.tsx, varianta "gradient".
 *
 * Odkaz na kartě jde přes <Button>, dialog je <button>, a ten komponentu
 * použít nemůže. Kdyby tenhle základ v jeho třídách chyběl, rozešly by se
 * na věcech, které Button nastavuje sám: na telefonu měl odkaz písmo 14 px
 * a tučnost 600, tlačítko 16 px a 700. Opsané třídy, které spolu kolidují,
 * rozhoduje pořadí v CSS - ne pořadí v atributu - takže jediný způsob, jak
 * mít jistotu, že obě větve spočítají totéž, je dát jim tutéž sadu tříd.
 */
export const PRIVATE_CTA_BUTTON_BASE =
  "inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold transition text-white shadow-[0_10px_30px_-12px_rgba(139,60,249,0.6)] hover:brightness-110";

/** Geometrie a typografie, společná pro obě větve. */
export const PRIVATE_CTA_SHAPE =
  "group inline-flex min-h-14 min-w-0 max-w-full items-center justify-center gap-2 whitespace-normal break-words rounded-full px-7 py-4 text-center text-base font-bold leading-snug transition-[transform,filter,box-shadow,background-color] duration-200 ease-out focus-visible:outline-4 focus-visible:outline-offset-4 motion-safe:hover:-translate-y-0.5 motion-safe:active:translate-y-px motion-reduce:transform-none motion-reduce:transition-none sm:min-h-16 sm:px-9 sm:text-lg";

/** Barevnost tlačítka na tmavé kartě. */
export const PRIVATE_CTA_ON_DARK =
  "border border-white/30 text-white shadow-[0_18px_42px_-14px_rgba(46,110,249,0.95),0_0_30px_-10px_rgba(139,60,249,0.9)] hover:brightness-110 hover:shadow-[0_22px_48px_-14px_rgba(46,110,249,1),0_0_36px_-8px_rgba(139,60,249,0.95)] focus-visible:outline-white";

/** Výplň tlačítka. Gradient je proměnná, ne třída, takže jde stylem. */
export const BRAND_GRADIENT_STYLE = { background: "var(--gradient-brand)" } as const;
