import type { PurchaseConfig } from "@/lib/purchases/config";
import { sendGa4Purchase, validateGa4Purchase } from "@/lib/purchases/ga4";
import { sendMetaPurchase } from "@/lib/purchases/meta";
import type { AttributionRow, Channel, ChannelStatus, PurchaseStore } from "@/lib/purchases/store";
import type { VerifiedPayment } from "@/lib/purchases/verify-payment";

/**
 * Odeslání jedné ověřené konverze do jednotlivých kanálů - každý sám za
 * sebe.
 *
 * SAMOSTATNÝ STAV PRO KAŽDÝ KANÁL
 * -------------------------------
 * Kdyby měla konverze jediný stav "odeslána", výpadek Mety by při opakování
 * znamenal druhý purchase v GA4. Proto má každý kanál vlastní stav, vlastní
 * zabrání a vlastní chybu: retry se dotkne jen toho kanálu, který ještě
 * neuspěl.
 *
 * SOUHLAS SE NEVYRÁBÍ DODATEČNĚ
 * -----------------------------
 * Rozhoduje souhlas zaznamenaný v době nákupního procesu. Když ho nemáme
 * (kupující se po zaplacení nevrátila na náš web, takže se doklad s
 * nákupním procesem nespojil), konverze se neodešle a zůstane u ní
 * `skipped_no_attribution`. To, že zákaznice zaplatila, není souhlas s
 * marketingovým měřením.
 *
 * TESTOVACÍ OBJEDNÁVKY
 * --------------------
 * Doklad, který je ve SimpleShopu v testovacím režimu (`test_mode` v API),
 * se do ostrých statistik nedostane nikdy. Když je zapnuté
 * `PURCHASE_ALLOW_TEST_DISPATCH`, pošle se Metě s `test_event_code` (tedy
 * do záložky Testovací události) a GA4 payload se jen zvaliduje na
 * `/debug/mp/collect`, který nic nezaznamenává. Test se tak dá doopravdy
 * prokázat, a přitom nevznikne ani koruna falešných tržeb.
 */

/** Adresa, ze které nákup vzešel. Posílá se Metě jako `event_source_url`. */
const EVENT_SOURCE_BASE_URL = "https://web.fitbezcasu.cz/objednavka";

/** Zabraný kanál, který nikdo nedokončil, se po téhle době uvolní. */
export const CLAIM_LEASE_MS = 10 * 60 * 1000;

export type DispatchDependencies = {
  store: PurchaseStore;
  sendGa4?: typeof sendGa4Purchase;
  validateGa4?: typeof validateGa4Purchase;
  sendMeta?: typeof sendMetaPurchase;
  now?: () => Date;
};

export type ChannelOutcome = {
  channel: Channel;
  status: ChannelStatus | "not_claimed";
  detail?: string;
};

function eventSourceUrl(productKey: string): string {
  return `${EVENT_SOURCE_BASE_URL}/${productKey}`;
}

/** `event_id` pro Metu. Jen z ID dokladu, takže je pro objednávku navždy stejný. */
export function buildMetaEventId(documentId: number): string {
  return `simpleshop-purchase-${documentId}`;
}

function allowTestDispatch(env: NodeJS.ProcessEnv): boolean {
  return env.PURCHASE_ALLOW_TEST_DISPATCH === "1";
}

async function runGa4(
  payment: VerifiedPayment,
  attribution: AttributionRow | null,
  config: PurchaseConfig,
  dependencies: DispatchDependencies,
  env: NodeJS.ProcessEnv,
): Promise<{ status: ChannelStatus; detail?: string }> {
  if (!attribution) return { status: "skipped_no_attribution", detail: "no_checkout_linked" };
  if (!attribution.consent_analytics) return { status: "skipped_no_consent" };
  if (!attribution.ga_client_id) return { status: "skipped_no_attribution", detail: "no_ga_client_id" };

  const input = {
    clientId: attribution.ga_client_id,
    sessionId: attribution.ga_session_id,
    transactionId: payment.documentNumber,
    value: payment.value,
    currency: payment.currency,
    items: [payment.item],
    eventTime: payment.eventTime,
    marketingConsent: attribution.consent_marketing,
  };

  if (payment.isTest) {
    if (!allowTestDispatch(env)) return { status: "skipped_test" };
    const validate = dependencies.validateGa4 ?? validateGa4Purchase;
    const result = await validate(input, config.ga4);
    if (result.status >= 200 && result.status < 300 && result.validationMessages.length === 0) {
      return { status: "test_validated" };
    }
    return { status: "failed", detail: `ga4_validation_${result.status}_${result.validationMessages.length}` };
  }

  const send = dependencies.sendGa4 ?? sendGa4Purchase;
  const result = await send(input, config.ga4);
  return result.ok ? { status: "sent" } : { status: "failed", detail: result.error };
}

async function runMeta(
  payment: VerifiedPayment,
  attribution: AttributionRow | null,
  config: PurchaseConfig,
  dependencies: DispatchDependencies,
  env: NodeJS.ProcessEnv,
): Promise<{ status: ChannelStatus; detail?: string }> {
  if (!attribution) return { status: "skipped_no_attribution", detail: "no_checkout_linked" };
  if (!attribution.consent_marketing) return { status: "skipped_no_consent" };

  const input = {
    eventId: buildMetaEventId(payment.documentId),
    eventTime: payment.eventTime,
    eventSourceUrl: eventSourceUrl(payment.productKey),
    transactionId: payment.documentNumber,
    value: payment.value,
    currency: payment.currency,
    items: [payment.item],
    email: payment.email,
    fbp: attribution.fbp,
    fbc: attribution.fbc,
    clientIpAddress: attribution.client_ip,
    clientUserAgent: attribution.client_user_agent,
  };

  const send = dependencies.sendMeta ?? sendMetaPurchase;

  if (payment.isTest) {
    if (!allowTestDispatch(env) || !config.meta.testEventCode) return { status: "skipped_test" };
    const result = await send(input, config.meta);
    return result.ok ? { status: "test_validated" } : { status: "failed", detail: result.error };
  }

  // Testovací kód do ostré konverze nikdy nepatří: událost s ním Meta
  // odkládá do záložky Testovací události a nepočítá ji.
  const result = await send(input, { ...config.meta, testEventCode: null });
  return result.ok ? { status: "sent" } : { status: "failed", detail: result.error };
}

/**
 * Pro každý kanál: uvolnit staré nedokončené zabrání, zabrat, odeslat,
 * zapsat výsledek. Kanál, který už má `sent`, `skipped_*` nebo
 * `test_validated`, se nezabere - takže opakované doručení webhooku ho
 * neodešle znovu.
 */
export async function dispatchConversion(
  payment: VerifiedPayment,
  config: PurchaseConfig,
  dependencies: DispatchDependencies,
  env: NodeJS.ProcessEnv = process.env,
): Promise<ChannelOutcome[]> {
  const now = (dependencies.now ?? (() => new Date()))();
  const outcomes: ChannelOutcome[] = [];

  const attribution = await dependencies.store.findAttributionByDocument(payment.documentId);

  for (const channel of ["ga4", "meta"] as const) {
    await dependencies.store.releaseStaleClaims(channel, new Date(now.getTime() - CLAIM_LEASE_MS));

    const claimed = await dependencies.store.claimChannel(payment.documentId, channel);
    if (!claimed) {
      outcomes.push({ channel, status: "not_claimed" });
      continue;
    }

    try {
      const result =
        channel === "ga4"
          ? await runGa4(payment, attribution, config, dependencies, env)
          : await runMeta(payment, attribution, config, dependencies, env);

      await dependencies.store.completeChannel(payment.documentId, channel, result.status, result.detail ?? null);
      outcomes.push({ channel, status: result.status, detail: result.detail });
    } catch (error) {
      // Výpadek cílového systému nesmí shodit celý webhook ani zablokovat
      // druhý kanál: kanál zůstane `failed` a příští doručení ho zkusí
      // znovu.
      const detail = error instanceof Error ? error.name : "dispatch_failed";
      await dependencies.store.completeChannel(payment.documentId, channel, "failed", detail);
      outcomes.push({ channel, status: "failed", detail });
    }
  }

  return outcomes;
}
