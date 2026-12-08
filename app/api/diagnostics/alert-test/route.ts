import { timingSafeEqual } from "node:crypto";
import { jsonResponse } from "@/lib/http/subscribe-request";
import { readAlertConfig, sendBrevoAlert } from "@/lib/purchases/health";

/**
 * DOČASNÁ ROUTA. Pošle jeden testovací e-mail přes Brevo, aby se ověřilo,
 * že `PURCHASE_ALERT_SENDER` je adresa, ze které Brevo opravdu smí
 * odesílat. Po ověření se celý soubor smaže - stejně jako dřív
 * `api/diagnostics/order-uuid`.
 *
 * CO TOHLE NEDĚLÁ
 * ---------------
 * Nevytváří objednávku ani konverzi, nic nezapisuje do databáze a nijak
 * nesahá na měření. Jen složí pevný text a dá ho Brevu.
 *
 * Bez správného tokenu odpovídá 404, aby se nedalo ani zjistit, že
 * existuje. Token nic cenného neodemyká: umožňuje poslat jednu neměnnou
 * zprávu na adresu, která je nastavená v produkčním prostředí. Adresy ani
 * klíč se do odpovědi nedostanou.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TOKEN = "c94931d3fd2038d795ed94a5c9c13ad8";

/** Z chybové odpovědi pustí dál jen popis. Adresy ani klíče ne. */
function redact(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w.-]+/g, "[adresa]")
    .replace(/x(?:keysib|smtpsib)-\S+/g, "[klic]")
    .slice(0, 160);
}

function authorized(request: Request): boolean {
  const given = new URL(request.url).searchParams.get("token") ?? "";
  const a = Buffer.from(given);
  const b = Buffer.from(TOKEN);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function GET(request: Request) {
  if (!authorized(request)) return jsonResponse({ ok: false }, 404);

  const missing = [
    ["BREVO_API_KEY", process.env.BREVO_API_KEY],
    ["PURCHASE_ALERT_EMAIL", process.env.PURCHASE_ALERT_EMAIL],
    ["PURCHASE_ALERT_SENDER", process.env.PURCHASE_ALERT_SENDER],
  ]
    .filter(([, value]) => !(typeof value === "string" && value.trim().length > 0))
    .map(([name]) => name);

  const config = readAlertConfig(process.env);
  if (!config) return jsonResponse({ ok: false, error: "not_configured", missing }, 200);

  try {
    await sendBrevoAlert(
      {
        subject: "Fit bez času: testovací ověření upozornění",
        text: [
          "Tohle je testovací zpráva, žádná porucha měření.",
          "",
          "Ověřuje jen jedno: že adresa v PURCHASE_ALERT_SENDER je odesílatel,",
          "kterého Brevo zná, a že upozornění má kudy odejít.",
          "",
          "Skutečné upozornění chodí nejvýš jednou denně z denní kontroly",
          "měření a nese jen počty, nikdy údaje zákaznic.",
        ].join("\n"),
      },
      config,
    );
  } catch (error) {
    // Jen kód chyby od Brevo, nic z konfigurace.
    const code = error instanceof Error ? error.message : "unknown";

    // Rozliší vadný klíč od vadného odesílatele. `GET /v3/account` nic
    // neposílá a nezávisí na odesílateli: když projde, klíč je v pořádku
    // a problém je v adrese.
    //
    // Důvod odmítnutí rozhoduje o tom, co dělat dál: "Key not found" je
    // vadný klíč, "not verified" nebo "IP not authorized" je naopak klíč
    // v pořádku a jen nepotvrzená IP adresa. Proto se vrací i text, ale
    // propuštěný přes `redact`: žádná adresa ani klíč.
    let account = "neoveren";
    let reason = "";
    try {
      const probe = await fetch("https://api.brevo.com/v3/account", {
        headers: { accept: "application/json", "api-key": config.apiKey },
        signal: AbortSignal.timeout(15_000),
      });
      account = String(probe.status);
      if (!probe.ok) reason = redact(await probe.text());
    } catch {
      account = "sit";
    }

    return jsonResponse({ ok: false, error: code, account, reason, missing }, 200);
  }

  return jsonResponse({ ok: true, missing }, 200);
}
