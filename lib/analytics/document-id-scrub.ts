/**
 * Vyndá číslo dokladu z adresy děkovací stránky dřív, než ho uvidí měření.
 *
 * PROČ TO TU JE
 * -------------
 * SimpleShop vrací kupující na `/dekujeme/vanocni-kucharka?doklad={id}` a
 * návratová stránka to číslo potřebuje - je to jediný okamžik, kdy se dá
 * prohlížeč spojit s konkrétním dokladem (components/cookbooks/OrderReturn.tsx).
 *
 * Jenže co je v adrese, to odejde ven. GA4 posílá `page_location` z
 * `document.location`, serverový kontejner dostává celou adresu a číslo
 * dokladu zůstane i v historii prohlížeče a v hlavičce `Referer`. Doklad
 * není zdravotní údaj, je to obchodní identifikátor - ale do měřicích
 * nástrojů nepatří a nic si od něj neslibujeme.
 *
 * PROČ ZROVNA TAKHLE
 * ------------------
 * Jediná jistota, že měření číslo dokladu neuvidí, je nemít ho v adrese v
 * okamžiku, kdy se značky vyhodnocují. Proto `beforeInteractive`, stejně
 * jako u pojistky SimpleShopu a u výchozího souhlasu: tenhle skript doběhne
 * dřív než `afterInteractive` loader GTM, takže kontejner si načte už
 * uklizenou adresu.
 *
 * Řešit to až v GTM by nestačilo. Přepsat se dá `page_location` pro GA4,
 * ale ne to, co si o adrese myslí Clarity, co uvidí serverový kontejner a
 * co zůstane v historii.
 *
 * CO SE NEMĚNÍ
 * ------------
 * Jen `doklad` a `id`, a jen na `/dekujeme/`. Atribuční parametry
 * (`utm_*`, `fbclid`, `gclid`) i kotva v adrese zůstávají beze změny -
 * jsou to právě ty, které si komponenta atribuce čte a bez nichž by
 * zaplacená objednávka neukázala svou kampaň.
 *
 * Číslo dokladu se neztrácí: zůstává v `window` pro tenhle dokument a v
 * `sessionStorage` i pro případné znovunačtení už uklizené adresy. Co s
 * ním dál, zůstává přesně jako dřív - stejná adresa, stejná cookie
 * nákupního procesu, stejná odpověď serveru. Na zpracování objednávek se
 * tím nesahá; mění se jedině to, co je vidět v adresním řádku.
 */

/** Kde si uklizené číslo dokladu počká na návratovou stránku. */
export const DOCUMENT_ID_STORAGE_KEY = "fbc-doklad";

/** Jména parametrů, pod kterými se ID dokladu v adrese přijímá. */
const DOCUMENT_PARAMS = ["doklad", "id"];

/** Jen číslice: stejný tvar, jaký uznává OrderReturn. */
const DOCUMENT_ID_PATTERN = "^[0-9]{1,18}$";

/** Stránky, kde se doklad v adrese vůbec může objevit. */
const SCRUB_PATH_PREFIX = "/dekujeme/";

export const SCRUB_SCRIPT = `
(function () {
  if (window.__fbcDocumentIdScrub) return;
  window.__fbcDocumentIdScrub = true;

  try {
    if (window.location.pathname.indexOf(${JSON.stringify(SCRUB_PATH_PREFIX)}) !== 0) return;

    var jmena = ${JSON.stringify(DOCUMENT_PARAMS)};
    var tvar = new RegExp(${JSON.stringify(DOCUMENT_ID_PATTERN)});
    var params = new URLSearchParams(window.location.search);

    var doklad = null;
    var bylo = false;
    for (var i = 0; i < jmena.length; i++) {
      if (!params.has(jmena[i])) continue;
      bylo = true;
      var hodnota = (params.get(jmena[i]) || '').trim();
      if (doklad === null && tvar.test(hodnota)) doklad = hodnota;
      params.delete(jmena[i]);
    }

    // Z adresy jdou pryč oba parametry, i když ani jeden nedává platné
    // číslo dokladu: nesmysl v adrese by se do měření dostal stejně jako
    // platný doklad.
    if (!bylo) return;

    if (doklad !== null) {
      window.__fbcDocumentId = doklad;
      try {
        window.sessionStorage.setItem(${JSON.stringify(DOCUMENT_ID_STORAGE_KEY)}, doklad);
      } catch (error) {
        /* privátní režim nebo zakázané úložiště: pro tenhle dokument
           stačí hodnota na window */
      }
    }

    var dotaz = params.toString();
    window.history.replaceState(
      window.history.state,
      '',
      window.location.pathname + (dotaz ? '?' + dotaz : '') + window.location.hash
    );
  } catch (error) {
    /* starší prohlížeč: návratová stránka si doklad přečte z adresy jako dřív */
  }
})();
`;

/**
 * Číslo dokladu pro návratovou stránku - ať už skript nad tím adresu
 * uklidit stihl, nebo ne.
 *
 * Pořadí není libovolné: adresa je pravda pro tenhle dokument (skript
 * neběžel, nebo stránka přišla bez něj), `window` je totéž po úklidu a
 * `sessionStorage` je jediné, co přežije znovunačtení už uklizené adresy.
 */
export function readDocumentId(pattern: RegExp, names: readonly string[]): string | null {
  const kandidati: string[] = [];

  try {
    const params = new URLSearchParams(window.location.search);
    for (const name of names) {
      const hodnota = params.get(name)?.trim();
      if (hodnota) kandidati.push(hodnota);
    }
  } catch {
    /* bez adresy se pokračuje dál */
  }

  const zWindow = (window as { __fbcDocumentId?: unknown }).__fbcDocumentId;
  if (typeof zWindow === "string") kandidati.push(zWindow);

  try {
    const ulozene = window.sessionStorage.getItem(DOCUMENT_ID_STORAGE_KEY);
    if (ulozene) kandidati.push(ulozene);
  } catch {
    /* privátní režim */
  }

  return kandidati.find((hodnota) => pattern.test(hodnota)) ?? null;
}
