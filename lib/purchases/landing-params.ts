/**
 * Co bylo v adrese, když kupující na web přišla - a jak se to dostane až
 * na objednávku.
 *
 * PROČ TO VŮBEC MUSÍ BÝT
 * ----------------------
 * Reklama posílá lidi na prodejní stránku `/kucharky/…`, ne rovnou na
 * objednávku. `fbclid` i UTM jsou tedy v adrese jen na vstupu a na
 * `/objednavka/…` po nich není památky. Snímek atribuce se přitom pořizuje
 * až tam, takže bez tohohle přenosu by každá objednávka z reklamy vypadala
 * jako přímá návštěva bez kampaně - a `_fbc`, tedy click ID, kterým Meta
 * páruje konverzi s konkrétním prokliknutím, by chybělo úplně.
 *
 * NIC SE TU NEVYMÝŠLÍ
 * -------------------
 * Ukládá se jen to, co skutečně přišlo v adrese. Když tam nic nebylo,
 * zůstane null a atribuce prostě bude bez kampaně.
 *
 * SOUHLAS
 * -------
 * `fbclid` je identifikátor prokliku, tedy osobní údaj. Drží se v
 * `sessionStorage` jen po dobu návštěvy a jen proto, aby se dal použít,
 * až kupující souhlas udělí - banner totiž obvykle odklikne až o několik
 * stránek dál, kdy už `fbclid` v adrese dávno není. Jakmile je rozhodnuto,
 * že marketing souhlas nemá, `forgetLandingFbclid` ho smaže a na server se
 * nikdy nedostane; server ho navíc zahazuje i sám (viz `identifierPatch`).
 *
 * UTM nejsou osobní údaj - nesou kampaň, ne člověka - a ukládají se proto
 * bez ohledu na souhlas, stejně jako je bez ohledu na souhlas ukládá
 * server.
 */

export const LANDING_PARAMS_STORAGE_KEY = "fbc-landing-params";

export type LandingParams = {
  fbclid: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmContent: string | null;
  utmTerm: string | null;
};

export const EMPTY_LANDING_PARAMS: LandingParams = {
  fbclid: null,
  utmSource: null,
  utmMedium: null,
  utmCampaign: null,
  utmContent: null,
  utmTerm: null,
};

/** `fbclid` je dnes dlouhý base64url řetězec; delší hodnotu nebereme. */
const FBCLID_PATTERN = /^[0-9A-Za-z._-]+$/;
const FBCLID_MAX_LENGTH = 400;

function cleaned(value: string | null, max: number): string | null {
  if (!value) return null;
  const trimmed = value.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  if (!trimmed) return null;
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
}

function clickId(value: string | null): string | null {
  if (!value) return null;
  const trimmed = value.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  // Celé, nebo vůbec. Useknuté click ID je jiná hodnota, ne kratší verze
  // téže: Meta by ho nespárovala a my bychom ho přitom vedli jako platné.
  // Délkový strop je proto síto, ne nůžky - na rozdíl od UTM, které nesou
  // kampaň a zkrácení u nich nic nerozbije.
  if (!trimmed || trimmed.length > FBCLID_MAX_LENGTH) return null;
  return FBCLID_PATTERN.test(trimmed) ? trimmed : null;
}

/** Co je v téhle adrese. Čistá funkce, žádné úložiště. */
export function readLandingParamsFromSearch(search: string): LandingParams {
  const params = new URLSearchParams(search);
  return {
    fbclid: clickId(params.get("fbclid")),
    utmSource: cleaned(params.get("utm_source"), 200),
    utmMedium: cleaned(params.get("utm_medium"), 200),
    utmCampaign: cleaned(params.get("utm_campaign"), 200),
    utmContent: cleaned(params.get("utm_content"), 200),
    utmTerm: cleaned(params.get("utm_term"), 200),
  };
}

export function isEmptyLandingParams(params: LandingParams): boolean {
  return Object.values(params).every((value) => value === null);
}

/**
 * Novější hodnota vyhrává, ale jen když nějaká je. Druhá návštěva bez UTM
 * tedy nepřemaže kampaň, ze které kupující přišla; nový proklik z jiné
 * reklamy ano.
 */
export function mergeLandingParams(stored: LandingParams, incoming: LandingParams): LandingParams {
  const pick = (key: keyof LandingParams) => incoming[key] ?? stored[key];
  return {
    fbclid: pick("fbclid"),
    utmSource: pick("utmSource"),
    utmMedium: pick("utmMedium"),
    utmCampaign: pick("utmCampaign"),
    utmContent: pick("utmContent"),
    utmTerm: pick("utmTerm"),
  };
}

function readStorage(): LandingParams {
  try {
    const raw = window.sessionStorage.getItem(LANDING_PARAMS_STORAGE_KEY);
    if (!raw) return EMPTY_LANDING_PARAMS;
    const parsed = JSON.parse(raw) as Partial<LandingParams>;
    return mergeLandingParams(EMPTY_LANDING_PARAMS, {
      fbclid: clickId(typeof parsed.fbclid === "string" ? parsed.fbclid : null),
      utmSource: cleaned(typeof parsed.utmSource === "string" ? parsed.utmSource : null, 200),
      utmMedium: cleaned(typeof parsed.utmMedium === "string" ? parsed.utmMedium : null, 200),
      utmCampaign: cleaned(typeof parsed.utmCampaign === "string" ? parsed.utmCampaign : null, 200),
      utmContent: cleaned(typeof parsed.utmContent === "string" ? parsed.utmContent : null, 200),
      utmTerm: cleaned(typeof parsed.utmTerm === "string" ? parsed.utmTerm : null, 200),
    });
  } catch {
    /* privátní režim nebo zakázané úložiště */
    return EMPTY_LANDING_PARAMS;
  }
}

function writeStorage(params: LandingParams): void {
  try {
    if (isEmptyLandingParams(params)) {
      window.sessionStorage.removeItem(LANDING_PARAMS_STORAGE_KEY);
      return;
    }
    window.sessionStorage.setItem(LANDING_PARAMS_STORAGE_KEY, JSON.stringify(params));
  } catch {
    /* privátní režim nebo zakázané úložiště */
  }
}

/** Zapamatuje si, co je v adrese, a vrátí výsledný stav. */
export function rememberLandingParams(search: string): LandingParams {
  const incoming = readLandingParamsFromSearch(search);
  if (isEmptyLandingParams(incoming)) return readStorage();
  const merged = mergeLandingParams(readStorage(), incoming);
  writeStorage(merged);
  return merged;
}

export function readRememberedLandingParams(): LandingParams {
  return readStorage();
}

/** Odvolaný marketingový souhlas: click ID musí zmizet, kampaň smí zůstat. */
export function forgetLandingFbclid(): void {
  const stored = readStorage();
  if (stored.fbclid === null) return;
  writeStorage({ ...stored, fbclid: null });
}
