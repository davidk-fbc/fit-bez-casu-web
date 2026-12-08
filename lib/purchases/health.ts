import { randomUUID } from "node:crypto";
import type { DeliveryRow, PurchaseStore } from "@/lib/purchases/store";

/**
 * Denní kontrola měření nákupů - jediné místo, které umí říct "tohle je
 * porucha" a poslat o tom e-mail.
 *
 * PROČ TO VISÍ NA DOPROCESOVÁNÍ
 * -----------------------------
 * Spoj dokladu s nákupním procesem stojí na nedokumentovaném poli
 * `X_vfjcssoid` (viz lib/purchases/order-link.ts). Když ho SimpleShop
 * přestane vracet, nic se nerozbije - atribuce jen spadne zpátky na
 * návratovou stránku a kvalita měření tiše klesne. Právě proto to potřebuje
 * hlídače: porucha, která je vidět až v reklamních výsledcích o dva týdny
 * později, je nejdražší druh poruchy.
 *
 * Běží na konci denního doprocesování (`lib/purchases/sweep.ts`), tedy v už
 * existujícím cronu. Žádný nový cron, žádná nová služba.
 *
 * ZPRACOVÁNÍ OBJEDNÁVEK TO NESMÍ OVLIVNIT
 * ---------------------------------------
 * `checkPurchaseHealth` nikdy nevyhodí výjimku. Když Brevo neodpovídá,
 * když chybí konfigurace, když selže dotaz do databáze - zapíše se to a
 * jde se dál. Konverze se odesílají před touhle kontrolou, ne po ní.
 *
 * CO JE A CO NENÍ PORUCHA
 * -----------------------
 * - Nepřišly žádné objednávky: není porucha. Nula dokladů znamená nula
 *   problémů se spojem, ne poruchu měření.
 * - Kupující odmítla souhlas: není porucha. Je to její právo a systém se
 *   podle toho zachoval správně.
 * - Ručně vystavený doklad UUID objednávky nemá a nikdy mít nebude.
 *   Proto se absence UUID hlásí jen tehdy, když ho nedostal ŽÁDNÝ doklad
 *   a zároveň objednávky přes formulář prokazatelně přicházely. Jeden
 *   doklad bez UUID mezi spojenými je ruční faktura, ne porucha.
 * - Testovací záznamy se z hodnocení vyřazují podle `is_test`.
 *
 * E-MAIL NEOBSAHUJE ÚDAJE ZÁKAZNIC
 * --------------------------------
 * Jen počty, okno a názvy poruch. Žádná čísla dokladů, žádné e-maily,
 * žádná UUID. Kdo potřebuje podrobnosti, najde je kontrolním dotazem v
 * docs/mereni-nakupu-simpleshop.md.
 */

/** Okno, ve kterém se porucha hledá. Dva dny, aby "opakovaně" mělo smysl. */
export const HEALTH_WINDOW_MS = 48 * 60 * 60 * 1000;

/** Jak dlouho se tatáž porucha nehlásí znovu. */
export const ALERT_REPEAT_MS = 7 * 24 * 60 * 60 * 1000;

/** Od kolika dokladů je to vzorek, a ne výjimka. */
const REPEATED = 2;

/** Události, které kontrola čte. */
const WATCHED_EVENTS = ["paid", "link_by_uuid", "order_uuid"] as const;

export type HealthCounts = {
  /** Doklady, u kterých webhook poprvé prošel ověřením. Bez testovacích. */
  paid: number;
  /** Doklady spojené serverově podle UUID. */
  linked: number;
  /** Doklady, které pole `X_vfjcssoid` nenesly. */
  noUuid: number;
  /** UUID přišlo, ale žádný nákupní proces si ho nenárokoval. */
  noCandidate: number;
  /** Nesrovnalost ve spoji: jiný produkt, nebo kolize. Nemá se stávat. */
  inconsistent: number;
  /** Objednávky z formuláře, které UUID odeslaly. Důkaz, že se prodávalo. */
  beacons: number;
  /** Technicky selhané odeslání konverze. */
  failedDispatch: number;
  /** Testovací doklady vyřazené z hodnocení. */
  skippedTest: number;
};

export type HealthFinding = {
  /** Krátký kód poruchy. Z kódů se skládá podpis pro potlačení opakování. */
  code: "uuid_missing" | "link_missing" | "link_inconsistent" | "dispatch_failed";
  message: string;
};

const EMPTY_COUNTS: HealthCounts = {
  paid: 0,
  linked: 0,
  noUuid: 0,
  noCandidate: 0,
  inconsistent: 0,
  beacons: 0,
  failedDispatch: 0,
  skippedTest: 0,
};

/**
 * Počty za okno. Každý doklad se počítá jednou, i kdyby webhook dorazil
 * několikrát - rozhoduje stav, ne počet doručení.
 */
export function summarizeHealth(
  deliveries: readonly DeliveryRow[],
  testDocumentIds: readonly number[],
  failedDispatch: number,
): HealthCounts {
  const test = new Set(testDocumentIds);
  const paid = new Set<number>();
  const linked = new Set<number>();
  const noUuid = new Set<number>();
  const noCandidate = new Set<number>();
  const inconsistent = new Set<number>();
  let beacons = 0;
  const skipped = new Set<number>();

  for (const row of deliveries) {
    if (row.event === "order_uuid") {
      // Beacony nejsou vázané na doklad - ten v té chvíli ještě neexistuje.
      if (row.outcome === "stored") beacons += 1;
      continue;
    }

    const id = row.document_id;
    if (id === null) continue;
    if (test.has(id)) {
      skipped.add(id);
      continue;
    }

    if (row.event === "paid") {
      if (row.outcome === "accepted") paid.add(id);
      continue;
    }

    if (row.outcome === "linked") linked.add(id);
    else if (row.outcome === "no_uuid") noUuid.add(id);
    else if (row.outcome === "no_candidate") noCandidate.add(id);
    else if (row.outcome === "product_mismatch" || row.outcome === "conflict") inconsistent.add(id);
  }

  return {
    paid: paid.size,
    linked: linked.size,
    noUuid: noUuid.size,
    noCandidate: noCandidate.size,
    inconsistent: inconsistent.size,
    beacons,
    failedDispatch,
    skippedTest: skipped.size,
  };
}

/** Co z těch počtů je porucha. Čistá funkce, ať se to dá otestovat samo. */
export function findFaults(counts: HealthCounts): HealthFinding[] {
  const faults: HealthFinding[] = [];

  // Poruchy spoje mají smysl jen tam, kde vůbec byly objednávky.
  if (counts.paid > 0) {
    if (counts.noUuid >= REPEATED && counts.linked === 0 && counts.beacons > 0) {
      faults.push({
        code: "uuid_missing",
        message:
          `SimpleShop nevrátil pole X_vfjcssoid u žádného z ${counts.noUuid} dokladů, ` +
          `přitom ${counts.beacons}x odešla objednávka z formuláře. ` +
          "Doklady se teď spojují jen přes návratovou stránku.",
      });
    }

    if (counts.noCandidate >= REPEATED) {
      faults.push({
        code: "link_missing",
        message:
          `${counts.noCandidate} dokladů neslo UUID objednávky, ale žádný nákupní proces ` +
          "si ho nenárokoval. Pravděpodobně neprochází beacon z objednávkové stránky.",
      });
    }

    if (counts.inconsistent > 0) {
      faults.push({
        code: "link_inconsistent",
        message:
          `${counts.inconsistent}x nesouhlasil produkt nebo došlo ke kolizi při spojení ` +
          "dokladu s nákupním procesem. Tohle se nemá stávat vůbec.",
      });
    }
  }

  // Selhané odeslání je porucha samo o sobě, i kdyby v okně nepřišla žádná
  // nová objednávka: může jít o konverzi, která se doprocesovává.
  if (counts.failedDispatch > 0) {
    faults.push({
      code: "dispatch_failed",
      message:
        `${counts.failedDispatch}x technicky selhalo odeslání konverze do GA4 nebo Mety. ` +
        "Chybějící souhlas ani chybějící atribuce sem nepatří, tohle je skutečná chyba odeslání.",
    });
  }

  return faults;
}

/** Podpis poruchy. Tatáž sestava kódů se nehlásí každý den znovu. */
export function faultSignature(faults: readonly HealthFinding[]): string {
  return faults
    .map((fault) => fault.code)
    .sort()
    .join(",");
}

export type AlertMessage = { subject: string; text: string };

/** Text e-mailu. Jen počty a názvy poruch, nic o konkrétních lidech. */
export function buildAlertMessage(counts: HealthCounts, faults: readonly HealthFinding[]): AlertMessage {
  const hours = Math.round(HEALTH_WINDOW_MS / 3_600_000);
  const lines = [
    `Kontrola měření nákupů za posledních ${hours} hodin našla tohle:`,
    "",
    ...faults.map((fault) => `- ${fault.message}`),
    "",
    "Počty za okno:",
    `- doklady po ověření webhooku: ${counts.paid}`,
    `- spojené serverově podle UUID: ${counts.linked}`,
    `- bez pole X_vfjcssoid: ${counts.noUuid}`,
    `- UUID bez nákupního procesu: ${counts.noCandidate}`,
    `- nesrovnalosti ve spoji: ${counts.inconsistent}`,
    `- objednávky z formuláře, které odeslaly UUID: ${counts.beacons}`,
    `- selhané odeslání konverze: ${counts.failedDispatch}`,
    `- vyřazené testovací doklady: ${counts.skippedTest}`,
    "",
    "Podrobnosti ke konkrétním dokladům zjistí kontrolní dotaz v",
    "docs/mereni-nakupu-simpleshop.md. Tahle zpráva záměrně neobsahuje",
    "žádné údaje zákaznic.",
    "",
    "Dokud porucha trvá, další stejný e-mail přijde nejdřív za týden.",
  ];

  return {
    subject: "Fit bez času: měření nákupů hlásí poruchu",
    text: lines.join("\n"),
  };
}

export type AlertConfig = { apiKey: string; to: string; sender: string };

/**
 * Konfigurace upozornění. Je **nepovinná**: bez ní kontrola jen tiše
 * nepošle e-mail. Prázdná ani neúplná konfigurace se nevyrábí - buď jsou
 * obě adresy nastavené, nebo se neposílá nic.
 *
 * `PURCHASE_ALERT_SENDER` musí být adresa, ze které Brevo smí odesílat
 * (ověřený odesílatel nebo domény). Příjemce `PURCHASE_ALERT_EMAIL`
 * může být jakýkoli.
 */
export function readAlertConfig(env: NodeJS.ProcessEnv): AlertConfig | null {
  const apiKey = env.BREVO_API_KEY?.trim();
  const to = env.PURCHASE_ALERT_EMAIL?.trim();
  const sender = env.PURCHASE_ALERT_SENDER?.trim();
  if (!apiKey || !to || !sender) return null;
  return { apiKey, to, sender };
}

export type AlertMailer = (message: AlertMessage, config: AlertConfig) => Promise<void>;

/** Odeslání přes Brevo, kterým web už posílá kuchařky. Žádná nová služba. */
export const sendBrevoAlert: AlertMailer = async (message, config) => {
  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      accept: "application/json",
      "api-key": config.apiKey,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      sender: { email: config.sender, name: "Fit bez času - měření" },
      to: [{ email: config.to }],
      subject: message.subject,
      textContent: message.text,
    }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok) throw new Error(`brevo_alert_failed_${response.status}`);
};

export type HealthDependencies = {
  store: Pick<
    PurchaseStore,
    "findRecentDeliveries" | "findTestDocumentIds" | "countFailedDispatches" | "countRecentAlerts" | "logDelivery"
  >;
  env?: NodeJS.ProcessEnv;
  now?: Date;
  mailer?: AlertMailer;
};

export type HealthResult = {
  counts: HealthCounts;
  faults: readonly HealthFinding[];
  /** "healthy" | "sent" | "suppressed" | "not_configured" | "failed" */
  outcome: string;
};

/**
 * Projde log, vyhodnotí poruchy a případně pošle jeden souhrnný e-mail.
 * Nikdy nevyhodí výjimku: doprocesování objednávek na téhle kontrole
 * nesmí nijak záviset.
 */
export async function checkPurchaseHealth(dependencies: HealthDependencies): Promise<HealthResult> {
  const now = dependencies.now ?? new Date();
  const env = dependencies.env ?? process.env;
  const mailer = dependencies.mailer ?? sendBrevoAlert;
  const since = new Date(now.getTime() - HEALTH_WINDOW_MS);

  try {
    const [deliveries, testIds, failedDispatch] = await Promise.all([
      dependencies.store.findRecentDeliveries(WATCHED_EVENTS, since),
      dependencies.store.findTestDocumentIds(),
      dependencies.store.countFailedDispatches(since),
    ]);

    const counts = summarizeHealth(deliveries, testIds, failedDispatch);
    const faults = findFaults(counts);
    if (faults.length === 0) return { counts, faults, outcome: "healthy" };

    const signature = faultSignature(faults);
    const log = async (outcome: string) => {
      try {
        await dependencies.store.logDelivery({
          event: "alert",
          document_id: null,
          outcome,
          detail: signature,
          correlation_id: randomUUID(),
          query_digest: null,
        });
      } catch {
        /* diagnostika nesmí rozhodovat o ničem dalším */
      }
    };

    const config = readAlertConfig(env);
    if (!config) {
      await log("not_configured");
      return { counts, faults, outcome: "not_configured" };
    }

    const repeated = await dependencies.store.countRecentAlerts(
      signature,
      new Date(now.getTime() - ALERT_REPEAT_MS),
    );
    if (repeated > 0) {
      await log("suppressed");
      return { counts, faults, outcome: "suppressed" };
    }

    try {
      await mailer(buildAlertMessage(counts, faults), config);
    } catch {
      // Adresa odesílatele, kterou Brevo nezná, je ta nejpravděpodobnější
      // příčina. Řádek v logu je jediné místo, kde to bude vidět.
      await log("failed");
      return { counts, faults, outcome: "failed" };
    }

    await log("sent");
    return { counts, faults, outcome: "sent" };
  } catch {
    return { counts: EMPTY_COUNTS, faults: [], outcome: "failed" };
  }
}
