import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import {
  ATTRIBUTION_COOKIE_DOMAIN,
  ATTRIBUTION_COOKIE_MAX_BYTES,
  ATTRIBUTION_COOKIE_NAME,
  EMPTY_SNAPSHOT,
  KANONICKY_VZOREK,
  hasCampaignSignal,
  isEmptySnapshot,
  isRevocationSnapshot,
  mergeAttribution,
  parseAttribution,
  purgeByConsent,
  readTouchFromLocation,
  resolveConsent,
  revocationSnapshot,
  sanitizeCampaignValue,
  sanitizeClickId,
  serializeAttribution,
} from "@/lib/attribution/shared-cookie";

const ROZHODNUTO = "2026-12-01T09:55:00.000Z";

const KDY = new Date("2026-12-01T10:00:00.000Z");
const PLNY = { analytics: true, marketing: true, decidedAt: ROZHODNUTO };

test("kanonický vzorek se přečte na očekávaný stav", () => {
  // Tenhle vzorek musí být znak za znak stejný i v repozitáři aplikace a
  // obě strany ho musí přečíst na tentýž výsledek. Je to jediná pojistka
  // proti rozejití dvou zrcadel ve dvou repozitářích.
  const stav = parseAttribution(KANONICKY_VZOREK);

  assert.equal(stav.firstTouch.source, "facebook");
  assert.equal(stav.firstTouch.campaign, "vanoce");
  assert.equal(stav.firstTouch.landingPath, "/kucharky/vanocni");
  assert.equal(stav.firstTouch.referrerOrigin, "https://www.facebook.com");
  assert.equal(stav.firstTouch.capturedAt, "2026-12-01T10:00:00.000Z");
  assert.equal(stav.lastTouch.campaign, "vanoce");
  assert.equal(stav.clickIds.fbclid, "IwAR0x");
  assert.equal(stav.consent.analytics, true);
  assert.equal(stav.consent.marketing, true);
});

test("kanonický vzorek projde serializací beze změny", () => {
  assert.equal(serializeAttribution(parseAttribution(KANONICKY_VZOREK)), KANONICKY_VZOREK);
});

test("zachycení z prodejní stránky kuchařky", () => {
  const prichozi = readTouchFromLocation(
    "https://web.fitbezcasu.cz/kucharky/vanocni?utm_source=facebook&utm_medium=cpc&utm_campaign=vanoce&fbclid=IwAR0x",
    "https://www.facebook.com/",
    KDY,
  );
  const stav = mergeAttribution(EMPTY_SNAPSHOT, prichozi, PLNY);

  assert.equal(stav.firstTouch.campaign, "vanoce");
  assert.equal(stav.firstTouch.landingPath, "/kucharky/vanocni");
  assert.equal(stav.clickIds.fbclid, "IwAR0x");
});

test("první zdroj se další návštěvou nepřepíše", () => {
  const prvni = mergeAttribution(
    EMPTY_SNAPSHOT,
    readTouchFromLocation("https://web.fitbezcasu.cz/?utm_source=facebook&utm_campaign=prvni", null, KDY),
    PLNY,
  );
  const druha = mergeAttribution(
    prvni,
    readTouchFromLocation(
      "https://web.fitbezcasu.cz/?utm_source=google&utm_campaign=druha",
      null,
      new Date("2026-12-02T10:00:00.000Z"),
    ),
    PLNY,
  );

  assert.equal(druha.firstTouch.campaign, "prvni");
  assert.equal(druha.lastTouch.campaign, "druha");
});

test("samotný referrer není kampaňový signál", () => {
  const prichozi = readTouchFromLocation("https://web.fitbezcasu.cz/", "https://www.seznam.cz/", KDY);

  assert.equal(hasCampaignSignal(prichozi.touch, prichozi.clickIds), false);
});

test("bez souhlasu se neuloží nic", () => {
  const prichozi = readTouchFromLocation("https://web.fitbezcasu.cz/?utm_source=fb&fbclid=IwAR0x", null, KDY);

  assert.ok(isEmptySnapshot(mergeAttribution(EMPTY_SNAPSHOT, prichozi, { analytics: false, marketing: false, decidedAt: ROZHODNUTO })));
});

test("citlivá hodnota v povoleném parametru neprojde", () => {
  assert.equal(sanitizeCampaignValue("jmeno@example.com"), null);
  assert.equal(sanitizeCampaignValue("jmeno%2540example.com"), null);
  assert.equal(sanitizeCampaignValue("hubnuti-80kg"), null);
  assert.equal(sanitizeCampaignValue("bmi-27"), null);
  assert.equal(sanitizeCampaignValue("601234567"), null);
  assert.equal(sanitizeCampaignValue("fb-hubnuti-leden"), "fb-hubnuti-leden");
});

test("useknuté click ID se zahodí, nezkrátí", () => {
  assert.equal(sanitizeClickId("b".repeat(401)), null);
  assert.equal(sanitizeClickId("abc def"), null);
});

test("dnešní mechanismus zůstává nedotčený", () => {
  // Na `landing-params.ts` stojí měření vánoční kuchařky. Sdílená cookie
  // je přidaný nosič, ne jeho výměna.
  const landing = readFileSync("lib/purchases/landing-params.ts", "utf8");

  assert.ok(landing.includes("LANDING_PARAMS_STORAGE_KEY"), "landing-params musí zůstat");
  assert.ok(landing.includes("sessionStorage"), "a dál používat sessionStorage");

  const layout = readFileSync("app/layout.tsx", "utf8");

  assert.ok(layout.includes("<LandingParams />"), "LandingParams zůstává v layoutu");
  assert.ok(layout.includes("<SharedAttribution />"), "a vedle něj je nový nosič");
});

test("cookie je omezená rozsahem, životností a obsahem", () => {
  assert.equal(ATTRIBUTION_COOKIE_NAME, "fbc_attr");
  assert.equal(ATTRIBUTION_COOKIE_DOMAIN, ".fitbezcasu.cz");

  const stav = mergeAttribution(
    EMPTY_SNAPSHOT,
    readTouchFromLocation(
      `https://web.fitbezcasu.cz/kucharky/vanocni?utm_source=${"x".repeat(100)}&utm_medium=${"y".repeat(100)}&utm_campaign=${"z".repeat(100)}&utm_content=${"a".repeat(100)}&utm_term=${"b".repeat(100)}&utm_id=${"c".repeat(100)}&fbclid=${"d".repeat(200)}`,
      "https://www.facebook.com/",
      KDY,
    ),
    PLNY,
  );

  assert.ok(serializeAttribution(stav).length <= ATTRIBUTION_COOKIE_MAX_BYTES);
});

test("odvolání jednoho účelu vyčistí i to, co už v cookie leží", () => {
  const plny = mergeAttribution(
    EMPTY_SNAPSHOT,
    readTouchFromLocation(
      "https://web.fitbezcasu.cz/kucharky/vanocni?utm_source=facebook&utm_campaign=vanoce&fbclid=IwAR0x",
      "https://www.facebook.com/",
      new Date("2026-12-01T10:00:00.000Z"),
    ),
    PLNY,
  );

  assert.equal(plny.firstTouch.campaign, "vanoce");
  assert.equal(plny.clickIdsCapturedAt, "2026-12-01T10:00:00.000Z");

  const bezAnalytiky = purgeByConsent(plny, { analytics: false, marketing: true, decidedAt: ROZHODNUTO });

  assert.equal(bezAnalytiky.firstTouch.campaign, null, "uložená kampaň musí zmizet, ne jen ta příchozí");
  assert.equal(bezAnalytiky.clickIds.fbclid, "IwAR0x");

  const bezMarketingu = purgeByConsent(plny, { analytics: true, marketing: false, decidedAt: ROZHODNUTO });

  assert.equal(bezMarketingu.clickIds.fbclid, null);
  assert.equal(bezMarketingu.clickIdsCapturedAt, null, "bez identifikátoru nemá co datovat");
  assert.equal(bezMarketingu.firstTouch.campaign, "vanoce");
});

test("číselné ID kampaně projde, telefonní číslo ne", () => {
  // Zrcadlo musí hodnotit stejně jako aplikace, jinak se do cookie
  // dostane něco, co aplikace zahodí - nebo naopak.
  for (const id of ["23851234567890123", "21456789012", "kampan-23851234567890123"]) {
    assert.equal(sanitizeCampaignValue(id), id);
  }

  for (const cislo of ["601234567", "601-234-567", "+420601234567", "tel-601234567"]) {
    assert.equal(sanitizeCampaignValue(cislo), null);
  }
});

// ---------------------------------------------------------------------
// Dokončení kontroly etapy B2: náhrobek, chronologie, doplnitelný
// první zdroj. Zrcadlo aplikace - stejná pravidla na obou stranách.
// ---------------------------------------------------------------------

test("čas zachycení padá spolu se zdrojem, aby šel první zdroj doplnit", () => {
  const plny = parseAttribution(KANONICKY_VZOREK);
  const bezAnalytiky = purgeByConsent(plny, { analytics: false, marketing: true, decidedAt: ROZHODNUTO });

  // TOHLE JE TEN NÁLEZ. Dřív tu `capturedAt` zůstával, a `firstTouch` se
  // zapisuje JEN když je prázdný - takže by first-touch atribuce byla
  // navždy nedoplnitelná.
  assert.equal(bezAnalytiky.firstTouch.capturedAt, null);
  assert.equal(bezAnalytiky.lastTouch.capturedAt, null);
  assert.equal(bezAnalytiky.clickIdsCapturedAt, "2026-12-01T10:00:00.000Z", "stáří click ID má vlastní čas");

  // A po opětovném udělení souhlasu se první zdroj skutečně doplní.
  const znovu = mergeAttribution(
    bezAnalytiky,
    readTouchFromLocation(
      "https://web.fitbezcasu.cz/kucharky/vanocni?utm_source=google&utm_medium=cpc&utm_campaign=leden",
      null,
      new Date("2026-12-20T10:00:00.000Z"),
    ),
    { analytics: true, marketing: true, decidedAt: "2026-12-20T09:00:00.000Z" },
  );

  assert.equal(znovu.firstTouch.campaign, "leden");
  assert.ok(znovu.firstTouch.capturedAt);
});

test("bez analytického souhlasu se nezapíše ani čas příchozího zdroje", () => {
  const prazdny = { ...EMPTY_SNAPSHOT };

  const po = mergeAttribution(
    prazdny,
    readTouchFromLocation(
      "https://web.fitbezcasu.cz/kucharky/vanocni?utm_source=facebook&utm_campaign=vanoce&fbclid=IwAR0x",
      null,
      new Date("2026-12-01T10:00:00.000Z"),
    ),
    { analytics: false, marketing: true, decidedAt: ROZHODNUTO },
  );

  assert.equal(po.firstTouch.capturedAt, null, "čas bez zdroje by first touch zablokoval");
  assert.equal(po.firstTouch.campaign, null);
  assert.equal(po.clickIds.fbclid, "IwAR0x", "marketingový souhlas platí");
  assert.equal(po.clickIdsCapturedAt, "2026-12-01T10:00:00.000Z", "a jeho stáří se eviduje");
});

test("náhrobek nese jen to, že souhlas padl, a kdy", () => {
  const nahrobek = revocationSnapshot("2026-12-10T12:00:00.000Z");

  assert.equal(isRevocationSnapshot(nahrobek), true);
  assert.equal(isEmptySnapshot(nahrobek), true, "žádný zdroj, žádný identifikátor");
  assert.equal(nahrobek.consent.decidedAt, "2026-12-10T12:00:00.000Z");

  // A přežije cestu cookie, jinak by ho aplikace nepřečetla.
  const zpatky = parseAttribution(serializeAttribution(nahrobek));

  assert.equal(isRevocationSnapshot(zpatky), true);
  assert.equal(zpatky.consent.decidedAt, "2026-12-10T12:00:00.000Z");

  // Prázdná cookie náhrobek NENÍ - „nikdy tu nebyla" se musí poznat od
  // „odvolala souhlas".
  assert.equal(isRevocationSnapshot(EMPTY_SNAPSHOT), false);
});

test("novější sdílené rozhodnutí účel vypne, nikdy nezapne", () => {
  const lokalniPlny = { analytics: true, marketing: true, decidedAt: "2026-12-01T09:00:00.000Z" };

  // Odvolání v aplikaci (novější) prodejní web zúží.
  const poOdvolani = resolveConsent(lokalniPlny, {
    analytics: false,
    marketing: false,
    decidedAt: "2026-12-10T12:00:00.000Z",
  });

  assert.equal(poOdvolani.analytics, false);
  assert.equal(poOdvolani.marketing, false);

  // Udělení ze sdílené cookie nezapne nic.
  const neudeli = resolveConsent(
    { analytics: false, marketing: false, decidedAt: "2026-12-01T09:00:00.000Z" },
    { analytics: true, marketing: true, decidedAt: "2026-12-10T12:00:00.000Z" },
  );

  assert.equal(neudeli.analytics, false, "souhlas se dává tam, kde ho banner nabídl");
  assert.equal(neudeli.marketing, false);

  // Starší sdílené rozhodnutí se ignoruje celé, jinak by odvolání z
  // minulého týdne přebilo dnešní udělení.
  const starsi = resolveConsent(lokalniPlny, {
    analytics: false,
    marketing: false,
    decidedAt: "2026-11-01T12:00:00.000Z",
  });

  assert.deepEqual(starsi, lokalniPlny);

  // Sdílená cookie bez času rozhodnutí nemá čím doložit, že je novější.
  const bezCasu = resolveConsent(lokalniPlny, { analytics: false, marketing: false, decidedAt: null });

  assert.deepEqual(bezCasu, lokalniPlny);
});

test("komponenta zapíše náhrobek, ne prázdno", () => {
  const zdroj = readFileSync("components/analytics/shared-attribution.tsx", "utf8");

  assert.ok(zdroj.includes("revocationSnapshot"), "odvolání musí být výrok, ne mlčení");
  assert.ok(zdroj.includes("resolveConsent"), "odvolání z aplikace musí dojít i sem");
});
