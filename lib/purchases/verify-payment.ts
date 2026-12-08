import { timingSafeEqual } from "node:crypto";
import type { PurchaseConfig } from "@/lib/purchases/config";
import {
  fetchSimpleShopDocument,
  fetchSimpleShopWhoBoughtCsv,
  parseWhoBoughtCsv,
  type SimpleShopDocument,
} from "@/lib/purchases/simpleshop-client";
import { findProductRuleByKey, type ProductRule } from "@/lib/purchases/products";

/**
 * "Opravdu se to zaplatilo?" - celý řetězec kontrol mezi příchodem webhooku
 * a jedinou konverzí, kterou si dovolíme vykázat.
 *
 * CO SIMPLESHOP O AUTENTICITĚ UMÍ (A CO NE)
 * -----------------------------------------
 * Webhook SimpleShopu je obyčejný GET na URL, kterou si sami nastavíme;
 * proměnné se dosazují do query stringu. Žádný podpis, žádná HMAC, žádná
 * vlastní hlavička - ověřeno v jejich dokumentaci
 * (https://podpora.redbit.cz/navod/webhooky/) i v tom, jak to má řešené
 * aplikace Fit talíř. Autenticitu proto stojí na dvou věcech, které
 * SimpleShop skutečně podporuje:
 *
 *   1. SDÍLENÝ TAJNÝ TOKEN v URL, kterou zná jen SimpleShop a my.
 *      Porovnává se v konstantním čase.
 *   2. SERVEROVÉ DOTÁŽENÍ DOKLADU V API SimpleShopu. Tohle je ta skutečná
 *      záruka: i kdyby někdo token získal a poslal si vlastní požadavek,
 *      stav platby si bereme z API, ne z URL. Cizí požadavek tak může
 *      nejvýš způsobit, že znovu ověříme doklad, který je opravdu
 *      zaplacený - a ten je idempotentně vykázaný jen jednou.
 *
 * NIC Z QUERY STRINGU NENÍ DŮKAZ
 * ------------------------------
 * Částka, měna, stav ani datum úhrady se z webhooku NEBEROU. Použijí se
 * výhradně hodnoty z dokladu v API. Query string slouží jen k tomu, abychom
 * věděli, na který doklad se zeptat.
 */

/** Příznaky dokladu (bitové pole `flags` v API SimpleShopu). */
const FLAG_PAID = 2;
const FLAG_STORNO = 8;

/** Opravný daňový doklad a opravný doklad - vratky, nikdy ne nákup. */
const CORRECTIVE_DOCUMENT_TYPES = new Set([32, 128]);

const DOCUMENT_ID_PATTERN = /^[0-9]{1,18}$/;

/** Dvě ceny se smí lišit nejvýš o haléř kvůli zaokrouhlení. */
const VALUE_TOLERANCE = 0.01;

export type VerifiedPayment = {
  documentId: number;
  documentNumber: string;
  orderNumber: string | null;
  productKey: string;
  externalProductId: string;
  value: number;
  currency: string;
  /** ISO čas platby tak, jak ho zná SimpleShop (datum, ne čas). */
  paidAt: string;
  /** Okamžik, který se posílá jako event_time / timestamp_micros. */
  eventTime: Date;
  isTest: boolean;
  /** E-mail kupující. Jen pro hashované párování v Meta CAPI; nikdy se neukládá. */
  email: string | null;
  /**
   * UUID objednávky ve SimpleShopu, pokud ho doklad prozradí. Podle něj se
   * doklad spojí s nákupním procesem i bez návratové stránky - viz
   * lib/purchases/order-link.ts.
   */
  orderUuid: string | null;
  item: ProductRule["item"];
};

export type VerificationFailureReason =
  | "invalid_token"
  | "invalid_document_id"
  | "unknown_product"
  | "product_not_configured"
  | "product_mismatch"
  | "document_not_found"
  | "document_cancelled"
  | "document_corrective"
  | "not_paid"
  | "value_mismatch"
  | "currency_mismatch"
  | "not_in_product_export"
  | "export_says_unpaid";

export type VerificationResult =
  | { ok: true; payment: VerifiedPayment }
  | { ok: false; reason: VerificationFailureReason; detail?: string };

/** Konstantní čas i při různé délce vstupu. */
export function isValidWebhookToken(provided: string | null, expected: string): boolean {
  if (!provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Kdy se platba stala. API dává jen datum úhrady, ne čas.
 *
 * Když webhook dorazí tentýž den (což je běžný případ - SimpleShop volá
 * webhook v okamžiku úhrady), je nejpřesnějším dostupným časem platby čas
 * doručení webhooku a použije se ten. U staršího data (dodatečné ruční
 * uhrazení, opakované doručení o dny později) se použije poledne UTC toho
 * dne, aby posun časové zóny nepřehodil událost na jiný den.
 */
export function resolveEventTime(datePaid: string, receivedAt: Date): Date {
  const pragueDateOfReceipt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Prague",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(receivedAt);

  const paidDate = datePaid.slice(0, 10);
  if (paidDate === pragueDateOfReceipt) return receivedAt;

  const noon = new Date(`${paidDate}T12:00:00.000Z`);
  return Number.isNaN(noon.getTime()) ? receivedAt : noon;
}

function documentIsPaid(document: SimpleShopDocument): boolean {
  return (document.flags & FLAG_PAID) === FLAG_PAID && document.datePaid !== null;
}

export type VerifyDependencies = {
  fetchDocument: typeof fetchSimpleShopDocument;
  fetchWhoBoughtCsv: typeof fetchSimpleShopWhoBoughtCsv;
};

const defaultDependencies: VerifyDependencies = {
  fetchDocument: fetchSimpleShopDocument,
  fetchWhoBoughtCsv: fetchSimpleShopWhoBoughtCsv,
};

export type VerifyDocumentInput = {
  /** Z cesty routy, ne z query stringu: který produkt se ověřuje. */
  productKey: string;
  /** `{id}` z query stringu, nebo ID dokladu z návratové stránky. */
  documentId: string | null;
  /** `{id_product}` z query stringu, pokud dorazilo. */
  externalProductId: string | null;
  receivedAt: Date;
};

export type VerifyInput = VerifyDocumentInput & {
  /** `token` z query stringu. */
  token: string | null;
};

/**
 * Kontroly jdou v tomhle pořadí schválně: nejdřív to, co nic nestojí
 * (token, tvar ID, konfigurace produktu), a teprve pak dotazy do API. Cizí
 * požadavek se tak zastaví dřív, než způsobí jediné volání SimpleShopu.
 */
export async function verifySimpleShopPaidEvent(
  input: VerifyInput,
  config: PurchaseConfig,
  env: NodeJS.ProcessEnv = process.env,
  dependencies: VerifyDependencies = defaultDependencies,
): Promise<VerificationResult> {
  if (!isValidWebhookToken(input.token, config.simpleShop.webhookToken)) {
    return { ok: false, reason: "invalid_token" };
  }

  return verifyPaidDocument(input, config, env, dependencies);
}

/**
 * Totéž bez tokenu - pro cestu, která se neověřuje query stringem, ale
 * tím, že ji vyvolala naše vlastní návratová stránka s platnou cookie
 * nákupního procesu. Důkaz o platbě je v obou případech jeden a tentýž:
 * stav dokladu v API SimpleShopu.
 */
export async function verifyPaidDocument(
  input: VerifyDocumentInput,
  config: PurchaseConfig,
  env: NodeJS.ProcessEnv = process.env,
  dependencies: VerifyDependencies = defaultDependencies,
): Promise<VerificationResult> {
  const documentId = input.documentId?.trim() ?? "";
  if (!DOCUMENT_ID_PATTERN.test(documentId)) {
    return { ok: false, reason: "invalid_document_id" };
  }

  const rule = findProductRuleByKey(input.productKey);
  if (!rule) {
    return { ok: false, reason: "unknown_product" };
  }

  const configuredProductId = env[rule.externalProductIdEnvVar]?.trim();
  if (!configuredProductId) {
    return { ok: false, reason: "product_not_configured", detail: rule.externalProductIdEnvVar };
  }

  // {id_product} posílá jen webhook nastavený u produktu. Když dorazí a
  // nesouhlasí, je to webhook jiného produktu a nesmí vykázat tuhle
  // konverzi. Když nedorazí vůbec, rozhodne o příslušnosti export "Kdo
  // koupil" níž - ten je autoritativní, protože ho vrací SimpleShop.
  const reportedProductId = input.externalProductId?.trim();
  if (reportedProductId && reportedProductId !== configuredProductId) {
    return { ok: false, reason: "product_mismatch" };
  }

  const document = await dependencies.fetchDocument(documentId, config.simpleShop);
  if (!document) {
    return { ok: false, reason: "document_not_found" };
  }

  if (document.storno || (document.flags & FLAG_STORNO) === FLAG_STORNO) {
    return { ok: false, reason: "document_cancelled" };
  }

  if (CORRECTIVE_DOCUMENT_TYPES.has(document.type)) {
    return { ok: false, reason: "document_corrective" };
  }

  if (!documentIsPaid(document)) {
    return { ok: false, reason: "not_paid" };
  }

  if (document.currency !== rule.expectedCurrency) {
    return { ok: false, reason: "currency_mismatch", detail: document.currency };
  }

  if (Math.abs(document.total - rule.expectedValue) > VALUE_TOLERANCE) {
    return { ok: false, reason: "value_mismatch", detail: String(document.total) };
  }

  // Druhý, nezávislý zdroj: export "Kdo koupil" u tohoto produktu. Doklad,
  // který v něm není, k produktu nepatří - ať už query string tvrdil
  // cokoli.
  const csv = await dependencies.fetchWhoBoughtCsv(configuredProductId, config.simpleShop);
  const rows = csv ? parseWhoBoughtCsv(csv) : [];
  const exportRow = rows.find(
    (row) => row.documentId === documentId || (row.documentNumber && row.documentNumber === document.number),
  );

  if (!exportRow) {
    return { ok: false, reason: "not_in_product_export" };
  }

  if (!/uhrazen/i.test(exportRow.status)) {
    return { ok: false, reason: "export_says_unpaid", detail: exportRow.status };
  }

  const email = exportRow.email.includes("@") ? exportRow.email : (document.mailTo[0] ?? null);

  return {
    ok: true,
    payment: {
      documentId: document.id,
      documentNumber: document.number,
      orderUuid: document.orderUuid,
      orderNumber: document.orderNumber,
      productKey: rule.productKey,
      externalProductId: configuredProductId,
      value: document.total,
      currency: document.currency,
      paidAt: `${document.datePaid}T00:00:00.000Z`,
      eventTime: resolveEventTime(document.datePaid as string, input.receivedAt),
      isTest: document.testMode,
      email,
      item: rule.item,
    },
  };
}
