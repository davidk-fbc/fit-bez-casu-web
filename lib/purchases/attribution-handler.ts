import { randomBytes, randomUUID } from "node:crypto";
import { digest, jsonResponse, readJsonBody } from "@/lib/http/subscribe-request";
import type { PurchaseConfig } from "@/lib/purchases/config";
import { dispatchConversion, type DispatchDependencies } from "@/lib/purchases/dispatch";
import { findProductRuleByKey, type ProductRule } from "@/lib/purchases/products";
import { fetchSimpleShopDocument, type SimpleShopDocument } from "@/lib/purchases/simpleshop-client";
import type { AttributionRow, ChannelStatus, PurchaseStore } from "@/lib/purchases/store";
import { verifyPaidDocument } from "@/lib/purchases/verify-payment";

/**
 * Dvě chvíle, kdy náš vlastní web ví o nákupu něco, co server jinak nemá
 * šanci zjistit.
 *
 * 1. `start` - formulář SimpleShopu se vykreslil (tentýž okamžik jako
 *    begin_checkout). Prohlížeč pošle identifikátory měření a stav
 *    souhlasu; server založí nákupní proces a vrátí HttpOnly cookie s jeho
 *    ID.
 * 2. `order` - kupující se po objednání/zaplacení vrátila na naši stránku,
 *    kterou má SimpleShop nastavenou jako "URL po objednání". Tady se
 *    nákupní proces spojí s konkrétním dokladem, zjistí se stav platby pro
 *    děkovací stránku a doručí se konverze, kterou webhook o úhradě
 *    zastihl ještě bez atribuce.
 *
 * PROČ HttpOnly COOKIE A NE ID V URL
 * ----------------------------------
 * `checkout_id` se nikdy neobjeví v adrese ani v dataLayeru, takže ho nelze
 * odkoukat z Refereru ani z historie. Prohlížeč ho jen nosí; všechno
 * ostatní dělá server.
 *
 * SOUHLAS ROZHODUJE, CO SE VŮBEC ULOŽÍ
 * ------------------------------------
 * Bez analytického souhlasu se neuloží GA4 identifikátory, bez
 * marketingového Meta identifikátory, IP ani user agent. Není to jen
 * kontrola při odesílání: co se nesmí odeslat, to se ani neukládá.
 */

export const CHECKOUT_COOKIE_NAME = "fbc_checkout";
const CHECKOUT_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;
const CHECKOUT_ID_PATTERN = /^[0-9a-f]{32}$/;
const DOCUMENT_ID_PATTERN = /^[0-9]{1,18}$/;

export function newCheckoutId(): string {
  return randomBytes(16).toString("hex");
}

function cookieHeaderValue(checkoutId: string): string {
  return [
    `${CHECKOUT_COOKIE_NAME}=${checkoutId}`,
    "Path=/",
    `Max-Age=${CHECKOUT_COOKIE_MAX_AGE_SECONDS}`,
    "HttpOnly",
    "Secure",
    // Lax, a ne Strict: kupující se vrací přes přesměrování z platební
    // brány, tedy navigací z cizí domény. Se Strict by cookie nedorazila a
    // atribuce by se nikdy nespojila s dokladem.
    "SameSite=Lax",
  ].join("; ");
}

export function readCheckoutIdFromCookies(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() !== CHECKOUT_COOKIE_NAME) continue;
    const value = part.slice(separator + 1).trim();
    return CHECKOUT_ID_PATTERN.test(value) ? value : null;
  }
  return null;
}

function text(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return cleaned ? cleaned.slice(0, max) : null;
}

function matching(value: unknown, pattern: RegExp, max: number): string | null {
  const candidate = text(value, max);
  return candidate && pattern.test(candidate) ? candidate : null;
}

/**
 * Identifikátor se ukládá celý, nebo vůbec. Na rozdíl od `matching` se
 * nic neuřízne: zkrácené `_fbc` není "skoro správné click ID", je to jiná
 * hodnota, kterou by Meta nespárovala a my bychom ji přitom vedli jako
 * platnou. Delší hodnota, než připouští vzor, proto končí jako null.
 */
function identifier(value: unknown, pattern: RegExp, max: number): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  if (!cleaned || cleaned.length > max) return null;
  return pattern.test(cleaned) ? cleaned : null;
}

/**
 * Tvary cookies Mety.
 *
 * Dokumentace Mety uvádí `fb.<subdomainIndex>.<creationTime>.<randomNumber>`,
 * ale její vlastní Parameter Builder Library (a dnes i samotný pixel)
 * připojuje pátou část: `fb.${subdomain_index}.${creation_time}.${random_number}.${appendix}`.
 * Živá cookie na web.fitbezcasu.cz vypadá 2026-12-04 takto:
 * `fb.1.<13 číslic>.<10 číslic>.<8 písmen>`. Čtyřdílný vzor takovou hodnotu
 * zahodil, takže se do atribuce ukládalo `fbp: null` a Meta přicházela o
 * svůj hlavní párovací parametr. Pátá část je proto volitelná - starší
 * čtyřdílné hodnoty platí dál.
 *
 * `subdomainIndex` není jen 1 nebo 2: dokumentace mapuje `com` na 0,
 * `example.com` na 1 a `www.example.com` na 2, takže se připouští jedna
 * číslice.
 *
 * U `_fbc` je poslední částí samotný `fbclid`, který je dnes dlouhý
 * base64url řetězec; tečku v povolených znacích má proto, aby prošel i
 * s připojeným appendixem.
 */
const FBP_PATTERN = /^fb\.\d\.\d{10,16}\.[0-9A-Za-z_-]{1,48}(?:\.[0-9A-Za-z_-]{1,48})?$/;
const FBP_MAX_LENGTH = 128;
const FBC_PATTERN = /^fb\.\d\.\d{10,16}\.[0-9A-Za-z_.-]{1,400}$/;
const FBC_MAX_LENGTH = 512;

export type StartDependencies = {
  store: Pick<
    PurchaseStore,
    | "createAttribution"
    | "findAttributionByCheckout"
    | "updateAttributionIdentifiers"
    | "claimOrderUuid"
    | "countRecentEvents"
    | "logDelivery"
  >;
  /** Jen pro test; v produkci se bere skutečná hlavička. */
  now?: () => Date;
};

/**
 * Čerstvě založený proces z pohledu `storeOrderUuid`: ještě nemá doklad
 * ani UUID, takže se o zápisu rozhoduje jen podle obsahu zprávy.
 */
const EMPTY_ORDER_STATE = { document_id: null, simpleshop_order_uuid: null };

/** Tvar UUID objednávky, jak ho posílá SimpleShop. Celé, nebo vůbec. */
const ORDER_UUID_PATTERN = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

/**
 * Strop na nárokování objednávky. Prohlížeč to posílá jednou za
 * objednávku; víc pokusů znamená, že je někdo zkouší vyrábět.
 */
const MAX_ORDER_UUID_ATTEMPTS = 5;
const ORDER_UUID_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Uloží k nákupnímu procesu UUID objednávky, kterou kupující právě
 * vytvořila.
 *
 * PROČ TO TU JE
 * -------------
 * Je to jediný okamžik, kdy prohlížeč ví, která objednávka vznikla, a
 * zároveň poslední, kdy je ještě na našem webu. Do teď tahle informace
 * žila jen v `sessionStorage` a server se ji dozvěděl, teprve když se
 * kupující vrátila na děkovací stránku. Když se nevrátila, konverze se
 * neodeslala - a přesně to se stalo třem objednávkám ze 4. až 6. 12. 2026.
 * Uložená na serveru přežije i zavřený prohlížeč.
 *
 * CO SE HLÍDÁ
 * -----------
 * - Tvar UUID. Celé, nebo vůbec.
 * - Částka a měna musí sedět na pravidlo produktu; zpráva o cizí
 *   objednávce se zahodí.
 * - Zapisuje se jen k procesu, který už existuje a ještě nemá doklad.
 * - **Nikdy se nepřepisuje.** První uložené UUID platí; podmínka je ve
 *   filtru dotazu, takže o ní rozhoduje databáze, ne pořadí requestů.
 * - Jedno UUID smí patřit jen jednomu procesu - hlídá unikátní index,
 *   druhý zájemce dostane `conflict`.
 * - Strop na počet pokusů, aby se UUID nedala zkoušet.
 *
 * SOUHLAS SE TÍM NEOBCHÁZÍ. UUID objednávky není identifikátor kupující:
 * je to číslo její objednávky ve SimpleShopu, stejné pro všechny, kdo ho
 * vidí, a ukládá se - stejně jako doteď z návratové stránky - bez ohledu
 * na souhlas. O tom, jestli se konverze odešle do GA4 nebo Mety, pořád
 * rozhoduje výhradně souhlas zaznamenaný v tomhle procesu.
 */
async function storeOrderUuid(
  checkoutId: string,
  existing: AttributionRow,
  raw: unknown,
  rule: ProductRule,
  dependencies: StartDependencies,
  now: Date,
): Promise<void> {
  if (raw === null || raw === undefined) return;

  // Do logu jde otisk, ne cookie.
  const correlationId = digest(checkoutId);
  const log = async (outcome: string) => {
    try {
      await dependencies.store.logDelivery({
        event: "order_uuid",
        document_id: null,
        outcome,
        detail: null,
        correlation_id: correlationId,
        query_digest: null,
      });
    } catch {
      /* diagnostika nerozhoduje o odpovědi */
    }
  };

  if (typeof raw !== "object") return log("bad_shape");

  const order = raw as Record<string, unknown>;
  const uuid = identifier(order.uuid, ORDER_UUID_PATTERN, 36)?.toLowerCase() ?? null;
  if (!uuid) return log("bad_uuid");

  const currency = matching(order.currency, /^[A-Za-z]{3}$/, 3)?.toUpperCase() ?? null;
  const value = typeof order.value === "number" && Number.isFinite(order.value) ? order.value : null;
  if (currency !== rule.expectedCurrency || value === null || Math.abs(value - rule.expectedValue) > VALUE_TOLERANCE) {
    return log("order_mismatch");
  }

  if (existing.document_id !== null) return log("already_linked");
  if (existing.simpleshop_order_uuid !== null) {
    return log(existing.simpleshop_order_uuid.toLowerCase() === uuid ? "already_stored" : "kept_first");
  }

  const attempts = await dependencies.store.countRecentEvents(
    "order_uuid",
    correlationId,
    new Date(now.getTime() - ORDER_UUID_WINDOW_MS),
  );
  if (attempts >= MAX_ORDER_UUID_ATTEMPTS) return log("too_many_attempts");

  return log(await dependencies.store.claimOrderUuid(checkoutId, uuid, value, currency));
}

/**
 * Co se smí dopsat do už založeného procesu.
 *
 * Pravidlo je jednoduché: **doplnit chybějící, nikdy nepřepsat platné**.
 * Prohlížeč posílá snímek cookies opakovaně, protože GA4 a pixel je
 * zakládají až po souhlasu; každý další snímek tedy může přinést něco
 * navíc, ale nesmí odnést to, co už víme. Kdyby se cookie mezitím
 * nepřečetla (jiný tab, chvilkové selhání), přišel by `null` - a ten by
 * nám vymazal jedinou platnou hodnotu, kterou máme.
 *
 * Jediná výjimka je ODVOLANÝ SOUHLAS. Když kupující marketing odvolá, musí
 * `fbp`, `fbc`, IP i user agent zmizet, i když tam platné jsou: souhlas je
 * silnější než úplnost dat. Totéž pro analytiku a identifikátory GA4.
 */
function identifierPatch(
  existing: AttributionRow,
  candidate: {
    ga_client_id: string | null;
    ga_session_id: string | null;
    fbp: string | null;
    fbc: string | null;
  },
  consent: { analytics: boolean; marketing: boolean },
  context: {
    utm: Record<string, unknown>;
    referrer: string | null;
    landingPath: string | null;
    userAgent: string | null;
    ip: string | null;
    now: Date;
  },
): Partial<AttributionRow> {
  const patch: Partial<AttributionRow> = {};

  /** Doplní jen do prázdného místa. */
  const fill = <K extends keyof AttributionRow>(key: K, next: AttributionRow[K] | null) => {
    if (next === null || next === undefined) return;
    if (existing[key] !== null && existing[key] !== undefined) return;
    patch[key] = next as AttributionRow[K];
  };

  /** Vymaže, co už nemá souhlas. */
  const clear = <K extends keyof AttributionRow>(key: K) => {
    if (existing[key] === null || existing[key] === undefined) return;
    patch[key] = null as AttributionRow[K];
  };

  if (consent.analytics) {
    fill("ga_client_id", candidate.ga_client_id);
    fill("ga_session_id", candidate.ga_session_id);
  } else {
    clear("ga_client_id");
    clear("ga_session_id");
  }

  if (consent.marketing) {
    fill("fbp", candidate.fbp);
    fill("fbc", candidate.fbc);
    fill("client_user_agent", context.userAgent);
    fill("client_ip", context.ip);
  } else {
    clear("fbp");
    clear("fbc");
    clear("client_user_agent");
    clear("client_ip");
  }

  // UTM a referrer nejsou osobní údaje a souhlasem se neřídí ani při
  // založení. Doplňují se, protože je prohlížeč umí dodat až z uložené
  // vstupní stránky - na adrese objednávky už žádné nejsou.
  fill("utm_source", text(context.utm.source, 200));
  fill("utm_medium", text(context.utm.medium, 200));
  fill("utm_campaign", text(context.utm.campaign, 200));
  fill("utm_content", text(context.utm.content, 200));
  fill("utm_term", text(context.utm.term, 200));
  fill("referrer", context.referrer);
  fill("landing_path", context.landingPath);

  if (
    existing.consent_analytics !== consent.analytics ||
    existing.consent_marketing !== consent.marketing
  ) {
    patch.consent_analytics = consent.analytics;
    patch.consent_marketing = consent.marketing;
    patch.consent_recorded_at = context.now.toISOString();
  }

  return patch;
}

export async function handleCheckoutAttributionStart(
  request: Request,
  dependencies: StartDependencies,
): Promise<Response> {
  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;

  const body = parsed.value as Record<string, unknown> | null;
  if (!body || typeof body !== "object") {
    return jsonResponse({ ok: false, error: "invalid_body" }, 400);
  }

  const productKey = text(body.product_key, 64);
  const rule = productKey ? findProductRuleByKey(productKey) : null;
  if (!productKey || !rule) {
    return jsonResponse({ ok: false, error: "unknown_product" }, 400);
  }

  const consent = (body.consent ?? {}) as Record<string, unknown>;
  const analytics = consent.analytics === true;
  const marketing = consent.marketing === true;

  const utm = (body.utm ?? {}) as Record<string, unknown>;
  const now = (dependencies.now ?? (() => new Date()))();

  const candidate = {
    // Bez analytického souhlasu GA4 cookie vůbec nezakládá, takže tu
    // většinou nic nebude; kdyby přece, neukládá se to.
    ga_client_id: analytics ? identifier(body.ga_client_id, /^\d{1,20}\.\d{1,20}$/, 48) : null,
    ga_session_id: analytics ? identifier(body.ga_session_id, /^\d{1,20}$/, 24) : null,
    fbp: marketing ? identifier(body.fbp, FBP_PATTERN, FBP_MAX_LENGTH) : null,
    fbc: marketing ? identifier(body.fbc, FBC_PATTERN, FBC_MAX_LENGTH) : null,
  };

  // Meta páruje konverzi i podle IP a user agentu. Obojí je osobní údaj,
  // takže se ukládá jen s marketingovým souhlasem a jen proto, aby se dal
  // poslat do CAPI; po 30 dnech se maže (viz supabase/
  // purchase_measurement.sql).
  const userAgent = text(request.headers.get("user-agent"), 400);
  const ip = text(request.headers.get("x-forwarded-for")?.split(",")[0], 60);

  /**
   * Druhý a další snímek téhož nákupního procesu.
   *
   * Prohlížeč posílá cookies opakovaně, dokud se neobjeví - a naposledy
   * ještě ve chvíli objednání, těsně před odchodem na platební bránu. Nový
   * proces se přitom zakládat nesmí: cookie by přepsala tu stávající a
   * doklad by se pak spojil s prázdným procesem.
   */
  const existingCheckoutId = readCheckoutIdFromCookies(request.headers.get("cookie"));
  if (existingCheckoutId) {
    const existing = await dependencies.store.findAttributionByCheckout(existingCheckoutId);
    // Jiný produkt nebo už přihlášený doklad znamená, že tohle je nový
    // nákup: ten si zaslouží vlastní proces.
    if (existing && existing.product_key === productKey && existing.document_id === null) {
      const patch = identifierPatch(
        existing,
        candidate,
        { analytics, marketing },
        {
          utm,
          referrer: text(body.referrer, 300),
          landingPath: text(body.landing_path, 300),
          userAgent,
          ip,
          now,
        },
      );

      if (Object.keys(patch).length > 0) {
        await dependencies.store.updateAttributionIdentifiers(existingCheckoutId, patch);
      }

      // Teprve teď, s čerstvě doplněnými identifikátory: poslední snímek
      // chodí ve chvíli objednání a nese UUID právě vzniklé objednávky.
      await storeOrderUuid(existingCheckoutId, existing, body.order, rule, dependencies, now);

      // Cookie se nemění: je to pořád tentýž proces.
      return jsonResponse({ ok: true, outcome: "updated" }, 200);
    }
  }

  const checkoutId = newCheckoutId();

  await dependencies.store.createAttribution({
    checkout_id: checkoutId,
    product_key: productKey,
    ...candidate,
    utm_source: text(utm.source, 200),
    utm_medium: text(utm.medium, 200),
    utm_campaign: text(utm.campaign, 200),
    utm_content: text(utm.content, 200),
    utm_term: text(utm.term, 200),
    referrer: text(body.referrer, 300),
    landing_path: text(body.landing_path, 300),
    consent_analytics: analytics,
    consent_marketing: marketing,
    consent_recorded_at: now.toISOString(),
    client_user_agent: marketing ? userAgent : null,
    client_ip: marketing ? ip : null,
    simpleshop_order_uuid: null,
    reported_value: null,
    reported_currency: null,
    document_id: null,
    document_linked_at: null,
  });

  // I čerstvě založený proces může rovnou nést objednávku: cookie se
  // mohla cestou ztratit, nebo kupující kupuje podruhé a ta předchozí už
  // svůj doklad má. Zapisuje se stejnou cestou jako jinde, takže platí
  // tytéž kontroly i konflikty.
  await storeOrderUuid(
    checkoutId,
    { ...EMPTY_ORDER_STATE, checkout_id: checkoutId } as AttributionRow,
    body.order,
    rule,
    dependencies,
    now,
  );

  return jsonResponse({ ok: true, outcome: "created" }, 200, {
    "set-cookie": cookieHeaderValue(checkoutId),
  });
}

/**
 * Jak staré smí být objednání, aby se k dokladu ještě dala přihlásit
 * atribuce. Skutečná kupující se vrací v řádu sekund; tohle je tu kvůli
 * tomu, aby se cizí prohlížeč nemohl přihlásit ke starým dokladům jejich
 * postupným zkoušením.
 */
const DOCUMENT_LINK_MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;

/**
 * Kolik pokusů o přihlášení dokladu smí jeden nákupní proces udělat.
 *
 * Skutečná kupující má právě jeden: v adrese má své číslo dokladu a to
 * sedí napoprvé. Tři jsou tu jako rezerva na to, že se API SimpleShopu
 * zrovna nedovoláme. Kdo chce najít cizí doklad zkoušením čísel, musí si
 * na každé tři zkusmá čísla vyrobit nový nákupní proces - a ten smí
 * přihlásit jen doklad, který vznikl až po něm.
 */
const MAX_LINK_ATTEMPTS = 3;
const LINK_ATTEMPT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/** O kolik smí být doklad starší než nákupní proces (rozjeté hodiny). */
const CLOCK_SKEW_TOLERANCE_MS = 10 * 60 * 1000;

const FLAG_PAID = 2;
const FLAG_STORNO = 8;
/** Opravný doklad a opravný daňový doklad: nikdy to není objednávka kupující. */
const CORRECTIVE_DOCUMENT_TYPES = new Set([32, 128]);
const VALUE_TOLERANCE = 0.01;

/** Kanál v tomhle stavu se ještě dá zabrat, takže má smysl zkusit doslat. */
const CLAIMABLE_CHANNEL_STATUSES = new Set<ChannelStatus>(["pending", "sending", "deferred", "failed"]);

/** Co se o platbě smí říct prohlížeči, který doklad prokazatelně vlastní. */
export type OrderPaymentState = "paid" | "awaiting_payment";

export type OrderDependencies = {
  store: PurchaseStore;
  config: PurchaseConfig;
  fetchDocument?: typeof fetchSimpleShopDocument;
  verify?: typeof verifyPaidDocument;
  dispatch?: typeof dispatchConversion;
  dispatchDependencies?: Partial<DispatchDependencies>;
  env?: NodeJS.ProcessEnv;
  now?: () => Date;
};

/** API dává čas buď jako "YYYY-MM-DD", nebo jako "YYYY-MM-DD HH:MM:SS". */
function parseApiTimestamp(value: string | null): number | null {
  if (!value) return null;
  const trimmed = value.trim();
  const iso = trimmed.length <= 10 ? `${trimmed}T00:00:00Z` : trimmed.replace(" ", "T");
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? null : parsed;
}

/** Co se o platbě smí říct prohlížeči, který doklad vlastní. */
function paymentState(document: SimpleShopDocument): OrderPaymentState {
  return (document.flags & FLAG_PAID) === FLAG_PAID && document.datePaid !== null
    ? "paid"
    : "awaiting_payment";
}

/**
 * Vznikl doklad dřív, než se kupující na formulář vůbec podívala?
 *
 * API SimpleShopu posílá `date_created` buď s časem, nebo jen jako datum.
 * S časem se porovnává přesně (s rezervou na rozjeté hodiny), bez času jen
 * den - jinak by každá dopolední objednávka vypadala starší než nákupní
 * proces založený odpoledne. Chybějící datum je "ano, vznikl dřív":
 * neznámý původ dokladu není důvod ho přihlásit.
 */
function documentPredatesCheckout(dateCreated: string | null, checkoutCreatedAt: string): boolean {
  const created = parseApiTimestamp(dateCreated);
  const started = Date.parse(checkoutCreatedAt);
  if (created === null || !Number.isFinite(started)) return true;

  const dateOnly = (dateCreated ?? "").trim().length <= 10;
  if (dateOnly) {
    const checkoutDay = Date.parse(`${checkoutCreatedAt.slice(0, 10)}T00:00:00Z`);
    return Number.isFinite(checkoutDay) ? created < checkoutDay : true;
  }

  return created < started - CLOCK_SKEW_TOLERANCE_MS;
}

/**
 * Spojí nákupní proces s dokladem - a rovnou doručí konverzi, kterou
 * webhook musel odložit.
 *
 * `document_id` přichází z adresy návratové stránky, kam ho dosazuje
 * SimpleShop. Když tam dosazení neproběhne, dorazí doslovně `{id}` - a to
 * tahle funkce odmítne, protože se z toho nedá udělat spoj. Nic se
 * nedohaduje podle času ani podle částky: špatně přiřazená atribuce je
 * horší než žádná.
 *
 * PROČ SAMOTNÁ COOKIE NESTAČÍ
 * ---------------------------
 * Cookie dokazuje, že tenhle prohlížeč má vlastní nákupní proces. To ale
 * není totéž co vlastnictví konkrétního dokladu: ID dokladu je v adrese a
 * kdokoli si ho může změnit na cizí. Proto musí sedět čtyři věci najednou
 * a každá odpadá jinou cestu:
 *
 *   1. PROHLÍŽEČ MUSÍ MÍT DŮKAZ O OBJEDNÁNÍ. SimpleShop při vytvoření
 *      objednávky pošle do stránky zprávu se svým UUID, částkou a měnou a
 *      naše pojistka ji uloží do sessionStorage. Kdo objednávku
 *      nevytvořil, tu zprávu nikdy neviděl. (Spárovat UUID s dokladem na
 *      serveru nejde - SimpleShop ho v API nevydává. Je to důkaz o
 *      objednání v tomhle procesu, ne o konkrétním dokladu; proto ty další
 *      tři podmínky.)
 *   2. DOKLAD MUSÍ VZNIKNOUT AŽ PO ZALOŽENÍ PROCESU. Objednávka, která
 *      existovala dřív, než se kupující na formulář podívala, nemůže být
 *      její.
 *   3. DOKLAD MUSÍ BÝT TOHO PRODUKTU, ČERSTVÝ, NESTORNOVANÝ A DOSUD
 *      NEPŘIHLÁŠENÝ. Ověřuje se v API SimpleShopu, ne z adresy.
 *   4. POKUSŮ JE NEJVÝŠ MAX_LINK_ATTEMPTS. Bez toho by se dala čísla
 *      dokladů zkoušet jedno po druhém; s ním si útočník na každé tři
 *      zkusmá čísla musí vyrobit nový proces, a ten zase nedosáhne na nic
 *      staršího, než je sám.
 *
 * Co to NEzaručuje: kdo vytvoří vlastní objednávku ve stejné minutě jako
 * kupující a uhodne napoprvé její číslo dokladu, spoj získá. Zůstává mu
 * ale jen cizí atribuce jedné konverze - žádná data o objednávce, žádné
 * PDF a žádný přístup k účtu.
 *
 * CO SE VRACÍ PROHLÍŽEČI
 * ----------------------
 * `state` jen tomu, kdo doklad skutečně vlastní (má cookie procesu, ke
 * kterému doklad patří). Bez toho by se stav platby cizích objednávek dal
 * zjistit zkoušením čísel v adrese. Kdo doklad nevlastní, dostane
 * `state: null` a návratová stránka mu o platbě neřekne nic - ani že
 * proběhla, ani že ne.
 */
export async function handleCheckoutAttributionOrder(
  request: Request,
  dependencies: OrderDependencies,
): Promise<Response> {
  const env = dependencies.env ?? process.env;
  const now = (dependencies.now ?? (() => new Date()))();

  const checkoutId = readCheckoutIdFromCookies(request.headers.get("cookie"));

  /**
   * Odmítnutý pokus o spojení dokladu s nákupním procesem.
   *
   * Do nedávna se zapisoval až ten pokus, který prošel všemi vstupními
   * kontrolami. Objednávka, u které spoj selhal dřív - chyběla cookie,
   * chyběl důkaz o objednání - tak v logu nenechala vůbec nic a nedalo se
   * poznat, jestli se kupující nevrátila, nebo vrátila a něco jí cestou
   * vypadlo. Právě tohle nás stálo tři objednávky ze 4. až 6. 12. 2026:
   * procesy existovaly, doklady existovaly, a proč se nepotkaly, nebylo z
   * čeho zjistit. Teď má každé odmítnutí svůj řádek.
   *
   * VLASTNÍ `event`, NE `link`
   * --------------------------
   * Strop na zkoušení čísel dokladů počítá řádky s `event = link`
   * (countRecentLinkAttempts). Kdyby se do nich připočítala i odmítnutí,
   * vyčerpala by si kupující pokusy dřív, než vůbec nějaký udělá -
   * diagnostika by začala rozhodovat o tom, kdo se smí přihlásit. Proto
   * `link_rejected`.
   *
   * CO SE ZAPISUJE
   * --------------
   * Důvod, číslo dokladu (když nějaké přišlo) a otisk ID nákupního
   * procesu. Nikdy samotná cookie, nikdy e-mail, nikdy adresa požadavku.
   * Řádek se dá s procesem spárovat přes tentýž otisk:
   * `encode(sha256(checkout_id::bytea), 'hex')`.
   */
  const logRejection = async (reason: string, documentId: number | null = null): Promise<void> => {
    try {
      await dependencies.store.logDelivery({
        event: "link_rejected",
        document_id: documentId,
        outcome: "rejected",
        detail: reason,
        // Bez cookie není co otisknout; náhodné ID aspoň drží řádek
        // oddělený od ostatních.
        correlation_id: checkoutId ? digest(checkoutId) : randomUUID(),
        query_digest: null,
      });
    } catch {
      // Diagnostika nesmí rozhodovat o odpovědi. Když se zapsat nepodaří,
      // odpověď je pořád tatáž - jen o ní nebudeme vědět.
    }
  };

  const rejectLink = async (reason: string, documentId: number | null = null): Promise<Response> => {
    await logRejection(reason, documentId);
    return jsonResponse({ ok: false, error: reason, state: null }, 200);
  };

  if (!checkoutId) {
    return rejectLink("no_checkout");
  }

  const parsed = await readJsonBody(request);
  if (!parsed.ok) {
    await logRejection("bad_body");
    return parsed.response;
  }

  const body = (parsed.value ?? {}) as Record<string, unknown>;
  const rawDocumentId = typeof body.document_id === "number" ? String(body.document_id) : text(body.document_id, 32);

  if (!rawDocumentId || !DOCUMENT_ID_PATTERN.test(rawDocumentId)) {
    return rejectLink("no_document_id");
  }

  const documentId = Number(rawDocumentId);

  // Který produkt se objednával, říká uložený nákupní proces - ne tělo
  // požadavku. Prohlížeč o tom nerozhoduje.
  const checkout = await dependencies.store.findAttributionByCheckout(checkoutId);
  if (!checkout) {
    return rejectLink("unknown_checkout", documentId);
  }

  const rule = findProductRuleByKey(checkout.product_key);
  if (!rule) {
    return rejectLink("unknown_product", documentId);
  }

  const fetchDocument = dependencies.fetchDocument ?? fetchSimpleShopDocument;

  // Znovunačtená děkovací stránka. Je to běžné (F5, tlačítko zpět, odkaz z
  // e-mailu) a není na tom nic podezřelého: proces už svůj doklad má, tak
  // se jen znovu odpoví stav platby. Nepočítá se to jako pokus.
  if (checkout.document_id !== null) {
    if (checkout.document_id !== documentId) {
      return rejectLink("checkout_already_linked", documentId);
    }
    const linked = await fetchDocument(rawDocumentId, dependencies.config.simpleShop);
    return jsonResponse(
      { ok: true, outcome: "already_linked", state: linked ? paymentState(linked) : null },
      200,
    );
  }

  // Důkaz, že tenhle prohlížeč objednávku opravdu vytvořil: zpráva, kterou
  // SimpleShop posílá do stránky při vytvoření objednávky. Musí dorazit
  // celá a sedět na produkt - jinak se nespojuje nic a o platbě se neřekne
  // nic.
  const reportedUuid = matching(body.order_uuid, /^[0-9A-Za-z-]{8,64}$/, 64);
  const reportedCurrencyRaw = matching(body.currency, /^[A-Za-z]{3}$/, 3);
  const reportedCurrency = reportedCurrencyRaw ? reportedCurrencyRaw.toUpperCase() : null;
  const reportedValue = typeof body.value === "number" && Number.isFinite(body.value) ? body.value : null;

  if (
    !reportedUuid ||
    reportedCurrency !== rule.expectedCurrency ||
    reportedValue === null ||
    Math.abs(reportedValue - rule.expectedValue) > VALUE_TOLERANCE
  ) {
    return rejectLink("no_order_proof", documentId);
  }

  // Strop na zkoušení. Počítá se i zapisuje dřív, než se sáhne na API
  // SimpleShopu - ať se cizím zkoušením nedá ani vytěžovat jejich API.
  // Když se počítadlo nepodaří přečíst nebo zapsat, požadavek skončí
  // chybou a nespojí se nic: nevymahatelný strop je horší než žádný spoj.
  const attempts = await dependencies.store.countRecentLinkAttempts(
    checkoutId,
    new Date(now.getTime() - LINK_ATTEMPT_WINDOW_MS),
  );
  if (attempts >= MAX_LINK_ATTEMPTS) {
    return rejectLink("too_many_attempts", documentId);
  }

  await dependencies.store.logDelivery({
    event: "link",
    document_id: documentId,
    outcome: "attempt",
    detail: null,
    correlation_id: checkoutId,
    query_digest: null,
  });

  const document = await fetchDocument(rawDocumentId, dependencies.config.simpleShop);

  if (!document) {
    return rejectLink("unknown_document", documentId);
  }

  if (document.storno || (document.flags & FLAG_STORNO) === FLAG_STORNO || CORRECTIVE_DOCUMENT_TYPES.has(document.type)) {
    return rejectLink("document_not_an_order", documentId);
  }

  if (
    document.currency !== rule.expectedCurrency ||
    Math.abs(document.total - rule.expectedValue) > VALUE_TOLERANCE
  ) {
    return rejectLink("document_mismatch", documentId);
  }

  const createdAtMs = parseApiTimestamp(document.dateCreated);
  if (createdAtMs !== null && now.getTime() - createdAtMs > DOCUMENT_LINK_MAX_AGE_MS) {
    return rejectLink("document_too_old", documentId);
  }

  if (documentPredatesCheckout(document.dateCreated, checkout.created_at)) {
    return rejectLink("document_predates_checkout", documentId);
  }

  const outcome = await dependencies.store.linkDocument(checkoutId, documentId, {
    orderUuid: reportedUuid,
    value: reportedValue,
    currency: reportedCurrency,
  });

  if (outcome === "conflict") {
    await logRejection("link_conflict", documentId);
    return jsonResponse({ ok: false, outcome, state: null }, 200);
  }

  const state = paymentState(document);

  await resolveDeferredConversion(documentId, checkout, dependencies, env, now);

  return jsonResponse({ ok: true, outcome, state }, 200);
}

/**
 * Doručení konverze, kterou webhook zastihl bez atribuce.
 *
 * Běží až po uloženém spoji, takže i když tohle celé selže, atribuce v
 * databázi zůstane a doslat se dá při dalším doručení webhooku. Nic tu
 * nerozhoduje o tom, JESTLI se smí odeslat - to řeší dispatch podle
 * uloženého souhlasu - a odeslat právě jednou hlídá podmíněné zabrání
 * kanálu, takže je bezpečné, že na tutéž konverzi může sáhnout tahle cesta
 * i webhook zároveň.
 */
async function resolveDeferredConversion(
  documentId: number,
  checkout: AttributionRow,
  dependencies: OrderDependencies,
  env: NodeJS.ProcessEnv,
  now: Date,
): Promise<void> {
  try {
    const conversion = await dependencies.store.findConversionEvent(documentId);

    // Webhook ještě nepřišel. Až přijde, atribuci si najde sám - tady není
    // co doslat a platba ještě není ověřená.
    if (!conversion) return;

    await dependencies.store.completeAttributionLink(documentId, checkout.checkout_id);

    if (
      !CLAIMABLE_CHANNEL_STATUSES.has(conversion.ga4_status) &&
      !CLAIMABLE_CHANNEL_STATUSES.has(conversion.meta_status)
    ) {
      return;
    }

    // Platba se ověřuje znovu a u zdroje. Existence řádky v našem outboxu
    // je důkaz o předchozím ověření, ne o aktuálním stavu dokladu.
    const verify = dependencies.verify ?? verifyPaidDocument;
    const verification = await verify(
      {
        productKey: checkout.product_key,
        documentId: String(documentId),
        externalProductId: null,
        receivedAt: now,
      },
      dependencies.config,
      env,
    );

    if (!verification.ok) return;

    const dispatch = dependencies.dispatch ?? dispatchConversion;
    await dispatch(
      verification.payment,
      dependencies.config,
      { store: dependencies.store, ...dependencies.dispatchDependencies, now: dependencies.now },
      env,
    );
  } catch {
    /* spoj je uložený; konverzi doručí další doručení webhooku */
  }
}
