/**
 * Sdílená atribuční cookie pro celou zákaznickou cestu.
 *
 * ZRCADLO, NE ORIGINÁL
 * --------------------
 * Autoritou je `lib/analytics/attribution.ts` v repozitáři
 * `davidk-fbc/fit-bez-casu` (aplikace Fit Talíř). Tenhle soubor je jeho
 * zrcadlo pro prodejní web. Oba repozitáře jsou samostatné a nesdílejí
 * balíček, takže se to hlídá **kanonickým vzorkem**: `KANONICKY_VZOREK`
 * níž má stejnou podobu v obou repozitářích a v obou ho pojišťuje test.
 * Když se formát rozejde, spadne to na obou stranách.
 *
 * K ČEMU TO JE
 * -----------
 * Dnešní mechanismus (`lib/purchases/landing-params.ts`) drží atribuci
 * v `sessionStorage`. To je **per-origin**, takže přechod na
 * `fittalir.fitbezcasu.cz` ho nepřenese, a zavření prohlížeče ho smaže -
 * nákup po pěti dnech by tedy atribuci neměl z čeho vzít.
 *
 * Tahle cookie na `.fitbezcasu.cz` ten přechod přežije. **Nic
 * nenahrazuje:** `landing-params.ts` zůstává, jak je, protože na něm
 * stojí měření vánoční kuchařky a ostatních produktů. Tohle je přidaný
 * nosič pro cestu do aplikace, ne jeho výměna.
 */

export const ATTRIBUTION_SCHEMA_VERSION = 2;
export const ATTRIBUTION_COOKIE_NAME = "fbc_attr";
export const ATTRIBUTION_COOKIE_DOMAIN = ".fitbezcasu.cz";
export const ATTRIBUTION_MAX_AGE_DAYS = 90;
export const ATTRIBUTION_COOKIE_MAX_BYTES = 1200;

/**
 * Kanonický vzorek. Musí být znak za znak stejný v obou repozitářích a
 * obě strany ho musí přečíst na tentýž výsledek.
 */
export const KANONICKY_VZOREK =
  '{"v":2,"ft":{"s":"facebook","m":"cpc","c":"vanoce","lp":"/kucharky/vanocni","r":"https://www.facebook.com","at":"2026-12-01T10:00:00.000Z"},"lt":{"s":"facebook","m":"cpc","c":"vanoce","lp":"/kucharky/vanocni","r":"https://www.facebook.com","at":"2026-12-01T10:00:00.000Z"},"ids":{"fbclid":"IwAR0x"},"ica":"2026-12-01T10:00:00.000Z","ca":true,"cm":true,"cat":"2026-12-01T09:55:00.000Z"}';

export type SharedConsent = {
  analytics: boolean;
  marketing: boolean;
  /**
   * Kdy uživatelka o souhlasu rozhodla (z `lib/consent/storage`).
   *
   * Aplikace podle toho pozná snapshot starší než odvolání souhlasu -
   * bez toho by odvolání na telefonu obešel notebook, na kterém leží
   * původní cookie a původní lokální souhlas.
   */
  decidedAt: string | null;
};

export type SharedTouch = {
  source: string | null;
  medium: string | null;
  campaign: string | null;
  content: string | null;
  term: string | null;
  utmId: string | null;
  landingPath: string | null;
  referrerOrigin: string | null;
  capturedAt: string | null;
};

export type SharedClickIds = {
  fbclid: string | null;
  gclid: string | null;
  gbraid: string | null;
  wbraid: string | null;
};

export type SharedSnapshot = {
  version: number;
  firstTouch: SharedTouch;
  lastTouch: SharedTouch;
  clickIds: SharedClickIds;
  /** Kdy přišlo click ID. Mění se jen s novým, ne novou návštěvou. */
  clickIdsCapturedAt: string | null;
  /** Kdy si atribuci převzal účet v aplikaci. Tady se jen přenáší. */
  claimedAt: string | null;
  consent: SharedConsent;
};

export const EMPTY_TOUCH: SharedTouch = {
  source: null,
  medium: null,
  campaign: null,
  content: null,
  term: null,
  utmId: null,
  landingPath: null,
  referrerOrigin: null,
  capturedAt: null,
};

export const EMPTY_CLICK_IDS: SharedClickIds = { fbclid: null, gclid: null, gbraid: null, wbraid: null };

export const EMPTY_SNAPSHOT: SharedSnapshot = {
  version: ATTRIBUTION_SCHEMA_VERSION,
  firstTouch: EMPTY_TOUCH,
  lastTouch: EMPTY_TOUCH,
  clickIds: EMPTY_CLICK_IDS,
  clickIdsCapturedAt: null,
  claimedAt: null,
  consent: { analytics: false, marketing: false, decidedAt: null },
};

// --- Validace hodnot (zrcadlo lib/analytics/personal-data.ts) --------

const PERSONAL_DATA_PATTERNS: readonly (readonly [string, RegExp])[] = [
  ["e-mail", /@/],
  // NENÍ to „devět a více číslic": tím padala i legitimní číselná ID
  // kampaní (Meta dává do utm_id sedmnáctimístné číslo, Google Ads
  // jedenáctimístné). Hlídá se tvar čísla zákaznice, ne délka.
  ["telefonní číslo", /(?:^|\D)(?:\+?420)?[67]\d{8}(?!\d)/],
  ["číslo uvedené jako doklad nebo telefon", /(?:telefon|tel|mobil|doklad|rodnecislo|rodnecis|pas)\D{0,3}\d{6,}/i],
  ["token", /eyJ|bearer\s|sb-[a-z0-9-]*-auth-token/i],
  ["tělesný údaj", /\d+\s*(kg|kilo|cm|bmi)\b|bmi[\s._-]*\d+/i],
  ["zdravotní údaj", /(diabet|cukrovka|insulin|inzulin|celiakie|stitna|štítná|tehotenstv|těhotenstv|alergi)/i],
];

const MAX_DELKA_KAMPANE = 100;
const MAX_DELKA_CLICK_ID = 400;
const CLICK_ID_PATTERN = /^[0-9A-Za-z._-]+$/;
const RIDICI_ZNAKY = /[\u0000-\u001f\u007f]/g;
const BEZPECNE_ZNAKY_KAMPANE = /[^A-Za-z0-9._~\-+%:/|() ]/g;

export function detectPersonalData(raw: string): string | null {
  let uroven = raw;

  for (let i = 0; i <= 3; i += 1) {
    const bezOddelovacu = uroven.replace(/[\s._+-]/g, "");

    for (const [popis, vzor] of PERSONAL_DATA_PATTERNS) {
      if (vzor.test(uroven) || vzor.test(bezOddelovacu)) return popis;
    }

    let dalsi: string;

    try {
      dalsi = decodeURIComponent(uroven);
    } catch {
      break;
    }

    if (dalsi === uroven) break;

    uroven = dalsi;
  }

  return null;
}

export function sanitizeCampaignValue(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;

  const bezRidicich = raw.replace(RIDICI_ZNAKY, "").trim();

  if (bezRidicich === "") return null;
  if (detectPersonalData(bezRidicich) !== null) return null;

  const ocistene = bezRidicich.replace(BEZPECNE_ZNAKY_KAMPANE, "").slice(0, MAX_DELKA_KAMPANE);

  return ocistene === "" ? null : ocistene;
}

/** Celé, nebo vůbec: useknuté click ID je jiná hodnota, ne kratší verze. */
export function sanitizeClickId(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;

  const trimmed = raw.replace(RIDICI_ZNAKY, "").trim();

  if (trimmed === "" || trimmed.length > MAX_DELKA_CLICK_ID) return null;
  if (!CLICK_ID_PATTERN.test(trimmed)) return null;
  if (/@/.test(trimmed) || /^eyJ/.test(trimmed)) return null;

  return trimmed;
}

export function sanitizeReferrerOrigin(referrer: string | null | undefined): string | null {
  if (typeof referrer !== "string" || referrer === "") return null;

  try {
    return new URL(referrer).origin;
  } catch {
    return null;
  }
}

// --- Čtení, sloučení, obsah cookie ----------------------------------

export function readTouchFromLocation(
  href: string,
  referrer: string | null,
  now: Date,
): { touch: SharedTouch; clickIds: SharedClickIds } {
  let url: URL;

  try {
    url = new URL(href);
  } catch {
    return { touch: EMPTY_TOUCH, clickIds: EMPTY_CLICK_IDS };
  }

  const p = url.searchParams;

  return {
    touch: {
      source: sanitizeCampaignValue(p.get("utm_source")),
      medium: sanitizeCampaignValue(p.get("utm_medium")),
      campaign: sanitizeCampaignValue(p.get("utm_campaign")),
      content: sanitizeCampaignValue(p.get("utm_content")),
      term: sanitizeCampaignValue(p.get("utm_term")),
      utmId: sanitizeCampaignValue(p.get("utm_id")),
      landingPath: url.pathname.startsWith("/") ? url.pathname.slice(0, 200) : null,
      referrerOrigin: sanitizeReferrerOrigin(referrer),
      capturedAt: now.toISOString(),
    },
    clickIds: {
      fbclid: sanitizeClickId(p.get("fbclid")),
      gclid: sanitizeClickId(p.get("gclid")),
      gbraid: sanitizeClickId(p.get("gbraid")),
      wbraid: sanitizeClickId(p.get("wbraid")),
    },
  };
}

/** Jen `utm_source` nebo click ID. Samotný referrer kampaní není. */
export function hasCampaignSignal(touch: SharedTouch, clickIds: SharedClickIds): boolean {
  if (touch.source !== null) return true;

  return Object.values(clickIds).some((value) => value !== null);
}

/** Nese tenhle zdroj aspoň jeden kampaňový údaj? Click ID samo nestačí. */
export function hasCampaignFields(touch: SharedTouch): boolean {
  return touch.source !== null || touch.medium !== null || touch.campaign !== null || touch.utmId !== null;
}

/** Vyčistí, co daný souhlas nedovoluje - i zpětně, z už uloženého stavu. */
export function purgeByConsent(snapshot: SharedSnapshot, consent: SharedConsent): SharedSnapshot {
  if (!consent.analytics && !consent.marketing) {
    return { ...EMPTY_SNAPSHOT, consent };
  }

  // ČAS ZACHYCENÍ PADÁ SPOLU SE ZDROJEM.
  //
  // Dřív tu zůstával - sám o sobě přece neříká, odkud zákaznice přišla.
  // To platí, ale zůstat nesmí z jiného důvodu: `firstTouch` se zapisuje
  // JEN když je prázdný, a prázdnotu pozná právě podle `capturedAt`.
  // Čas bez zdroje by znamenal navždy nedoplnitelnou first-touch
  // atribuci - ani opětovné udělení souhlasu by ji už nespravilo.
  //
  // Stáří click ID nese `clickIdsCapturedAt`, takže se tím o nic
  // nepřichází.
  const zdroje = consent.analytics
    ? { firstTouch: snapshot.firstTouch, lastTouch: snapshot.lastTouch }
    : { firstTouch: EMPTY_TOUCH, lastTouch: EMPTY_TOUCH };

  return {
    version: ATTRIBUTION_SCHEMA_VERSION,
    ...zdroje,
    clickIds: consent.marketing ? snapshot.clickIds : EMPTY_CLICK_IDS,
    clickIdsCapturedAt: consent.marketing ? snapshot.clickIdsCapturedAt : null,
    claimedAt: snapshot.claimedAt,
    consent,
  };
}

/**
 * Náhrobek: cookie, která nese jedinou informaci - že souhlas padl, a kdy.
 *
 * PROČ NESTAČÍ COOKIE SMAZAT
 * --------------------------
 * Souhlas je per-origin `localStorage`, takže odvolání na prodejním webu
 * se do aplikace samo nedostane. A smazaná cookie je k nerozeznání od
 * „tahle zákaznice tu nikdy nebyla": aplikace by si dál myslela, že má
 * platný souhlas z vlastního origin, a dál by měřila.
 *
 * Náhrobek je proto výrok, ne mlčení. Neobsahuje žádný zdroj ani
 * identifikátor - jen `ca:false`, `cm:false` a čas rozhodnutí.
 */
export function revocationSnapshot(decidedAt: string): SharedSnapshot {
  return {
    ...EMPTY_SNAPSHOT,
    consent: { analytics: false, marketing: false, decidedAt },
  };
}

export function isRevocationSnapshot(snapshot: SharedSnapshot): boolean {
  return !snapshot.consent.analytics && !snapshot.consent.marketing && snapshot.consent.decidedAt !== null;
}

/**
 * Souhlas platný pro tenhle origin po přihlédnutí ke sdílené cookie.
 *
 * NESYMETRICKÉ SCHVÁLNĚ: novější rozhodnutí ze sdílené cookie umí účel
 * jedině **vypnout**, nikdy zapnout. Odvolání musí překročit subdoménu,
 * protože je to vůle uživatelky. Udělení ne: souhlas se dává na tom
 * origin, kde ho banner nabídl, a cookie by jinak byla způsob, jak si
 * souhlas „přinést" odjinud.
 *
 * Starší sdílené rozhodnutí se ignoruje celé - jinak by odvolání z
 * minulého týdne přebilo dnešní udělení a zákaznice by svůj souhlas
 * nemohla obnovit.
 */
export function resolveConsent(local: SharedConsent, shared: SharedConsent): SharedConsent {
  const lokalni = local.decidedAt === null ? null : Date.parse(local.decidedAt);
  const sdilene = shared.decidedAt === null ? null : Date.parse(shared.decidedAt);
  const platnyLokalni = lokalni !== null && !Number.isNaN(lokalni) ? lokalni : null;
  const platneSdilene = sdilene !== null && !Number.isNaN(sdilene) ? sdilene : null;

  const sdileneJeNovejsi = platneSdilene !== null && (platnyLokalni === null || platneSdilene > platnyLokalni);

  if (!sdileneJeNovejsi) return local;

  return {
    analytics: local.analytics && shared.analytics,
    marketing: local.marketing && shared.marketing,
    decidedAt: shared.decidedAt,
  };
}

export function mergeAttribution(
  stored: SharedSnapshot,
  incoming: { touch: SharedTouch; clickIds: SharedClickIds },
  consent: SharedConsent,
): SharedSnapshot {
  if (!consent.analytics && !consent.marketing) {
    return { ...EMPTY_SNAPSHOT, consent };
  }

  const ulozene = purgeByConsent(stored, consent);
  // Bez analytického souhlasu nenese příchozí zdroj ani čas. Čas
  // zachycení příchozího požadavku se drží zvlášť, protože je potřeba na
  // stáří click ID - ne jako pozůstatek zdroje, který se zapsat nesměl.
  const kdy = incoming.touch.capturedAt;
  const prichozi: SharedTouch = consent.analytics ? incoming.touch : EMPTY_TOUCH;
  const signal = hasCampaignFields(prichozi);
  const noveClickId = consent.marketing && Object.values(incoming.clickIds).some((value) => value !== null);

  return {
    version: ATTRIBUTION_SCHEMA_VERSION,
    firstTouch: ulozene.firstTouch.capturedAt === null && signal ? prichozi : ulozene.firstTouch,
    lastTouch: signal ? prichozi : ulozene.lastTouch,
    clickIds: consent.marketing
      ? {
          fbclid: incoming.clickIds.fbclid ?? ulozene.clickIds.fbclid,
          gclid: incoming.clickIds.gclid ?? ulozene.clickIds.gclid,
          gbraid: incoming.clickIds.gbraid ?? ulozene.clickIds.gbraid,
          wbraid: incoming.clickIds.wbraid ?? ulozene.clickIds.wbraid,
        }
      : EMPTY_CLICK_IDS,
    clickIdsCapturedAt: noveClickId ? (kdy ?? ulozene.clickIdsCapturedAt) : ulozene.clickIdsCapturedAt,
    claimedAt: ulozene.claimedAt,
    consent,
  };
}

export function isEmptySnapshot(snapshot: SharedSnapshot): boolean {
  return (
    snapshot.firstTouch.capturedAt === null &&
    snapshot.lastTouch.capturedAt === null &&
    Object.values(snapshot.clickIds).every((value) => value === null)
  );
}

type SerializedTouch = {
  s?: string;
  m?: string;
  c?: string;
  ct?: string;
  t?: string;
  i?: string;
  lp?: string;
  r?: string;
  at?: string;
};

const PORADI_OBETOVANI: readonly (readonly ["ft" | "lt", keyof SerializedTouch])[] = [
  ["lt", "t"],
  ["ft", "t"],
  ["lt", "ct"],
  ["ft", "ct"],
  ["lt", "r"],
  ["ft", "r"],
  ["lt", "lp"],
  ["ft", "lp"],
  ["lt", "m"],
  ["ft", "m"],
  ["lt", "i"],
  ["ft", "i"],
];

const NEJKRATSI_KAMPAN = 40;

function serializeTouch(touch: SharedTouch): SerializedTouch | undefined {
  if (touch.capturedAt === null) return undefined;

  const out: SerializedTouch = {};

  if (touch.source) out.s = touch.source;
  if (touch.medium) out.m = touch.medium;
  if (touch.campaign) out.c = touch.campaign;
  if (touch.content) out.ct = touch.content;
  if (touch.term) out.t = touch.term;
  if (touch.utmId) out.i = touch.utmId;
  if (touch.landingPath) out.lp = touch.landingPath;
  if (touch.referrerOrigin) out.r = touch.referrerOrigin;
  out.at = touch.capturedAt;

  return out;
}

function parseTouch(raw: unknown): SharedTouch {
  if (raw === null || typeof raw !== "object") return EMPTY_TOUCH;

  const t = raw as SerializedTouch;
  const at = typeof t.at === "string" ? t.at : null;

  if (at === null || Number.isNaN(Date.parse(at))) return EMPTY_TOUCH;

  return {
    source: sanitizeCampaignValue(t.s),
    medium: sanitizeCampaignValue(t.m),
    campaign: sanitizeCampaignValue(t.c),
    content: sanitizeCampaignValue(t.ct),
    term: sanitizeCampaignValue(t.t),
    utmId: sanitizeCampaignValue(t.i),
    landingPath: typeof t.lp === "string" && t.lp.startsWith("/") ? t.lp.slice(0, 200) : null,
    referrerOrigin: sanitizeReferrerOrigin(t.r),
    capturedAt: at,
  };
}

export function serializeAttribution(snapshot: SharedSnapshot): string {
  const telo: Record<string, unknown> = { v: ATTRIBUTION_SCHEMA_VERSION };
  const ft = serializeTouch(snapshot.firstTouch);
  const lt = serializeTouch(snapshot.lastTouch);

  if (ft) telo.ft = ft;
  if (lt) telo.lt = lt;

  const ids = Object.fromEntries(Object.entries(snapshot.clickIds).filter(([, v]) => v !== null));

  if (Object.keys(ids).length > 0) telo.ids = ids;

  if (snapshot.clickIdsCapturedAt) telo.ica = snapshot.clickIdsCapturedAt;
  if (snapshot.claimedAt) telo.cl = snapshot.claimedAt;

  telo.ca = snapshot.consent.analytics;
  telo.cm = snapshot.consent.marketing;

  // Čas rozhodnutí o souhlasu se neobětuje nikdy: je to bezpečnostní
  // prvek, bez kterého by starý snapshot mohl obnovit odvolaný souhlas.
  if (snapshot.consent.decidedAt) telo.cat = snapshot.consent.decidedAt;

  let out = JSON.stringify(telo);

  for (const [kde, pole] of PORADI_OBETOVANI) {
    if (out.length <= ATTRIBUTION_COOKIE_MAX_BYTES) break;

    const touch = telo[kde] as SerializedTouch | undefined;

    if (touch && touch[pole] !== undefined) {
      delete touch[pole];
      out = JSON.stringify(telo);
    }
  }

  if (out.length > ATTRIBUTION_COOKIE_MAX_BYTES) {
    for (const kde of ["ft", "lt"] as const) {
      const touch = telo[kde] as SerializedTouch | undefined;

      if (!touch) continue;

      for (const pole of ["s", "c"] as const) {
        const hodnota = touch[pole];

        if (typeof hodnota === "string" && hodnota.length > NEJKRATSI_KAMPAN) {
          touch[pole] = hodnota.slice(0, NEJKRATSI_KAMPAN);
        }
      }
    }

    out = JSON.stringify(telo);
  }

  return out;
}

export function parseAttribution(raw: string | null | undefined): SharedSnapshot {
  if (typeof raw !== "string" || raw === "") return EMPTY_SNAPSHOT;
  if (raw.length > ATTRIBUTION_COOKIE_MAX_BYTES * 2) return EMPTY_SNAPSHOT;

  let telo: Record<string, unknown>;

  try {
    const parsed: unknown = JSON.parse(raw);

    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return EMPTY_SNAPSHOT;

    telo = parsed as Record<string, unknown>;
  } catch {
    return EMPTY_SNAPSHOT;
  }

  if (telo.v !== ATTRIBUTION_SCHEMA_VERSION) return EMPTY_SNAPSHOT;

  const ids = (telo.ids ?? {}) as Record<string, unknown>;
  const clickIds = {
    fbclid: sanitizeClickId(typeof ids.fbclid === "string" ? ids.fbclid : null),
    gclid: sanitizeClickId(typeof ids.gclid === "string" ? ids.gclid : null),
    gbraid: sanitizeClickId(typeof ids.gbraid === "string" ? ids.gbraid : null),
    wbraid: sanitizeClickId(typeof ids.wbraid === "string" ? ids.wbraid : null),
  };
  const maClickId = Object.values(clickIds).some((value) => value !== null);

  return {
    version: ATTRIBUTION_SCHEMA_VERSION,
    firstTouch: parseTouch(telo.ft),
    lastTouch: parseTouch(telo.lt),
    clickIds,
    clickIdsCapturedAt: maClickId ? cas(telo.ica) : null,
    claimedAt: cas(telo.cl),
    consent: { analytics: telo.ca === true, marketing: telo.cm === true, decidedAt: cas(telo.cat) },
  };
}

/**
 * Čas z cookie. Nesmí být nesmysl ani budoucnost: čas v budoucnosti by
 * šel použít na to, aby starší rozhodnutí o souhlasu vypadalo jako
 * novější, a tím obešlo odvolání.
 */
function cas(raw: unknown): string | null {
  if (typeof raw !== "string" || raw === "") return null;

  const ms = Date.parse(raw);

  if (Number.isNaN(ms)) return null;
  if (ms > Date.now() + 60 * 60 * 1000) return null;

  return raw;
}

// --- Cookie v prohlížeči --------------------------------------------

export function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;

  for (const part of document.cookie.split(";")) {
    const index = part.indexOf("=");

    if (index === -1) continue;
    if (part.slice(0, index).trim() !== name) continue;

    try {
      return decodeURIComponent(part.slice(index + 1));
    } catch {
      return null;
    }
  }

  return null;
}

export function readAttributionCookie(): SharedSnapshot {
  return parseAttribution(readCookie(ATTRIBUTION_COOKIE_NAME));
}

export function writeAttributionCookie(snapshot: SharedSnapshot): boolean {
  if (typeof document === "undefined") return false;

  const hodnota = serializeAttribution(snapshot);

  if (hodnota.length > ATTRIBUTION_COOKIE_MAX_BYTES) return false;

  const lokalni = location.hostname === "localhost" || location.hostname === "127.0.0.1";
  const casti = [
    `${ATTRIBUTION_COOKIE_NAME}=${encodeURIComponent(hodnota)}`,
    "path=/",
    `max-age=${ATTRIBUTION_MAX_AGE_DAYS * 24 * 60 * 60}`,
    "samesite=lax",
  ];

  if (!lokalni) {
    casti.push(`domain=${ATTRIBUTION_COOKIE_DOMAIN}`, "secure");
  }

  try {
    document.cookie = casti.join("; ");

    return true;
  } catch {
    return false;
  }
}

export function deleteAttributionCookie(): void {
  if (typeof document === "undefined") return;

  const lokalni = location.hostname === "localhost" || location.hostname === "127.0.0.1";
  const varianty = lokalni ? ["path=/"] : ["path=/", `path=/; domain=${ATTRIBUTION_COOKIE_DOMAIN}`];

  for (const varianta of varianty) {
    try {
      document.cookie = `${ATTRIBUTION_COOKIE_NAME}=; ${varianta}; max-age=0; samesite=lax`;
    } catch {
      /* zakázané úložiště */
    }
  }
}
