// Spustit: npx tsx --test lib/analytics/document-id-scrub.test.ts
//
// Tenhle skript stojí mezi číslem dokladu a vším měřením. Všechno, co se na
// něm dá pokazit, je tiché: nechá doklad v adrese a odejde do GA4; vezme
// s ním i atribuční parametry a zaplacená objednávka ztratí kampaň;
// zasáhne i jinde než na děkovací stránce; nebo doklad zahodí a návratová
// stránka přestane poznat stav platby. Testuje se proto chování -
// skutečným spuštěním skriptu - i zapojení, čtením zdrojáků.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { DOCUMENT_ID_STORAGE_KEY, SCRUB_SCRIPT, readDocumentId } from "./document-id-scrub";

const DOCUMENT_ID_PATTERN = /^[0-9]{1,18}$/;
const DOCUMENT_PARAMS = ["doklad", "id"] as const;

function cti(cesta: string): string {
  return readFileSync(fileURLToPath(new URL(cesta, import.meta.url)), "utf8");
}

/** Prohlížeč jen v tom rozsahu, který skript potřebuje. */
function okno(adresa: string, { uloziste = true }: { uloziste?: boolean } = {}) {
  const url = new URL(adresa);
  const store = new Map<string, string>();
  const win: Record<string, unknown> = {
    location: { pathname: url.pathname, search: url.search, hash: url.hash },
    history: {
      state: { nextjs: true },
      replaceState(state: unknown, _titulek: string, nova: string) {
        (win.history as { state: unknown }).state = state;
        const dalsi = new URL(nova, url.origin);
        const loc = win.location as { pathname: string; search: string; hash: string };
        loc.pathname = dalsi.pathname;
        loc.search = dalsi.search;
        loc.hash = dalsi.hash;
        (win as { __volaniReplaceState?: number }).__volaniReplaceState =
          ((win as { __volaniReplaceState?: number }).__volaniReplaceState ?? 0) + 1;
      },
    },
    sessionStorage: uloziste
      ? {
          setItem: (k: string, v: string) => void store.set(k, v),
          getItem: (k: string) => store.get(k) ?? null,
        }
      : {
          setItem() {
            throw new Error("úložiště zakázané");
          },
          getItem() {
            throw new Error("úložiště zakázané");
          },
        },
  };
  return { win, store };
}

function spust(adresa: string, volby?: { uloziste?: boolean }) {
  const { win, store } = okno(adresa, volby);
  new Function("window", "URLSearchParams", SCRUB_SCRIPT)(win, URLSearchParams);
  const loc = win.location as { pathname: string; search: string; hash: string };
  return { win, store, adresa: loc.pathname + loc.search + loc.hash };
}

test("doklad zmizí z adresy děkovací stránky", () => {
  const { adresa, win, store } = spust("https://web.fitbezcasu.cz/dekujeme/vanocni-kucharka?doklad=2026123456");
  assert.equal(adresa, "/dekujeme/vanocni-kucharka");
  assert.equal((win as { __fbcDocumentId?: string }).__fbcDocumentId, "2026123456");
  assert.equal(store.get(DOCUMENT_ID_STORAGE_KEY), "2026123456");
});

test("funguje i pod druhým jménem parametru", () => {
  const { adresa, win } = spust("https://web.fitbezcasu.cz/dekujeme/vanocni-kucharka?id=7");
  assert.equal(adresa, "/dekujeme/vanocni-kucharka");
  assert.equal((win as { __fbcDocumentId?: string }).__fbcDocumentId, "7");
});

test("atribuční parametry i kotva zůstávají nedotčené", () => {
  const { adresa } = spust(
    "https://web.fitbezcasu.cz/dekujeme/vanocni-kucharka?utm_source=meta&doklad=2026123456&utm_medium=cpc&fbclid=ABC123&gclid=XYZ#diky",
  );
  assert.equal(adresa, "/dekujeme/vanocni-kucharka?utm_source=meta&utm_medium=cpc&fbclid=ABC123&gclid=XYZ#diky");
});

test("nesmyslná hodnota se z adresy taky odstraní, ale neuloží se", () => {
  const { adresa, win } = spust("https://web.fitbezcasu.cz/dekujeme/vanocni-kucharka?doklad=neco-divneho");
  assert.equal(adresa, "/dekujeme/vanocni-kucharka");
  assert.equal((win as { __fbcDocumentId?: string }).__fbcDocumentId, undefined);
});

test("mimo děkovací stránku se nesahá na nic", () => {
  const vstup = "https://web.fitbezcasu.cz/objednavka/vanocni-kucharka?doklad=2026123456&utm_source=meta";
  const { adresa, win } = spust(vstup);
  assert.equal(adresa, "/objednavka/vanocni-kucharka?doklad=2026123456&utm_source=meta");
  assert.equal((win as { __volaniReplaceState?: number }).__volaniReplaceState, undefined);
});

test("bez parametrů dokladu se adresa vůbec nepřepisuje", () => {
  const { adresa, win } = spust("https://web.fitbezcasu.cz/dekujeme/vanocni-kucharka?utm_source=meta");
  assert.equal(adresa, "/dekujeme/vanocni-kucharka?utm_source=meta");
  assert.equal((win as { __volaniReplaceState?: number }).__volaniReplaceState, undefined);
});

test("zakázané úložiště úklid nezastaví", () => {
  const { adresa, win } = spust("https://web.fitbezcasu.cz/dekujeme/vanocni-kucharka?doklad=2026123456", {
    uloziste: false,
  });
  assert.equal(adresa, "/dekujeme/vanocni-kucharka");
  assert.equal((win as { __fbcDocumentId?: string }).__fbcDocumentId, "2026123456");
});

test("skript běží jen jednou", () => {
  const { win } = okno("https://web.fitbezcasu.cz/dekujeme/vanocni-kucharka?doklad=2026123456");
  new Function("window", "URLSearchParams", SCRUB_SCRIPT)(win, URLSearchParams);
  const poPrvnim = (win as { __volaniReplaceState?: number }).__volaniReplaceState;
  new Function("window", "URLSearchParams", SCRUB_SCRIPT)(win, URLSearchParams);
  assert.equal((win as { __volaniReplaceState?: number }).__volaniReplaceState, poPrvnim);
});

test("návratová stránka doklad najde ve všech třech zdrojích", () => {
  const globalniWindow = globalThis as unknown as { window?: unknown };
  const puvodni = globalniWindow.window;
  try {
    // jen v adrese (skript neběžel)
    globalniWindow.window = { location: { search: "?doklad=111" }, sessionStorage: { getItem: () => null } };
    assert.equal(readDocumentId(DOCUMENT_ID_PATTERN, DOCUMENT_PARAMS), "111");
    // jen na window (skript adresu uklidil)
    globalniWindow.window = { location: { search: "" }, __fbcDocumentId: "222", sessionStorage: { getItem: () => null } };
    assert.equal(readDocumentId(DOCUMENT_ID_PATTERN, DOCUMENT_PARAMS), "222");
    // jen v sessionStorage (znovunačtení už uklizené adresy)
    globalniWindow.window = { location: { search: "" }, sessionStorage: { getItem: () => "333" } };
    assert.equal(readDocumentId(DOCUMENT_ID_PATTERN, DOCUMENT_PARAMS), "333");
    // nic
    globalniWindow.window = { location: { search: "" }, sessionStorage: { getItem: () => null } };
    assert.equal(readDocumentId(DOCUMENT_ID_PATTERN, DOCUMENT_PARAMS), null);
  } finally {
    globalniWindow.window = puvodni;
  }
});

test("ZAPOJENÍ: skript jde do stránky před GTM a jako beforeInteractive", () => {
  const komponenta = cti("../../components/analytics/document-id-scrub.tsx");
  assert.match(komponenta, /strategy="beforeInteractive"/);

  const layout = cti("../../app/layout.tsx");
  const poziceScrub = layout.indexOf("<DocumentIdScrub />");
  const poziceGtm = layout.indexOf("<GoogleTagManager");
  assert.ok(poziceScrub > 0, "layout musí vykreslovat DocumentIdScrub");
  assert.ok(poziceGtm > 0, "layout musí vykreslovat GoogleTagManager");
  assert.ok(poziceScrub < poziceGtm, "úklid adresy musí být ve stránce dřív než GTM");
});

test("ZAPOJENÍ: návratová stránka čte doklad přes sdílenou funkci, ne přímo z adresy", () => {
  const orderReturn = cti("../../components/cookbooks/OrderReturn.tsx");
  assert.match(orderReturn, /readDocumentId\(/);
  const kod = orderReturn.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  assert.ok(
    !/new URLSearchParams\(window\.location\.search\)/.test(kod),
    "doklad se už nemá číst přímo z adresy - jinak by přestal fungovat po úklidu",
  );
});
