import { timingSafeEqual } from "node:crypto";
import { jsonResponse } from "@/lib/http/subscribe-request";

/**
 * DOČASNÁ ROUTA. Dvě věci, pak se smaže: ověřit, že nová diagnostika
 * doručování opravdu zapisuje, a uklidit po sobě testovací kontakt.
 *
 * Adresa se nikdy nevrací ani neloguje - skládá se tady z
 * `PURCHASE_ALERT_EMAIL` a pevného štítku, takže ji nikdo zvenčí
 * nezadává a nikdo ji odsud nevyčte. Bez tokenu odpovídá 404.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TOKEN = "133988610b5f9226e5863ff8d7034b08";

function authorized(request: Request): boolean {
  const given = new URL(request.url).searchParams.get("token") ?? "";
  const a = Buffer.from(given);
  const b = Buffer.from(TOKEN);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/** Tatáž adresa jako při ověřování 8. 12., aby nevznikl druhý kontakt. */
function testEmail(): string | null {
  const base = process.env.PURCHASE_ALERT_EMAIL?.trim();
  if (!base) return null;
  const at = base.lastIndexOf("@");
  if (at < 0) return null;
  return `${base.slice(0, at)}+test-quick-meals${base.slice(at)}`;
}

export async function GET(request: Request) {
  if (!authorized(request)) return jsonResponse({ ok: false }, 404);

  const url = new URL(request.url);
  const step = url.searchParams.get("step") ?? "send";
  const email = testEmail();
  if (!email) return jsonResponse({ ok: false, error: "no_test_address" }, 200);

  if (step === "send") {
    const response = await fetch(`${url.origin}/api/lead-magnets/subscribe`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Testovaci odeslani", email, magnetId: "quick-meals", consent: true }),
      signal: AbortSignal.timeout(25_000),
    });
    return jsonResponse({ ok: response.status === 200, status: response.status }, 200);
  }

  if (step === "cleanup") {
    const brevoKey = process.env.BREVO_API_KEY?.trim();
    const systemeKey = process.env.SYSTEME_IO_API_KEY?.trim();
    const result: Record<string, number | string> = {};

    if (brevoKey) {
      try {
        const response = await fetch(`https://api.brevo.com/v3/contacts/${encodeURIComponent(email)}`, {
          method: "DELETE",
          headers: { accept: "application/json", "api-key": brevoKey },
          signal: AbortSignal.timeout(20_000),
        });
        result.brevo = response.status;
      } catch {
        result.brevo = "sit";
      }
    } else {
      result.brevo = "bez_klice";
    }

    if (systemeKey) {
      try {
        const found = await fetch(
          `https://api.systeme.io/api/contacts?email=${encodeURIComponent(email)}&limit=10`,
          { headers: { accept: "application/json", "X-API-Key": systemeKey }, signal: AbortSignal.timeout(20_000) },
        );
        const body = (await found.json()) as { items?: { id?: number; email?: string }[] };
        const match = (body.items ?? []).find((item) => item.email?.toLowerCase() === email.toLowerCase());
        if (!match?.id) {
          result.systeme = found.status === 200 ? "nenalezen" : found.status;
        } else {
          const removed = await fetch(`https://api.systeme.io/api/contacts/${match.id}`, {
            method: "DELETE",
            headers: { accept: "application/json", "X-API-Key": systemeKey },
            signal: AbortSignal.timeout(20_000),
          });
          result.systeme = removed.status;
        }
      } catch {
        result.systeme = "sit";
      }
    } else {
      result.systeme = "bez_klice";
    }

    return jsonResponse({ ok: true, ...result }, 200);
  }

  return jsonResponse({ ok: false, error: "unknown_step" }, 200);
}
