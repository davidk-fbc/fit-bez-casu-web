"use client";

import { useEffect, useState } from "react";
import { SIMPLESHOP_ORDER_STORAGE_KEY } from "@/components/analytics/simpleshop-purchase-guard";
import { readDocumentId } from "@/lib/analytics/document-id-scrub";
import { CheckIcon, MailIcon } from "@/components/icons";

/**
 * Jediný spoj mezi prohlížečem kupující a dokladem ve SimpleShopu - a
 * jediné místo, kde se na děkovací stránce bere stav platby.
 *
 * KDE SE TU BERE
 * --------------
 * SimpleShop umí po objednání poslat kupující na vlastní stránku - u
 * produktu, záložka Ostatní, políčko "URL po objednání". Při online platbě
 * kartou se na ni dostane až po uhrazení. Do té adresy se dá vepsat ID
 * dokladu, takže se v tu chvíli poprvé a naposledy potkává to, co ví
 * prohlížeč (GA4 client_id, _fbp, souhlas - uložené už na objednávkové
 * stránce pod HttpOnly cookie), s tím, co ví SimpleShop (o který doklad jde).
 *
 * ÚDAJE Z OBJEDNÁVKY JSOU DŮKAZ, NE OZDOBA
 * ----------------------------------------
 * Zpráva, kterou SimpleShop pošle do stránky při vytvoření objednávky
 * (UUID, částka, měna), se posílá serveru spolu s ID dokladu. Bez ní se
 * doklad nepřihlásí: cookie sama dokazuje jen to, že tenhle prohlížeč má
 * vlastní nákupní proces, ne že mu patří zrovna tenhle doklad. Když zpráva
 * chybí (jiná záložka, zavřený prohlížeč), nespojí se nic a o platbě se
 * nic netvrdí.
 *
 * MLUVÍ JEN O PLATBĚ, NE O PRODUKTU
 * -----------------------------------
 * Do 19. 12. 2026 tu stálo "Kuchařku ti pošleme e-mailem" - natvrdo, protože
 * kuchařka byla jediný produkt. Jakmile šablonu převzal osobní rozbor
 * a 4týdenní podpora, slibovala tahle věta kuchařku i těm, kdo si koupili
 * něco úplně jiného. Co se komu doručuje, proto říká jedině sekce
 * "Co bude dál" na děkovací stránce, a ta to bere z lib/orders/catalog.ts.
 * Tady zůstal stav platby, který je pro všechny produkty týž.
 *
 * CO SE TU NEMĚŘÍ
 * ---------------
 * Žádný purchase. Tahle stránka se dá načíst znovu, dá se poslat známé a
 * dá se na ni dostat i při platbě převodem, kdy ještě nikdo nezaplatil.
 * Konverzi vykazuje výhradně webhook "po uhrazení", který si stav platby
 * ověří v API SimpleShopu - viz lib/purchases/webhook-handler.ts. Odpověď
 * téhle routy řídí jen to, co se kupující vypíše.
 *
 * STAV PLATBY SE NEHÁDÁ
 * ---------------------
 * Dokud server neodpoví, nestojí tu nic o platbě, a když odpoví, že
 * uhrazená není, řekne se to. "Platba je potvrzená" se vypíše jedině
 * tehdy, když to o tom dokladu tvrdí API SimpleShopu - ne proto, že se
 * kupující vrátila z platební brány. Z brány se vrací i ten, kdo platbu
 * nedokončil.
 *
 * Server stav platby prozradí jen prohlížeči, který doklad prokazatelně
 * vlastní (nese cookie nákupního procesu, ke kterému je doklad
 * přihlášený). Kdo přijde s cizím nebo vymyšleným číslem v adrese,
 * dostane neutrální text - viz lib/purchases/attribution-handler.ts.
 *
 * KDYŽ SE DOSAZENÍ NEPOVEDE
 * -------------------------
 * Pokud SimpleShop do adresy nic nedosadí, přijde doslovný `{id}`. To není
 * číslo dokladu, takže se nic nespojí a nic se nedohaduje podle času ani
 * podle částky: špatně přiřazená atribuce je horší než žádná.
 */

/** Jména parametrů, pod kterými se ID dokladu v adrese přijímá. */
const DOCUMENT_PARAMS = ["doklad", "id"] as const;
const DOCUMENT_ID_PATTERN = /^[0-9]{1,18}$/;

type OrderState = "checking" | "paid" | "awaiting_payment" | "unknown";

type ReportedOrder = { orderUuid: string | null; value: number | null; currency: string | null };

function readReportedOrder(): ReportedOrder {
  try {
    const raw = window.sessionStorage.getItem(SIMPLESHOP_ORDER_STORAGE_KEY);
    if (!raw) return { orderUuid: null, value: null, currency: null };
    const parsed = JSON.parse(raw) as { orderUuid?: unknown; value?: unknown; currency?: unknown };
    return {
      orderUuid: typeof parsed.orderUuid === "string" ? parsed.orderUuid : null,
      value: typeof parsed.value === "number" && Number.isFinite(parsed.value) ? parsed.value : null,
      currency: typeof parsed.currency === "string" ? parsed.currency : null,
    };
  } catch {
    return { orderUuid: null, value: null, currency: null };
  }
}

function forgetReportedOrder(): void {
  try {
    window.sessionStorage.removeItem(SIMPLESHOP_ORDER_STORAGE_KEY);
  } catch {
    /* privátní režim */
  }
}

/**
 * Spojí doklad s nákupním procesem a vrátí, co o platbě řekl server.
 *
 * Cokoli jiného než jednoznačné "uhrazeno" nebo "ještě ne" znamená
 * "nevíme" - a o platbě se pak nic netvrdí. Selhání sítě je taky "nevíme",
 * ne "nezaplaceno".
 */
async function linkOrderAndReadState(documentId: string): Promise<OrderState> {
  const reported = readReportedOrder();

  try {
    const response = await fetch("/api/checkout-attribution/order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      keepalive: true,
      body: JSON.stringify({
        document_id: documentId,
        order_uuid: reported.orderUuid,
        value: reported.value,
        currency: reported.currency,
      }),
    });

    const payload = (await response.json().catch(() => null)) as { ok?: unknown; state?: unknown } | null;

    // Zapomenout se smí teprve tehdy, když server spoj potvrdil. Je to
    // jediný důkaz, že tahle objednávka vznikla v tomhle prohlížeči - po
    // neúspěchu (vypadlá síť, doklad ještě není v jejich API) by se bez něj
    // už nespojilo nic.
    if (payload?.ok === true) forgetReportedOrder();

    if (payload?.state === "paid") return "paid";
    if (payload?.state === "awaiting_payment") return "awaiting_payment";
    return "unknown";
  } catch {
    return "unknown";
  }
}

export function OrderReturn() {
  const [state, setState] = useState<OrderState>("checking");

  useEffect(() => {
    let abandoned = false;

    // Číslo dokladu může být ještě v adrese, nebo už uklizené vedle ní:
    // DocumentIdScrub ho z adresy vyndává dřív, než ho uvidí měření, a
    // odkládá na `window` a do `sessionStorage`. Obě cesty vedou ke
    // stejné hodnotě a na zpracování objednávky se tím nic nemění.
    const documentId = readDocumentId(DOCUMENT_ID_PATTERN, DOCUMENT_PARAMS) ?? undefined;

    // Bez čísla dokladu není co spojovat ani o co se ptát; odpověď je
    // "nevíme" a je k dispozici hned.
    const resolved: Promise<OrderState> = documentId
      ? linkOrderAndReadState(documentId)
      : Promise.resolve("unknown");

    void resolved.then((next) => {
      if (!abandoned) setState(next);
    });

    return () => {
      abandoned = true;
    };
  }, []);

  if (state === "checking") {
    return (
      <div
        className="mt-7 rounded-2xl border border-[var(--color-border-light)] bg-[var(--color-surface)] p-5"
        role="status"
        aria-live="polite"
      >
        <p className="text-base leading-relaxed text-[var(--color-text-muted)]">Zjišťujeme stav platby…</p>
      </div>
    );
  }

  // ZELENÁ TU BÝVALA, A BÝT NEMÁ
  // -----------------------------
  // Do 20. 12. 2026 byl tenhle rámeček zelený (green-50/200/600/900).
  // Zelená ale není barva značky - ani Fit bez času, ani Fit Talíře - a na
  // objednávkové cestě je to jediná barevná plocha, kterou kupující uvidí,
  // takže ji vnímá jako barvu obchodu. Potvrzení teď nese značkový přechod
  // na kolečku s fajfkou; od stavu "čekáme na platbu" se liší právě jím
  // (tam je tmavé kolečko s obálkou), ne barvou pozadí.
  if (state === "paid") {
    return (
      <div
        className="mt-7 rounded-2xl border border-[var(--color-border-light)] bg-[var(--color-surface)] p-5"
        role="status"
        aria-live="polite"
      >
        <h2 className="flex items-center gap-2 text-lg font-bold text-[var(--color-text)]">
          <span
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white"
            style={{ background: "var(--gradient-fittalir)" }}
          >
            <CheckIcon className="h-3.5 w-3.5" />
          </span>
          Platba je potvrzená
        </h2>
        <p className="mt-2 text-base leading-relaxed text-[var(--color-text-muted)]">
          Objednávka je zaplacená. Co bude následovat, najdeš hned pod tímhle rámečkem.
        </p>
      </div>
    );
  }

  if (state === "awaiting_payment") {
    return (
      <div
        className="mt-7 rounded-2xl border border-[var(--color-border-light)] bg-[var(--color-surface)] p-5"
        role="status"
        aria-live="polite"
      >
        <h2 className="flex items-center gap-2 text-lg font-bold text-[var(--color-text)]">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--color-dark)] text-white">
            <MailIcon className="h-3.5 w-3.5" />
          </span>
          Platbu ještě čekáme
        </h2>
        <p className="mt-2 text-base leading-relaxed text-[var(--color-text-muted)]">
          Pokyny k platbě máš v e-mailu. U karty to bývá otázka chvilky, u převodu až po připsání na účet.
          Jakmile platba dorazí, pokračujeme krokem níž.
        </p>
      </div>
    );
  }

  return (
    <div
      className="mt-7 rounded-2xl border border-[var(--color-border-light)] bg-[var(--color-surface)] p-5"
      role="status"
      aria-live="polite"
    >
      <p className="text-base leading-relaxed text-[var(--color-text-muted)]">
        U platby kartou bývá potvrzení otázkou chvilky, u převodu až po připsání částky na účet. Co bude
        následovat, najdeš hned pod tímhle rámečkem.
      </p>
    </div>
  );
}
