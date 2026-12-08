import { randomUUID } from "node:crypto";
import { digest, jsonResponse } from "@/lib/http/subscribe-request";
import { loadPurchaseConfig, PurchaseConfigError, type PurchaseConfig } from "@/lib/purchases/config";
import { createPurchaseStore, type PurchaseStore } from "@/lib/purchases/store";
import { dispatchConversion, type DispatchDependencies } from "@/lib/purchases/dispatch";
import { linkByOrderUuid } from "@/lib/purchases/order-link";
import {
  verifySimpleShopPaidEvent,
  type VerificationFailureReason,
  type VerifiedPayment,
} from "@/lib/purchases/verify-payment";

/**
 * Webhook "po uhrazení" ze SimpleShopu - jediné místo, které smí vykázat
 * purchase.
 *
 * CO TENHLE ENDPOINT NEVĚŘÍ
 * -------------------------
 * Nic z query stringu krom toho, NA KTERÝ DOKLAD se má zeptat. Stav platby,
 * částku, měnu i příslušnost k produktu si bere z API SimpleShopu. Webhook
 * je upozornění, ne důkaz.
 *
 * IDEMPOTENCE
 * -----------
 * Konverze se zakládá INSERTem s primárním klíčem = ID dokladu. Druhé
 * doručení (i paralelní, i po restartu, i po deployi) na tom klíči skončí a
 * nic neodešle. Odesílání pak navíc zabírá každý kanál zvlášť podmíněným
 * UPDATE, takže ani dvě současná doručení neodešlou tutéž konverzi dvakrát.
 *
 * CO SE LOGUJE
 * ------------
 * Korelační ID, ID dokladu, výsledek a hash celého query stringu. Nikdy
 * token, nikdy e-mail, nikdy celá adresa požadavku.
 */

/** Chyby, u kterých má smysl, aby to SimpleShop zkusil znovu. */
const TRANSIENT_REASONS = new Set<VerificationFailureReason>(["document_not_found", "not_paid"]);

export type WebhookDependencies = {
  config?: PurchaseConfig;
  store?: PurchaseStore;
  verify?: typeof verifySimpleShopPaidEvent;
  dispatch?: typeof dispatchConversion;
  dispatchDependencies?: Partial<DispatchDependencies>;
  now?: () => Date;
  env?: NodeJS.ProcessEnv;
};

type LogFields = Record<string, string | number | boolean | null>;

function log(fields: LogFields): void {
  // Jednořádkový JSON, aby to šlo v logu Vercelu filtrovat. Žádná hodnota
  // tady není citlivá - o to se stará volající.
  console.info(JSON.stringify({ scope: "simpleshop-paid-webhook", ...fields }));
}

export async function handleSimpleShopPaidWebhook(
  request: Request,
  productKey: string,
  dependencies: WebhookDependencies = {},
): Promise<Response> {
  const correlationId = randomUUID();
  const env = dependencies.env ?? process.env;
  const receivedAt = (dependencies.now ?? (() => new Date()))();

  let config: PurchaseConfig;
  try {
    config = dependencies.config ?? loadPurchaseConfig(env);
  } catch (error) {
    if (error instanceof PurchaseConfigError) {
      // Názvy chybějících proměnných nejsou tajné a bez nich se to
      // nerozchodí; hodnoty se nikam nepíšou.
      log({ correlationId, outcome: "not_configured", missing: error.missing.join(",") });
      return jsonResponse({ ok: false, error: "not_configured" }, 503);
    }
    throw error;
  }

  const url = new URL(request.url);
  const queryDigest = digest(url.search);
  const store = dependencies.store ?? createPurchaseStore(config.store);
  const verify = dependencies.verify ?? verifySimpleShopPaidEvent;

  const verification = await verify(
    {
      productKey,
      token: url.searchParams.get("token"),
      documentId: url.searchParams.get("id"),
      externalProductId: url.searchParams.get("id_product"),
      receivedAt,
    },
    config,
    env,
  );

  if (!verification.ok) {
    // Neplatný token se nelogu je ani nepočítá: odpovídáme 404, aby se
    // endpoint nedal mapovat zkoušením.
    if (verification.reason === "invalid_token") {
      log({ correlationId, outcome: "rejected", reason: "invalid_token", queryDigest });
      return jsonResponse({ ok: false }, 404);
    }

    const documentIdParam = url.searchParams.get("id");
    const documentId = documentIdParam && /^[0-9]{1,18}$/.test(documentIdParam) ? Number(documentIdParam) : null;

    log({
      correlationId,
      outcome: "rejected",
      reason: verification.reason,
      detail: verification.detail ?? null,
      documentId,
      queryDigest,
    });

    await safeLogDelivery(store, {
      event: "paid",
      document_id: documentId,
      outcome: `rejected:${verification.reason}`,
      detail: verification.detail ?? null,
      correlation_id: correlationId,
      query_digest: queryDigest,
    });

    if (verification.reason === "product_not_configured") {
      return jsonResponse({ ok: false, error: "not_configured" }, 503);
    }

    return jsonResponse(
      { ok: false, error: verification.reason },
      TRANSIENT_REASONS.has(verification.reason) ? 503 : 200,
    );
  }

  const payment = verification.payment;

  // Oba kanály začínají jako `pending`, i u testovacího dokladu. Co se s
  // testovací objednávkou smí stát, rozhoduje na jednom místě
  // lib/purchases/dispatch.ts - tady by z toho byla druhá, tišší kopie
  // téhož pravidla.
  const { created } = await store.claimConversionEvent({
    document_id: payment.documentId,
    transaction_id: payment.documentNumber,
    product_key: payment.productKey,
    external_product_id: payment.externalProductId,
    order_number: payment.orderNumber,
    value: payment.value,
    currency: payment.currency,
    paid_at: payment.paidAt,
    is_test: payment.isTest,
    attribution_checkout_id: null,
    ga4_status: "pending",
    meta_status: "pending",
  });

  // Spoj bez prohlížeče: doklad nese UUID objednávky a nákupní proces si
  // totéž UUID nárokoval už ve chvíli objednání. Tohle je dnes hlavní
  // cesta - návratová stránka zůstává jako záloha pro případ, že by se
  // UUID nepodařilo uložit.
  // Zapisuje se KAŽDÝ výsledek, i "nic se nedělo". Jinak by se nepoznalo,
  // jestli doklad přišel bez UUID (tedy jestli SimpleShop to pole přestal
  // vracet), nebo jestli spoj stihla dřív návratová stránka. Z logu
  // nejde nic odvodit o kupující: je tam jen číslo dokladu a jedno ze
  // šesti slov.
  const linked = await linkByOrderUuid(store, payment);
  await safeLogDelivery(store, {
    event: "link_by_uuid",
    document_id: payment.documentId,
    outcome: linked,
    detail: payment.orderUuid ? "uuid_present" : "uuid_missing",
    correlation_id: correlationId,
    query_digest: null,
  });

  // Doklad se s nákupním procesem spojuje i na návratové stránce, která se
  // zpravidla načte dřív než tenhle webhook - ale ne vždy (platba převodem,
  // zavřený prohlížeč). Proto se atribuce dohledává při každém doručení
  // znovu: pozdější retry může doplnit to, co první průchod ještě nevěděl.
  const attribution = await store.findAttributionByDocument(payment.documentId);
  if (attribution) {
    await safeAttachAttribution(store, payment.documentId, attribution.checkout_id);
  }

  const dispatch = dependencies.dispatch ?? dispatchConversion;
  const outcomes = await dispatch(
    payment,
    config,
    { store, ...dependencies.dispatchDependencies, now: dependencies.now },
    env,
  );

  log({
    correlationId,
    outcome: created ? "accepted" : "repeat",
    documentId: payment.documentId,
    transactionId: payment.documentNumber,
    productKey: payment.productKey,
    isTest: payment.isTest,
    attributionLinked: attribution !== null,
    linkedByUuid: linked,
    ga4: outcomes.find((entry) => entry.channel === "ga4")?.status ?? "unknown",
    meta: outcomes.find((entry) => entry.channel === "meta")?.status ?? "unknown",
    queryDigest,
  });

  await safeLogDelivery(store, {
    event: "paid",
    document_id: payment.documentId,
    outcome: created ? "accepted" : "repeat",
    detail: outcomes.map((entry) => `${entry.channel}:${entry.status}`).join(","),
    correlation_id: correlationId,
    query_digest: queryDigest,
  });

  return jsonResponse({ ok: true, repeat: !created }, 200);
}

/** Zápis do logu doručení nesmí shodit zpracování platby. */
async function safeLogDelivery(
  store: PurchaseStore,
  entry: Parameters<PurchaseStore["logDelivery"]>[0],
): Promise<void> {
  try {
    await store.logDelivery(entry);
  } catch {
    /* audit je k nezaplacení, ale ne za cenu ztracené konverze */
  }
}

async function safeAttachAttribution(store: PurchaseStore, documentId: number, checkoutId: string): Promise<void> {
  try {
    await store.completeAttributionLink(documentId, checkoutId);
  } catch {
    /* jen pro dohledávání: samotné odeslání čte atribuci přímo */
  }
}

export type { VerifiedPayment };
