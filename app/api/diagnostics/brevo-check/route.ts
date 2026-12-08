import { timingSafeEqual } from "node:crypto";
import { LEAD_MAGNET_IDS, isLeadMagnetId } from "@/lib/free-lead-magnets";
import { jsonResponse } from "@/lib/http/subscribe-request";
import { getMagnetTemplateId } from "@/lib/lead-magnets/server-config";
import { readAlertConfig, sendBrevoAlert } from "@/lib/purchases/health";

/**
 * DOČASNÁ ROUTA. Ověřuje, že obě cesty e-mailu ven fungují: upozornění na
 * poruchu měření a doručení kuchařky zdarma. Po ověření se celý soubor
 * smaže - stejně jako dřív `api/diagnostics/order-uuid`.
 *
 * CO TOHLE NEDĚLÁ
 * ---------------
 * Nesahá na měření nákupů, nic nezapisuje do Supabase a nemění žádný
 * klíč. Jediné dva zápisy vzniknou mimo web: testovací kontakt v Brevo a
 * v Systeme.io, oba na zřetelně označené adrese.
 *
 * ADRESY SE NEVRACEJÍ. Všechno, co by mohlo nést adresu zákaznice, jde
 * přes `mask` nebo `redact`. Bez správného tokenu odpovídá 404.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TOKEN = "f07b9213feab5572c0236cabed47cb66";
const BREVO = "https://api.brevo.com/v3";

/** Z chybové odpovědi pustí dál jen popis. Adresy ani klíče ne. */
function redact(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w.-]+/g, "[adresa]")
    .replace(/x(?:keysib|smtpsib)-\S+/g, "[klic]")
    .slice(0, 200);
}

/** Z adresy nechá jen doménu. Na dohledání v Brevo podle data to stačí. */
function mask(email: string): string {
  const at = email.lastIndexOf("@");
  return at < 0 ? "[adresa]" : `***${email.slice(at)}`;
}

function authorized(request: Request): boolean {
  const given = new URL(request.url).searchParams.get("token") ?? "";
  const a = Buffer.from(given);
  const b = Buffer.from(TOKEN);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

type BrevoResult = { status: number; body: unknown; raw: string };

async function brevoGet(path: string, apiKey: string): Promise<BrevoResult> {
  const response = await fetch(`${BREVO}${path}`, {
    headers: { accept: "application/json", "api-key": apiKey },
    signal: AbortSignal.timeout(20_000),
  });
  const raw = await response.text();
  let body: unknown = null;
  try {
    body = JSON.parse(raw);
  } catch {
    body = null;
  }
  return { status: response.status, body, raw };
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function day(offset: number): string {
  const date = new Date(Date.now() + offset * 86_400_000);
  return date.toISOString().slice(0, 10);
}

/**
 * Odkazy z šablony. Dotaz za "?" se zahazuje: tam by sedělo případné
 * jednorázové tokeny, a pro kontrolu cíle odkazu je zbytečný.
 */
function templateLinks(html: string): string[] {
  const found = [...html.matchAll(/href="([^"]+)"/g)].map((match) => match[1]);
  const clean = found
    .filter((href) => /^https?:/.test(href))
    .map((href) => href.split("?")[0])
    .filter((href) => !/unsubscribe|list-unsubscribe|\{\{/.test(href));
  return [...new Set(clean)].slice(0, 12);
}

export async function GET(request: Request) {
  if (!authorized(request)) return jsonResponse({ ok: false }, 404);

  const url = new URL(request.url);
  const step = url.searchParams.get("step") ?? "key";
  const config = readAlertConfig(process.env);
  const apiKey = process.env.BREVO_API_KEY?.trim();
  if (!apiKey) return jsonResponse({ ok: false, error: "brevo_api_key_missing" }, 200);

  // 1. Platnost klíče. Čtení účtu nezávisí na odesílateli ani na obsahu.
  if (step === "key") {
    const account = await brevoGet("/account", apiKey);
    const plan = asRecord(account.body);
    return jsonResponse(
      {
        ok: account.status === 200,
        status: account.status,
        reason: account.status === 200 ? "" : redact(account.raw),
        // Jen typ účtu, ať je vidět, že odpověď je opravdu od našeho účtu.
        planShape: Array.isArray(plan.plan) ? plan.plan.length : 0,
      },
      200,
    );
  }

  // 2. Upozornění na poruchu měření, přes stejnou funkci jako denní kontrola.
  if (step === "alert") {
    if (!config) return jsonResponse({ ok: false, error: "not_configured" }, 200);
    try {
      await sendBrevoAlert(
        {
          subject: "Fit bez času: testovací ověření upozornění",
          text: [
            "Tohle je testovací zpráva, žádná porucha měření.",
            "",
            "Ověřuje jen jedno: že upozornění má kudy odejít.",
            "",
            "Skutečné upozornění chodí nejvýš jednou denně z denní kontroly",
            "měření a nese jen počty, nikdy údaje zákaznic.",
          ].join("\n"),
        },
        config,
      );
    } catch (error) {
      return jsonResponse({ ok: false, error: error instanceof Error ? error.message : "unknown" }, 200);
    }
    return jsonResponse({ ok: true, recipient: mask(config.to), sender: mask(config.sender) }, 200);
  }

  // 3. Šablony kuchařek: existují a kam vede odkaz.
  if (step === "templates") {
    const templates = [];
    for (const magnetId of LEAD_MAGNET_IDS) {
      let templateId = 0;
      try {
        templateId = getMagnetTemplateId(magnetId);
      } catch {
        templates.push({ magnetId, templateId: 0, status: 0, error: "template_id_missing" });
        continue;
      }
      const result = await brevoGet(`/smtp/templates/${templateId}`, apiKey);
      const template = asRecord(result.body);
      const html = typeof template.htmlContent === "string" ? template.htmlContent : "";
      templates.push({
        magnetId,
        templateId,
        status: result.status,
        name: typeof template.name === "string" ? template.name.slice(0, 80) : "",
        subject: typeof template.subject === "string" ? template.subject.slice(0, 120) : "",
        active: template.isActive === true,
        sender: typeof asRecord(template.sender).email === "string" ? mask(String(asRecord(template.sender).email)) : "",
        links: templateLinks(html),
      });
    }
    return jsonResponse({ ok: templates.every((t) => t.status === 200), templates }, 200);
  }

  // 4. Souhrn odesílání za okno dnů. Jen počty, žádné adresy.
  if (step === "stats") {
    const days = Math.min(Math.max(Number(url.searchParams.get("days") ?? "90"), 1), 365);
    const result = await brevoGet(
      `/smtp/statistics/aggregatedReport?startDate=${day(-days)}&endDate=${day(0)}`,
      apiKey,
    );
    return jsonResponse(
      { ok: result.status === 200, status: result.status, days, report: result.body, reason: redact(result.raw) },
      200,
    );
  }

  // 5. Neúspěchy jednotlivě: datum, druh, šablona. Z adresy jen doména.
  if (step === "events") {
    const days = Math.min(Math.max(Number(url.searchParams.get("days") ?? "90"), 1), 365);
    // "delivered" je v seznamu schválně: datum posledního doručení řekne,
    // jestli odesílání nějakou dobu nešlo, což samotné počty neprozradí.
    const kinds = ["delivered", "hardBounces", "softBounces", "blocked", "invalid", "deferred", "error"];
    const perKind: Record<string, number> = {};
    const failures: { date: string; event: string; templateId: number; domain: string }[] = [];

    for (const kind of kinds) {
      const result = await brevoGet(
        `/smtp/statistics/events?limit=200&offset=0&startDate=${day(-days)}&endDate=${day(0)}&event=${kind}`,
        apiKey,
      );
      const events = asRecord(result.body).events;
      const list = Array.isArray(events) ? events : [];
      // Stav patří do odpovědi: nula z nedostupné cesty vypadá jako nula
      // z čistého účtu, a to je ten horší druh omylu.
      perKind[kind] = result.status === 200 ? list.length : -result.status;
      for (const entry of list.slice(0, 60)) {
        const record = asRecord(entry);
        failures.push({
          date: String(record.date ?? "").slice(0, 19),
          event: String(record.event ?? kind),
          templateId: Number(record.templateId ?? 0),
          domain: typeof record.email === "string" ? mask(record.email) : "[adresa]",
        });
      }
    }

    return jsonResponse({ ok: Object.values(perKind).every((n) => n >= 0), days, perKind, failures }, 200);
  }

  // 6. Skutečné doručení kuchařky. Jde přes veřejnou routu, takže se
  // projde i kontrola vstupu a omezení počtu, ne jen Brevo.
  if (step === "magnet") {
    const magnetId = url.searchParams.get("magnet") ?? "quick-meals";
    if (!isLeadMagnetId(magnetId)) return jsonResponse({ ok: false, error: "unknown_magnet" }, 200);

    const base = process.env.PURCHASE_ALERT_EMAIL?.trim();
    if (!base) return jsonResponse({ ok: false, error: "no_test_address" }, 200);
    const at = base.lastIndexOf("@");
    // Štítek za plus drží test mimo případný skutečný kontakt téže adresy.
    const email = `${base.slice(0, at)}+test-${magnetId}${base.slice(at)}`;

    const response = await fetch(`${url.origin}/api/lead-magnets/subscribe`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Testovaci odeslani", email, magnetId, consent: true }),
      signal: AbortSignal.timeout(25_000),
    });
    const raw = await response.text();

    return jsonResponse(
      { ok: response.status === 200, status: response.status, body: redact(raw), recipient: mask(email), magnetId },
      200,
    );
  }

  // 7. Denní rozpad. Den bez jediného požadavku při zapnuté blokaci IP
  // znamená, že se k Brevo nedostalo nic - a Brevo o tom nemá záznam.
  if (step === "daily") {
    const days = Math.min(Math.max(Number(url.searchParams.get("days") ?? "60"), 1), 365);
    const result = await brevoGet(
      `/smtp/statistics/reports?startDate=${day(-days)}&endDate=${day(0)}&limit=400`,
      apiKey,
    );
    const reports = asRecord(result.body).reports;
    const list = Array.isArray(reports) ? reports : [];
    const rows = list
      .map((entry) => asRecord(entry))
      .filter((entry) => Number(entry.requests ?? 0) > 0)
      .map((entry) => ({
        date: String(entry.date ?? ""),
        requests: Number(entry.requests ?? 0),
        delivered: Number(entry.delivered ?? 0),
        failed: Number(entry.hardBounces ?? 0) + Number(entry.softBounces ?? 0) + Number(entry.blocked ?? 0) + Number(entry.error ?? 0),
      }));
    return jsonResponse({ ok: result.status === 200, status: result.status, days, dnyWithTraffic: rows }, 200);
  }

  // 8. Doručení posledního dne jmenovitě, ať je vidět, že obě dnešní
  // zprávy opravdu dorazily. Z adresy jen doména.
  if (step === "recent") {
    const result = await brevoGet(
      `/smtp/statistics/events?limit=20&offset=0&startDate=${day(-1)}&endDate=${day(0)}&event=delivered`,
      apiKey,
    );
    const events = asRecord(result.body).events;
    const list = Array.isArray(events) ? events : [];
    return jsonResponse(
      {
        ok: result.status === 200,
        status: result.status,
        reason: result.status === 200 ? "" : redact(result.raw),
        delivered: list.map((entry) => {
          const record = asRecord(entry);
          return {
            date: String(record.date ?? "").slice(0, 19),
            subject: String(record.subject ?? "").slice(0, 70),
            domain: typeof record.email === "string" ? mask(record.email) : "[adresa]",
          };
        }),
      },
      200,
    );
  }

  // 9. Odkaz na PDF ze šablony. Čte se ze serveru, tedy bez přihlášení:
  // co projde tady, projde i kupující, která žádný Google účet nemá.
  if (step === "links") {
    const checks = [];
    for (const magnetId of LEAD_MAGNET_IDS) {
      let templateId = 0;
      try {
        templateId = getMagnetTemplateId(magnetId);
      } catch {
        checks.push({ magnetId, link: "", status: 0, error: "template_id_missing" });
        continue;
      }
      const template = await brevoGet(`/smtp/templates/${templateId}`, apiKey);
      const html = typeof asRecord(template.body).htmlContent === "string" ? String(asRecord(template.body).htmlContent) : "";
      const link = templateLinks(html).find((href) => /drive\.google|\.pdf/.test(href)) ?? "";
      if (!link) {
        checks.push({ magnetId, link: "", status: 0, error: "no_pdf_link" });
        continue;
      }
      let status = 0;
      let landing = "";
      try {
        const probe = await fetch(link, { redirect: "follow", signal: AbortSignal.timeout(20_000) });
        status = probe.status;
        landing = new URL(probe.url).host;
      } catch {
        status = -1;
      }
      checks.push({ magnetId, link, status, landing });
    }
    return jsonResponse({ ok: checks.every((c) => c.status === 200), checks }, 200);
  }

  return jsonResponse({ ok: false, error: "unknown_step" }, 200);
}
