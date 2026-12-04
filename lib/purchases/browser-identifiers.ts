/**
 * Jak se z cookies, které už v prohlížeči jsou, přečtou identifikátory
 * potřebné pro serverové měření - a nic víc.
 *
 * ŽÁDNÝ NOVÝ IDENTIFIKÁTOR TU NEVZNIKÁ
 * ------------------------------------
 * Všechno níž jen parsuje cookies, které nastavil GA4 (`_ga`,
 * `_ga_<stream>`) nebo pixel Mety (`_fbp`, `_fbc`), tedy až po souhlasu.
 * Když cookie není, funkce vrátí null. Nikde se nic nedoplňuje náhodou:
 * vymyšlené client_id nebo vymyšlené click ID by vypadalo jako data, a
 * přitom by to byl šum.
 *
 * Jediná výjimka je `buildFbcFromFbclid`, a ta nic nevymýšlí: skládá
 * `_fbc` z `fbclid`, který skutečně přišel v URL, přesně v Metou
 * dokumentovaném tvaru `fb.1.<čas>.<fbclid>`. Použije se jen tehdy, když
 * cookie `_fbc` ještě neexistuje (pixel ji zakládá až se souhlasem).
 */

import { EMPTY_LANDING_PARAMS, type LandingParams } from "@/lib/purchases/landing-params";

/** Hodnota jedné cookie z `document.cookie`. */
export function readCookie(cookieHeader: string, name: string): string | null {
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() !== name) continue;
    const value = part.slice(separator + 1).trim();
    return value ? decodeURIComponent(value) : null;
  }
  return null;
}

/**
 * `_ga` má tvar `GA1.1.<client_id>`, kde client_id je `<číslo>.<číslo>`.
 * Measurement Protocol chce právě tu druhou část, ne celou cookie.
 */
export function parseGaClientId(gaCookie: string | null): string | null {
  if (!gaCookie) return null;
  const match = /^GA\d\.\d+\.(\d+\.\d+)$/.exec(gaCookie.trim());
  if (match) return match[1];

  // Některé varianty mají jen dvě úvodní části (GA1.1 chybí). Bereme
  // poslední dvě číselné části, ale jen když tvar odpovídá.
  const parts = gaCookie.trim().split(".");
  if (parts.length >= 2) {
    const candidate = parts.slice(-2).join(".");
    if (/^\d+\.\d+$/.test(candidate)) return candidate;
  }
  return null;
}

/**
 * `_ga_<MEASUREMENT>` nese session_id, bez kterého se purchase nepřipíše
 * ke stejné session jako begin_checkout.
 *
 * GA4 ho dnes píše ve dvou tvarech a umět se musí oba:
 *
 *   GS1.1.<session_id>.<počet>.<...>   starší, session_id je třetí část
 *   GS2.1.s<session_id>$o1$g0$t…$j…    dnešní, třetí část je `$`-seznam
 *
 * Živá cookie na web.fitbezcasu.cz byla 4. 12. 2026 ve tvaru `GS2` -
 * tři části, třetí dlouhá 48 znaků a s `$`. Parser uměl jen `GS1`, takže
 * `ga_session_id` se neuložilo ani jednou za celou dobu. Konverze se pak
 * sice odešle (Measurement Protocol vyžaduje jen client_id), ale GA4 ji
 * nepřipíše ke stejné návštěvě - a právě podle toho se posuzuje, která
 * kampaň prodala.
 */
export function parseGaSessionId(sessionCookie: string | null): string | null {
  if (!sessionCookie) return null;
  const parts = sessionCookie.trim().split(".");
  if (parts.length < 3) return null;

  const third = parts[2];
  if (/^\d+$/.test(third)) return third;

  // `s` je začátek session, tedy to, co GA4 používá jako session_id.
  const modern = /^s(\d{1,20})(?:\$|$)/.exec(third);
  return modern ? modern[1] : null;
}

/** Jméno session cookie pro dané měřicí ID: `G-FL220KZZ8C` -> `_ga_FL220KZZ8C`. */
export function gaSessionCookieName(measurementId: string): string {
  return `_ga_${measurementId.replace(/^G-/, "")}`;
}

export function buildFbcFromFbclid(fbclid: string, now: number): string {
  return `fb.1.${now}.${fbclid}`;
}

/**
 * Vše, co prohlížeč o nákupním procesu posílá na server. Žádné osobní
 * údaje: e-mail ani jméno kupující se tudy nikdy neposílají - ty zná
 * SimpleShop a server si je bere z jejich API až v okamžiku odesílání
 * konverze.
 */
export type CheckoutIdentifiers = {
  gaClientId: string | null;
  gaSessionId: string | null;
  fbp: string | null;
  fbc: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmContent: string | null;
  utmTerm: string | null;
  referrer: string | null;
  landingPath: string | null;
};

/**
 * Posbírá identifikátory ze skutečného prohlížeče. Běží jen na klientovi;
 * `cookieHeader`, `search` a `referrer` se předávají, aby to šlo otestovat
 * bez DOMu.
 */
export function collectCheckoutIdentifiers(input: {
  cookieHeader: string;
  search: string;
  referrer: string;
  pathname: string;
  measurementId: string;
  now: number;
  /**
   * Co bylo v adrese na vstupní stránce. Na `/objednavka/…` už `fbclid`
   * ani UTM nejsou, takže bez tohohle by každá objednávka z reklamy
   * vypadala jako přímá návštěva. Adresa téhle stránky má přednost:
   * kdyby někdo přišel s UTM rovnou sem, platí ta novější.
   */
  landing?: LandingParams | null;
}): CheckoutIdentifiers {
  const params = new URLSearchParams(input.search);
  const landing = input.landing ?? EMPTY_LANDING_PARAMS;
  const fbclid = params.get("fbclid")?.trim() || landing.fbclid;
  const cookieFbc = readCookie(input.cookieHeader, "_fbc");

  const limit = (value: string | null, max: number) => {
    if (!value) return null;
    const trimmed = value.replace(/[\u0000-\u001f\u007f]/g, "").trim();
    return trimmed ? trimmed.slice(0, max) : null;
  };

  /**
   * Identifikátory Mety se posílají celé, nebo vůbec. Useknuté `_fbp` nebo
   * `_fbc` je jiná hodnota, ne kratší verze téže - Meta by ji nespárovala a
   * server by ji přitom vedl jako platnou. Délkový strop je tu jen proti
   * nesmyslně velké cookie, ne jako nůžky.
   */
  const whole = (value: string | null, max: number) => {
    if (!value) return null;
    const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, "").trim();
    if (!cleaned || cleaned.length > max) return null;
    return cleaned;
  };

  return {
    gaClientId: parseGaClientId(readCookie(input.cookieHeader, "_ga")),
    gaSessionId: parseGaSessionId(readCookie(input.cookieHeader, gaSessionCookieName(input.measurementId))),
    fbp: whole(readCookie(input.cookieHeader, "_fbp"), 128),
    fbc: whole(cookieFbc ?? (fbclid ? buildFbcFromFbclid(fbclid, input.now) : null), 512),
    utmSource: limit(params.get("utm_source") ?? landing.utmSource, 200),
    utmMedium: limit(params.get("utm_medium") ?? landing.utmMedium, 200),
    utmCampaign: limit(params.get("utm_campaign") ?? landing.utmCampaign, 200),
    utmContent: limit(params.get("utm_content") ?? landing.utmContent, 200),
    utmTerm: limit(params.get("utm_term") ?? landing.utmTerm, 200),
    // Jen origin a cestu: query string odkazujícího webu může nést cokoli.
    referrer: limit(input.referrer ? input.referrer.split("?")[0] : null, 300),
    landingPath: limit(input.pathname, 300),
  };
}
