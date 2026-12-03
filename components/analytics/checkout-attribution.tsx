"use client";

import { useEffect, useRef, useState } from "react";
import { useConsent } from "@/components/consent/consent-provider";
import { collectCheckoutIdentifiers } from "@/lib/purchases/browser-identifiers";
import { GA4_MEASUREMENT_ID } from "@/lib/purchases/measurement-ids";

/**
 * Jediná chvíle, kdy se dá zachytit, odkud kupující přišla - a poslední,
 * kdy to ještě někdo ví.
 *
 * PROČ TO VŮBEC MUSÍ BÝT
 * ----------------------
 * Nákup se potvrzuje webhookem ze SimpleShopu, tedy na serveru, kde o
 * prohlížeči kupující nevíme nic: žádné GA4 client_id, žádné _fbp, žádné
 * UTM, a hlavně žádný stav souhlasu. Bez toho by purchase v GA4 vznikl jako
 * nákup bez zdroje a bez návaznosti na begin_checkout, a do Mety by nesměl
 * vůbec. Tahle komponenta pošle tyhle údaje na náš server ve chvíli, kdy
 * před kupující stojí objednávkový formulář; `app/api/checkout-attribution`
 * je uloží a vrátí HttpOnly cookie, kterou si pak návratová stránka spojí s
 * konkrétním dokladem.
 *
 * NIC SE TU NEVYMÝŠLÍ
 * -------------------
 * Čtou se jen cookies, které už v prohlížeči jsou (`_ga`, `_ga_…`, `_fbp`,
 * `_fbc`) a UTM z adresy. Když tam nic není - typicky protože souhlas není
 * dán, takže GA4 ani pixel žádnou cookie nezaložily - odejde prázdná
 * hodnota a konverze se později prostě neodešle. Vyrobené client_id nebo
 * vyrobené click ID by vypadalo jako data, a přitom by to byl šum.
 *
 * KDY SE TO POSÍLÁ
 * ----------------
 * Až jsou splněné tři věci: formulář se vykreslil, rozhodnutí o souhlasu je
 * známé, a od té chvíle uplynula krátká pauza - GA4 a pixel zakládají své
 * cookies až po `consent update`, takže poslat to hned by znamenalo poslat
 * prázdno. Když souhlas později změní, pošle se to znovu: platí poslední
 * rozhodnutí před objednáním.
 *
 * ŽÁDNÁ KONVERZE SE ODSUD NEODESÍLÁ. Tahle komponenta nepíše do dataLayeru,
 * nevolá pixel ani GA4 a o objednávce zatím nic neví - jen řekne serveru,
 * kdo se dívá na formulář.
 */

/** Zpráva, kterou formulář SimpleShopu pošle, až se opravdu vykreslí. */
const SERVICE_ORIGIN = "https://form.simpleshop.cz";
const FORM_RENDERED_ACTION = "SimpleShop-setHeight";

/**
 * Jak dlouho se po rozhodnutí o souhlasu čeká, než se cookies přečtou. GTM
 * zakládá `_ga` a `_fbp` v reakci na `consent update`, což je jiný tick než
 * náš re-render.
 */
const COOKIE_SETTLE_MS = 1500;

type CheckoutAttributionProps = {
  /** Klíč produktu z lib/purchases/products.ts. */
  productKey: string;
};

export function CheckoutAttribution({ productKey }: CheckoutAttributionProps) {
  const { status, analytics, marketing } = useConsent();
  const [formRendered, setFormRendered] = useState(false);
  /** Co se už poslalo, aby se totéž neposílalo při každém re-renderu. */
  const sent = useRef<string | null>(null);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== SERVICE_ORIGIN) return;
      const data = event.data as { action?: unknown } | null;
      if (!data || typeof data !== "object" || data.action !== FORM_RENDERED_ACTION) return;
      setFormRendered(true);
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  useEffect(() => {
    if (!formRendered) return;
    // "loading" i "unset" znamenají, že rozhodnutí neznáme. Bez rozhodnutí
    // se neukládá nic: nemáme co odeslat a nemáme to podle čeho poslat.
    if (status !== "decided") return;

    const signature = `${analytics}:${marketing}`;
    if (sent.current === signature) return;

    const timeoutId = window.setTimeout(() => {
      sent.current = signature;

      const identifiers = collectCheckoutIdentifiers({
        cookieHeader: document.cookie,
        search: window.location.search,
        referrer: document.referrer,
        pathname: window.location.pathname,
        measurementId: GA4_MEASUREMENT_ID,
        now: Date.now(),
      });

      void fetch("/api/checkout-attribution", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // Cookie z odpovědi musí dorazit, takže same-origin credentials.
        credentials: "same-origin",
        keepalive: true,
        body: JSON.stringify({
          product_key: productKey,
          ga_client_id: identifiers.gaClientId,
          ga_session_id: identifiers.gaSessionId,
          fbp: identifiers.fbp,
          fbc: identifiers.fbc,
          utm: {
            source: identifiers.utmSource,
            medium: identifiers.utmMedium,
            campaign: identifiers.utmCampaign,
            content: identifiers.utmContent,
            term: identifiers.utmTerm,
          },
          referrer: identifiers.referrer,
          landing_path: identifiers.landingPath,
          consent: { analytics: analytics === "granted", marketing: marketing === "granted" },
        }),
        // Selhání tohohle requestu nesmí nic rozbít: objednávka běží dál a
        // chybějící atribuce znamená jen neodeslanou konverzi.
      }).catch(() => undefined);
    }, COOKIE_SETTLE_MS);

    return () => window.clearTimeout(timeoutId);
  }, [analytics, formRendered, marketing, productKey, status]);

  return null;
}
