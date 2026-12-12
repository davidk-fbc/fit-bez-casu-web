import { ATTRIBUTION_COOKIE_NAME, parseAttribution } from "@/lib/attribution/shared-cookie";

/**
 * Odvolání souhlasu se přenese do aplikace Fit Talíř HNED, ne až při
 * další návštěvě.
 *
 * PROČ TO NESTAČÍ NÁHROBKEM VE SDÍLENÉ COOKIE
 * -------------------------------------------
 * Náhrobek funguje, ale přečte ho až aplikace - tedy až se v ní
 * zákaznice objeví. Když se neobjeví, zůstane v její databázi starý
 * pozitivní souhlas a platba v 72hodinovém okně by se podle něj ještě
 * odeslala do GA4.
 *
 * CO SE POSÍLÁ
 * ------------
 * Jen identifikátory měření a čas rozhodnutí. Žádný e-mail, žádné
 * user id - tady se nezná ani jedno. Shodné `_fbp` na straně aplikace
 * znamená tentýž prohlížeč, který ten souhlas dal, a to je jediná
 * legitimní vazba na účet, kterou máme.
 *
 * IDENTIFIKÁTORY SE BEROU Z COOKIES POŽADAVKU, NE Z TĚLA
 * ------------------------------------------------------
 * Tělo nese jedině čas rozhodnutí. Kdyby šly identifikátory z těla, dal
 * by se tímhle odvolat souhlas komukoli, jehož `_fbp` útočník zná. Z
 * cookies vlastního požadavku jde odvolat jedině to, co ten prohlížeč
 * skutečně nese.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CIL_ENV = "FIT_TALIR_REVOCATION_URL";
const SECRET_ENV = "ATTRIBUTION_REVOCATION_SECRET";

function cookie(header: string | null, name: string): string | null {
  if (!header) return null;

  for (const cast of header.split(";")) {
    const index = cast.indexOf("=");
    if (index < 0) continue;
    if (cast.slice(0, index).trim() !== name) continue;

    try {
      const hodnota = decodeURIComponent(cast.slice(index + 1).trim());
      return hodnota.length > 0 && hodnota.length <= 256 ? hodnota : null;
    } catch {
      return null;
    }
  }

  return null;
}

/** `_ga` je `GA1.1.<a>.<b>` a client_id je `<a>.<b>`. */
function gaClientId(raw: string | null): string | null {
  if (!raw) return null;

  const casti = raw.split(".");
  if (casti.length < 4) return null;

  const id = `${casti[2]}.${casti[3]}`;
  return /^\d{1,20}\.\d{1,20}$/.test(id) ? id : null;
}

export async function POST(request: Request) {
  const cil = process.env[CIL_ENV]?.trim();
  const secret = process.env[SECRET_ENV]?.trim();

  // Dokud to není nastavené, odvolání dál funguje náhrobkem ve sdílené
  // cookie. Není to chyba, kterou by měla vidět zákaznice.
  if (!cil || !secret || secret.length < 32) {
    return Response.json({ ok: false, error: "not_configured" }, { status: 503 });
  }

  let decidedAt: string | null = null;

  try {
    const body = (await request.json()) as unknown;

    if (typeof body === "object" && body !== null) {
      const raw = (body as Record<string, unknown>).decidedAt;
      decidedAt = typeof raw === "string" && !Number.isNaN(Date.parse(raw)) ? raw : null;
    }
  } catch {
    decidedAt = null;
  }

  if (!decidedAt) {
    return Response.json({ ok: false, error: "missing_decided_at" }, { status: 400 });
  }

  // Čas rozhodnutí z prohlížeče se zastropuje. Rozhodnutí z budoucnosti
  // by na straně aplikace přebilo každé pozdější udělení souhlasu.
  const ted = Date.now();
  const rozhodnuto = new Date(Math.min(Date.parse(decidedAt), ted)).toISOString();

  const hlavicka = request.headers.get("cookie");
  const ulozene = parseAttribution(cookie(hlavicka, ATTRIBUTION_COOKIE_NAME));

  const payload = {
    decidedAt: rozhodnuto,
    // `_fbp`, `_fbc` a `_ga` ve sdílené cookie nejsou - ta nese zdroje a
    // click ID. Berou se tedy z cookies pixelu a GA4, které jsou na
    // `.fitbezcasu.cz` first-party, takže je server tohohle origin vidí.
    fbp: cookie(hlavicka, "_fbp"),
    fbc: cookie(hlavicka, "_fbc"),
    gaClientId: gaClientId(cookie(hlavicka, "_ga")),
    fbclid: ulozene.clickIds.fbclid ?? null,
    gclid: ulozene.clickIds.gclid ?? null,
  };

  if (!payload.fbp && !payload.fbc && !payload.gaClientId && !payload.fbclid && !payload.gclid) {
    // Není podle čeho spárovat. Náhrobek ve sdílené cookie zbývá jako
    // jediná cesta a je to pravdivý stav, ne chyba.
    return Response.json({ ok: true, matched: false });
  }

  try {
    const odpoved = await fetch(cil, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${secret}`,
      },
      body: JSON.stringify(payload),
      // Krátký strop: odvolání se nesmí zaseknout na čekání a prohlížeč
      // na odpověď nečeká.
      signal: AbortSignal.timeout(5_000),
    });

    return Response.json({ ok: odpoved.ok });
  } catch {
    // Aplikace odvolání dostane náhrobkem při další návštěvě. Tahle
    // cesta je zkratka, ne jediná pojistka.
    return Response.json({ ok: false, error: "upstream_unavailable" }, { status: 502 });
  }
}
