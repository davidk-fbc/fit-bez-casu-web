// Serverová trasa, která přenese odvolání souhlasu do aplikace Fit Talíř
// hned, místo až při další návštěvě.
//
// CO SE TU HLÍDÁ
//   Identifikátory se berou JEN z cookies vlastního požadavku. Kdyby
//   šly z těla, dal by se touhle trasou odvolat souhlas komukoli, jehož
//   `_fbp` útočník zná.
import assert from "node:assert/strict";
import { test } from "node:test";

const PUVODNI = { ...process.env };

async function routa() {
  // Modul se načítá znovu pro každý test, aby se chytlo nastavení
  // prostředí - trasa ho čte při zpracování požadavku.
  const mod = await import(`@/app/api/odvolani-mereni/route?${Math.random()}`);
  return mod as { POST: (request: Request) => Promise<Response> };
}

function pozadavek(body: unknown, cookie?: string): Request {
  return new Request("https://web.fitbezcasu.cz/api/odvolani-mereni", {
    method: "POST",
    headers: cookie
      ? { "content-type": "application/json", cookie }
      : { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

test.afterEach(() => {
  process.env = { ...PUVODNI };
});

test("bez nastavení je trasa zavřená a nic se nikam neposílá", async () => {
  delete process.env.FIT_TALIR_REVOCATION_URL;
  delete process.env.ATTRIBUTION_REVOCATION_SECRET;

  const { POST } = await routa();
  const odpoved = await POST(pozadavek({ decidedAt: new Date().toISOString() }));

  assert.equal(odpoved.status, 503);
});

test("bez času rozhodnutí se neodvolává nic", async () => {
  process.env.FIT_TALIR_REVOCATION_URL = "https://fittalir.fitbezcasu.cz/api/mereni-konverzi/odvolani-souhlasu";
  process.env.ATTRIBUTION_REVOCATION_SECRET = "x".repeat(40);

  const { POST } = await routa();
  const odpoved = await POST(pozadavek({}));

  assert.equal(odpoved.status, 400);
});

test("identifikátor z TĚLA se ignoruje - jde jedině o cookies požadavku", async () => {
  process.env.FIT_TALIR_REVOCATION_URL = "https://fittalir.fitbezcasu.cz/api/mereni-konverzi/odvolani-souhlasu";
  process.env.ATTRIBUTION_REVOCATION_SECRET = "x".repeat(40);

  const { POST } = await routa();
  const odpoved = await POST(
    pozadavek({ decidedAt: new Date().toISOString(), fbp: "fb.1.1700000000.cizi-zakaznice" }),
  );

  // Žádná cookie, takže není podle čeho spárovat - a cizí `_fbp` z těla
  // trasa nepoužije.
  assert.equal(odpoved.status, 200);
  assert.deepEqual(await odpoved.json(), { ok: true, matched: false });
});

test("z cookies se vezme _fbp, _fbc i client_id z _ga, a čas se zastropuje na teď", async () => {
  process.env.FIT_TALIR_REVOCATION_URL = "https://fittalir.fitbezcasu.cz/api/mereni-konverzi/odvolani-souhlasu";
  process.env.ATTRIBUTION_REVOCATION_SECRET = "x".repeat(40);

  let odeslano: Record<string, unknown> | null = null;
  let hlavicka: string | null = null;
  const puvodniFetch = globalThis.fetch;

  globalThis.fetch = (async (_url: string, init?: RequestInit) => {
    odeslano = JSON.parse(String(init?.body));
    hlavicka = new Headers(init?.headers).get("authorization");
    return new Response("{}", { status: 200 });
  }) as typeof fetch;

  try {
    const { POST } = await routa();
    const odpoved = await POST(
      pozadavek(
        { decidedAt: "2099-01-01T00:00:00.000Z" },
        "_fbp=fb.1.1700000000.123; _fbc=fb.1.1700000000.IwAR0x; _ga=GA1.1.1234567890.1700000000",
      ),
    );

    assert.equal(odpoved.status, 200);
    assert.equal(odeslano!.fbp, "fb.1.1700000000.123");
    assert.equal(odeslano!.fbc, "fb.1.1700000000.IwAR0x");
    assert.equal(odeslano!.gaClientId, "1234567890.1700000000");
    assert.ok(Date.parse(String(odeslano!.decidedAt)) <= Date.now(), "čas z budoucnosti by přebil každé pozdější udělení");
    assert.equal(hlavicka, `Bearer ${"x".repeat(40)}`);
  } finally {
    globalThis.fetch = puvodniFetch;
  }
});
