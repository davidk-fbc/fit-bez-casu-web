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
 * `fbclid` je identifikátor reklamního prokliku, tedy marketingový
 * identifikátor i osobní údaj. Do úložiště prohlížeče se **nezapisuje,
 * dokud není marketingový souhlas udělen**. Do rozhodnutí existuje jen v
 * paměti stránky: přežije přechod na jinou stránku, protože modul žije
 * dál, ale ne tvrdé načtení ani novou kartu. Zásady cookies říkají, že
 * marketingové technologie se používají jen po předchozím souhlasu, a
 * tohle je ta implementace.
 *
 * Cena je známá a přijatá: kdo lištu odklikne až po tvrdém načtení další
 * stránky, o click ID přijde. Správně respektovaný souhlas je přednější
 * než maximální atribuce.
 *
 * Odmítnutí i odvolání souhlasu hodnotu smaže z paměti i z úložiště -
 * včetně té, kterou tam zapsaly starší verze webu. Dřív odmítnutý souhlas
 * se už nedoplňuje: po odmítnutí přijde nový proklik z reklamy a jeho
 * click ID se nikam neuloží.
 *
 * UTM se dnes ukládají i před rozhodnutím o souhlasu. Jestli je to tak v
 * pořádku, je **otevřený bod** - viz "Otevřené body" v
 * docs/mereni-nakupu-simpleshop.md. To, že UTM nejsou osobní údaj, k tomu
 * samo nestačí: § 89(3) ZEK váže povinnost na ukládání do koncového
 * zařízení, ne na povahu uložené hodnoty. Dokud to není posouzené, chová
 * se kód jako dřív a nic se tu nemění.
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

/**
 * Stav marketingového souhlasu, jak ho tenhle modul potřebuje.
 * `unknown` je lišta, kterou kupující ještě neodklikla - není to totéž
 * jako odmítnutí: click ID se zatím nesmí uložit, ale ani zahodit.
 */
export type MarketingConsent = "granted" | "denied" | "unknown";

/**
 * Click ID do rozhodnutí o souhlasu. Žije jen v paměti stránky, žádné
 * úložiště. Modul se mezi stránkami neodpojuje, takže přechod na
 * objednávku to přežije; tvrdé načtení ne, a to je tak správně - bez
 * souhlasu nemá click ID kde jinde být.
 */
let pendingFbclid: string | null = null;

/** Jen pro testy: paměť modulu nejde mezi případy jinak vynulovat. */
export function resetPendingFbclid(): void {
  pendingFbclid = null;
}

/**
 * Click ID, které se smí použít. Bez marketingového souhlasu nikdy žádné,
 * ani to, co v úložišti nechala starší verze webu.
 */
function allowedFbclid(marketing: MarketingConsent, stored: LandingParams): string | null {
  if (marketing !== "granted") return null;
  return pendingFbclid ?? stored.fbclid;
}

/**
 * Zapamatuje si, co je v adrese, a vrátí výsledný stav. Volá se při
 * každém načtení stránky, při každém přechodu a při každé změně souhlasu -
 * jinak by nový proklik po odmítnutí zůstal v úložišti ležet.
 */
export function rememberLandingParams(search: string, marketing: MarketingConsent): LandingParams {
  const incoming = readLandingParamsFromSearch(search);
  if (incoming.fbclid !== null) pendingFbclid = incoming.fbclid;
  // Odmítnutý nebo odvolaný souhlas: z paměti to musí zmizet taky, ne jen
  // z úložiště. Jinak by se click ID vrátilo, kdyby souhlas znovu přišel.
  if (marketing === "denied") pendingFbclid = null;

  const stored = readStorage();
  const campaign = mergeLandingParams({ ...stored, fbclid: null }, { ...incoming, fbclid: null });
  const result = { ...campaign, fbclid: allowedFbclid(marketing, stored) };

  // Zapisuje se vždycky, i když v adrese nic nebylo: tohle je jediné
  // místo, které z úložiště odklízí click ID po odmítnutí souhlasu.
  writeStorage(result);
  return result;
}

export function readRememberedLandingParams(marketing: MarketingConsent): LandingParams {
  const stored = readStorage();
  return { ...stored, fbclid: allowedFbclid(marketing, stored) };
}
