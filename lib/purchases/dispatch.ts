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
 * Rozhoduje souhlas zaznamenaný v době nákupního procesu. Když souhlas
 * chybí, konverze se neodešle a kanál dostane `skipped_no_consent` - to je
 * konečný stav. To, že zákaznice zaplatila, není souhlas s marketingovým
 * měřením.
 *
 * "ATRIBUCE JEŠTĚ NEDORAZILA" NENÍ "ATRIBUCE NENÍ"
 * ------------------------------------------------
 * Webhook o úhradě jde ze serveru SimpleShopu, návratová stránka z
 * prohlížeče kupující. Při platbě kartou se obě zprávy vypraví v tutéž
 * sekundu a jejich pořadí nikdo neřídí, takže webhook běžně přijde první -
 * v okamžiku, kdy k dokladu žádná atribuce neexistuje. Zapsat tehdy
 * `skipped_no_attribution` by znamenalo objednávku předčasně odepsat.
 * Proto kanál dostane `deferred` a zůstane zabíratelný; jakmile návratová
 * stránka doklad přihlásí, odešle se - právě jednou, protože o tom
 * rozhoduje podmíněné zabrání kanálu, ne pořadí requestů.
 *
 * Teprve po `ATTRIBUTION_GRACE_MS` se z `deferred` stane
 * `skipped_no_attribution`. To už je pravdivý výrok: kupující se nevrátila
 * (zavřela prohlížeč, platila na jiném zařízení) a GA4 client_id ani
 * souhlas si nevymyslíme.
 *
 * TESTOVACÍ OBJEDNÁVKY
 * --------------------
 * Doklad, který je ve SimpleShopu v testovacím režimu (`test_mode` v API),
 * se do ostrých statistik nedostane nikdy - a u Mety to znamená, že se
 * neodešle vůbec nic.
 *
 * GA4 izolaci prokázat umí: payload jde na `/debug/mp/collect`, což je
 * validační endpoint, který událost nezaznamenává. Je to jiná adresa, ne
 * jiný parametr, takže se do property nemá jak dostat.
 *
 * Meta takovou adresu nemá. `test_event_code` je jen parametr v požadavku
 * na ostrý dataset a o tom, co s ním Meta udělá, rozhoduje Meta - doložit
 * se to nedá. Testovací doklad proto končí jako `skipped_test` a na Graph
 * API se nevolá. Payload hlídají testy; cestu na Graph API prověří první
 * ostrá objednávka.
 */

/** Adresa, ze které nákup vzešel. Posílá se Metě jako `event_source_url`. */
const EVENT_SOURCE_BASE_URL = "https://web.fitbezcasu.cz/objednavka";

/** Zabraný kanál, který nikdo nedokončil, se po téhle době uvolní. */
export const CLAIM_LEASE_MS = 10 * 60 * 1000;

/**
 * Jak dlouho po prvním doručení webhooku se ještě čeká na atribuci.
 *
 * 48 hodin je zvolených tak, aby se vešly pod limity obou cílů: GA4
 * Measurement Protocol zahodí událost starší než 72 hodin, Meta CAPI
 * přijímá 7 dní. Odložená konverze se tedy pošle se skutečným časem
 * platby, ne s časem odeslání.
 */
export const ATTRIBUTION_GRACE_MS = 48 * 60 * 60 * 1000;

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

/**
 * Chybějící atribuce: dokud lhůta běží, je to `deferred` (vrátí se k tomu
 * návratová stránka nebo další doručení webhooku). Po lhůtě je to konečné.
 */
function missingAttribution(graceExpired: boolean, detail: string): { status: ChannelStatus; detail: string } {
  return graceExpired ? { status: "skipped_no_attribution", detail } : { status: "deferred", detail };
}

async function runGa4(
  payment: VerifiedPayment,
  attribution: AttributionRow | null,
  graceExpired: boolean,
  config: PurchaseConfig,
  dependencies: DispatchDependencies,
  env: NodeJS.ProcessEnv,
): Promise<{ status: ChannelStatus; detail?: string }> {
  if (!attribution) return missingAttribution(graceExpired, "no_checkout_linked");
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
  graceExpired: boolean,
  config: PurchaseConfig,
  dependencies: DispatchDependencies,
): Promise<{ status: ChannelStatus; detail?: string }> {
  if (!attribution) return missingAttribution(graceExpired, "no_checkout_linked");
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

  // Testovací doklad se Metě neposílá vůbec. Jediný prokazatelný způsob,
  // jak neovlivnit ostrý dataset a optimalizaci reklam, je neodeslat nic:
  // `test_event_code` míří na tentýž dataset a jeho izolace stojí a padá s
  // tím, co s ním udělá Meta.
  if (payment.isTest) return { status: "skipped_test" };

  // Testovací kód do ostré konverze nikdy nepatří: událost s ním Meta
  // odkládá do záložky Testovací události a nepočítá ji.
  const result = await send(input, { ...config.meta, testEventCode: null });
  return result.ok ? { status: "sent" } : { status: "failed", detail: result.error };
}

/**
 * Pro každý kanál: uvolnit staré nedokončené zabrání, zabrat, odeslat,
 * zapsat výsledek. Kanál, který už má `sent`, `skipped_*` nebo
 * `test_validated`, se nezabere - takže opakované doručení webhooku ho
 * neodešle znovu. Kanál ve stavu `deferred` se naopak zabrat dá: čeká na
 * atribuci, která mohla dorazit mezitím.
 *
 * Volá se ze dvou míst a obě jsou bezpečná opakovat: z webhooku "po
 * uhrazení" (lib/purchases/webhook-handler.ts) a z návratové stránky,
 * jakmile přihlásí doklad (lib/purchases/attribution-handler.ts).
 */
export async function dispatchConversion(
  payment: VerifiedPayment,
  config: PurchaseConfig,
  dependencies: DispatchDependencies,
  env: NodeJS.ProcessEnv = process.env,
): Promise<ChannelOutcome[]> {
  const now = (dependencies.now ?? (() => new Date()))();
  const outcomes: ChannelOutcome[] = [];

  // Lhůta na atribuci se počítá od PRVNÍHO doručení webhooku, ne od data
  // úhrady: API SimpleShopu dává u platby jen datum bez času, takže den
  // staré datum neznamená, že jsme o platbě den věděli.
  const conversion = await dependencies.store.findConversionEvent(payment.documentId);
  const firstSeenAt = conversion ? new Date(conversion.created_at).getTime() : now.getTime();
  const graceExpired = Number.isFinite(firstSeenAt)
    ? now.getTime() - firstSeenAt > ATTRIBUTION_GRACE_MS
    : false;

  for (const channel of ["ga4", "meta"] as const) {
    await dependencies.store.releaseStaleClaims(channel, new Date(now.getTime() - CLAIM_LEASE_MS));

    const claimed = await dependencies.store.claimChannel(payment.documentId, channel);
    if (!claimed) {
      outcomes.push({ channel, status: "not_claimed" });
      continue;
    }

    // Atribuce se čte teprve TEĎ, se zabraným kanálem. Kdyby se čtla
    // dřív, mohla by se mezitím doplnit (návratová stránka dorazila o
    // zlomek sekundy později) a kanál by se zbytečně odložil, i když už
    // bylo podle čeho odeslat.
    const attribution = await dependencies.store.findAttributionByDocument(payment.documentId);

    try {
      const result =
        channel === "ga4"
          ? await runGa4(payment, attribution, graceExpired, config, dependencies, env)
          : await runMeta(payment, attribution, graceExpired, config, dependencies);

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
