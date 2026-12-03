"use client";

import { useEffect } from "react";
import { SIMPLESHOP_ORDER_STORAGE_KEY } from "@/components/analytics/simpleshop-purchase-guard";

/**
 * Jediný spoj mezi prohlížečem kupující a dokladem ve SimpleShopu.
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
 * CO SE TU NEMĚŘÍ
 * ---------------
 * Žádný purchase. Tahle stránka se dá načíst znovu, dá se poslat známé a
 * dá se na ni dostat i při platbě převodem, kdy ještě nikdo nezaplatil.
 * Konverzi vykazuje výhradně webhook "po uhrazení", který si stav platby
 * ověří v API SimpleShopu - viz lib/purchases/webhook-handler.ts.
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

export function OrderReturn() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const documentId = DOCUMENT_PARAMS.map((name) => params.get(name)?.trim() ?? "").find((value) =>
      DOCUMENT_ID_PATTERN.test(value),
    );

    if (!documentId) return;

    const reported = readReportedOrder();

    void fetch("/api/checkout-attribution/order", {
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
    })
      .then(() => {
        // Spoj je hotový; údaje o objednávce už v úložišti nemají co dělat.
        try {
          window.sessionStorage.removeItem(SIMPLESHOP_ORDER_STORAGE_KEY);
        } catch {
          /* privátní režim */
        }
      })
      .catch(() => undefined);
  }, []);

  return null;
}
