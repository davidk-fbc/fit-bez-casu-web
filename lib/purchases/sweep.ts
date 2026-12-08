import type { PurchaseConfig } from "@/lib/purchases/config";
import { dispatchConversion, type DispatchDependencies } from "@/lib/purchases/dispatch";
import { checkPurchaseHealth, type AlertMailer } from "@/lib/purchases/health";
import type { PurchaseStore } from "@/lib/purchases/store";
import { linkByOrderUuid } from "@/lib/purchases/order-link";
import { verifyPaidDocument } from "@/lib/purchases/verify-payment";

/**
 * Denní doprocesování konverzí, které někde uvízly.
 *
 * PROČ TO MUSÍ EXISTOVAT
 * ----------------------
 * Konverze se odesílá ze dvou míst: z webhooku "po uhrazení" a z návratové
 * stránky, jakmile přihlásí doklad. Obě jsou reakce na událost - když
 * žádná nepřijde, nikdo se k řádce nevrátí. Kanál ve stavu `deferred`
 * (platba ověřená, atribuce ještě nedorazila) nebo `failed` (GA4 či Meta
 * zrovna neodpověděly) by tak zůstal viset napořád: `deferred` by se nikdy
 * nezměnil na pravdivé `skipped_no_attribution` a `failed` by se nikdy
 * nezkusil znovu.
 *
 * CO TO DĚLÁ
 * ----------
 * Projde konverze, kde aspoň jeden kanál čeká, u každé si znovu ověří
 * platbu v API SimpleShopu a zavolá tentýž `dispatchConversion` jako obě
 * ostatní cesty. Žádné zvláštní pravidlo tu není: odeslat právě jednou
 * hlídá podmíněné zabrání kanálu a lhůtu na atribuci řeší dispatch sám -
 * tohle je jen třetí spouštěč téhož kódu.
 *
 * JEDNOU DENNĚ STAČÍ
 * ------------------
 * Lhůta na atribuci je 48 hodin a GA4 Measurement Protocol zahazuje
 * události starší než 72. Denní běh tedy každou odloženou konverzi zastihne
 * ještě dvakrát, než jí lhůta vyprší. Je to zároveň nejčastější interval,
 * který Vercel na tarifu Hobby dovolí.
 */

/** Kolik konverzí se vezme v jednom běhu. Víc než hrst jich nikdy nebude. */
export const SWEEP_BATCH_SIZE = 50;

export type SweepDependencies = {
  store: PurchaseStore;
  config: PurchaseConfig;
  verify?: typeof verifyPaidDocument;
  dispatch?: typeof dispatchConversion;
  dispatchDependencies?: Partial<DispatchDependencies>;
  env?: NodeJS.ProcessEnv;
  now?: () => Date;
  mailer?: AlertMailer;
  /** Vypne denní kontrolu měření. Jen pro testy doprocesování. */
  skipHealthCheck?: boolean;
};

export type SweepSummary = {
  examined: number;
  dispatched: number;
  unverified: number;
  failed: number;
  /** Výsledek denní kontroly měření: healthy, sent, suppressed, … */
  health: string;
};

export async function sweepPendingConversions(dependencies: SweepDependencies): Promise<SweepSummary> {
  const env = dependencies.env ?? process.env;
  const now = (dependencies.now ?? (() => new Date()))();
  const verify = dependencies.verify ?? verifyPaidDocument;
  const dispatch = dependencies.dispatch ?? dispatchConversion;

  const rows = await dependencies.store.findStuckConversions(SWEEP_BATCH_SIZE);
  const summary: SweepSummary = {
    examined: rows.length,
    dispatched: 0,
    unverified: 0,
    failed: 0,
    health: "skipped",
  };

  for (const row of rows) {
    try {
      // Platba se ověřuje znovu a u zdroje. Řádka v outboxu je důkaz o
      // dřívějším ověření, ne o dnešním stavu dokladu: mezitím mohl být
      // stornovaný.
      const verification = await verify(
        {
          productKey: row.product_key,
          documentId: String(row.document_id),
          externalProductId: row.external_product_id,
          receivedAt: now,
        },
        dependencies.config,
        env,
      );

      if (!verification.ok) {
        summary.unverified += 1;
        continue;
      }

      // Webhook mohl dorazit dřív, než prohlížeč stihl odeslat UUID
      // objednávky. Zkusit spoj znovu je levné a bezpečné: rozhoduje
      // shoda celého UUID, ne to, pokolikáté se sem přišlo.
      await linkByOrderUuid(dependencies.store, verification.payment);

      await dispatch(
        verification.payment,
        dependencies.config,
        { store: dependencies.store, ...dependencies.dispatchDependencies, now: dependencies.now },
        env,
      );
      summary.dispatched += 1;
    } catch {
      // Jedna konverze, která se nepovedla, nesmí zastavit ostatní; zítra
      // se na ni přijde znovu.
      summary.failed += 1;
    }
  }

  // Až na konci: konverze jsou odeslané a tahle kontrola je nemůže
  // ovlivnit. `checkPurchaseHealth` navíc nikdy nevyhodí výjimku.
  if (!dependencies.skipHealthCheck) {
    const health = await checkPurchaseHealth({
      store: dependencies.store,
      env,
      now,
      mailer: dependencies.mailer,
    });
    summary.health = health.outcome;
  }

  return summary;
}
