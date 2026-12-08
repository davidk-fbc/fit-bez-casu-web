"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SIMPLESHOP_ORDER_EVENT } from "@/components/analytics/simpleshop-purchase-guard";
import { useConsent } from "@/components/consent/consent-provider";
import { collectCheckoutIdentifiers } from "@/lib/purchases/browser-identifiers";
import { readRememberedLandingParams } from "@/lib/purchases/landing-params";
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
 * `_fbc`), UTM z adresy a `fbclid`, se kterým kupující na web přišla. Když
 * tam nic není, odejde prázdná hodnota a konverze se později prostě
 * neodešle. Vyrobené client_id nebo vyrobené click ID by vypadalo jako
 * data, a přitom by to byl šum.
 *
 * PROČ SE TO POSÍLÁ OPAKOVANĚ
 * ---------------------------
 * Dřív se čekalo pevných 1,5 s po rozhodnutí o souhlasu a cookies se
 * přečetly jednou. U vracející se návštěvnice to vyšlo, u nové ne: GA4 i
 * pixel se po `consent update` teprve stahují a zakládají své cookies o
 * několik vteřin později. Doklad 13525438 tak skončil s procesem, ve kterém
 * nebyl ani jeden identifikátor - GA4 Purchase se neodeslal vůbec a Meta
 * dostala konverzi bez `fbp` i bez click ID.
 *
 * Proto se teď snímek pořizuje opakovaně a posílá se vždy, když se objeví
 * něco nového. Server podle cookie pozná, že jde o tentýž nákupní proces, a
 * jen ho doplní - nový nezakládá a platné hodnoty nepřepisuje. Poslední
 * snímek odchází ve chvíli objednání, kdy jsou cookies prokazatelně
 * založené; k tomu slouží `SIMPLESHOP_ORDER_EVENT` od pojistky.
 *
 * POSLEDNÍ SNÍMEK NESE I ČÍSLO OBJEDNÁVKY
 * ---------------------------------------
 * Ve chvíli objednání přijde od SimpleShopu UUID právě vzniklé objednávky.
 * Jde na server spolu s posledním snímkem, takže se spojení dokladu s
 * nákupním procesem přestává opírat o to, jestli se kupující vrátí na
 * děkovací stránku. Server ho uloží jen k procesu, který už existuje, a
 * jen tehdy, když tam ještě žádné není.
 *
 * ŽÁDNÁ KONVERZE SE ODSUD NEODESÍLÁ. Tahle komponenta nepíše do dataLayeru,
 * nevolá pixel ani GA4 a o zaplacení nic neví - jen řekne serveru, kdo se
 * dívá na formulář a která objednávka z toho vzešla. Že je zaplacená,
 * rozhoduje výhradně webhook po uhrazení.
 */

/** Zpráva, kterou formulář SimpleShopu pošle, až se opravdu vykreslí. */
const SERVICE_ORIGIN = "https://form.simpleshop.cz";
const FORM_RENDERED_ACTION = "SimpleShop-setHeight";

const ENDPOINT = "/api/checkout-attribution";

/**
 * Jak často se cookies přečtou znovu a jak dlouho to má smysl zkoušet.
 *
 * Je to levné: čtení `document.cookie` a porovnání řetězce. Na server se
 * jde jen tehdy, když se snímek od posledního odeslání opravdu změnil.
 */
const POLL_INTERVAL_MS = 400;
const POLL_TIMEOUT_MS = 30_000;

type CheckoutAttributionProps = {
  /** Klíč produktu z lib/purchases/products.ts. */
  productKey: string;
};

export function CheckoutAttribution({ productKey }: CheckoutAttributionProps) {
  const { status, analytics, marketing } = useConsent();
  const [formRendered, setFormRendered] = useState(false);

  /** Co se naposledy podařilo odeslat. Stejný snímek se neposílá dvakrát. */
  const lastSent = useRef<string | null>(null);
  /** Dokud první požadavek nedoběhne, nemáme cookie - a bez ní by druhý založil druhý proces. */
  const inFlight = useRef(false);
  /**
   * Čas pro `_fbc` složené z `fbclid`. Musí být stálý: kdyby se bral
   * aktuální, měl by každý snímek jinou hodnotu a posílalo by se pořád
   * dokola to samé jako "něco nového". Nastaví se až při prvním snímku,
   * tedy v efektu - ne při renderu.
   */
  const fbcTimestamp = useRef<number | null>(null);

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

  const buildPayload = useCallback(() => {
    fbcTimestamp.current ??= Date.now();

    const identifiers = collectCheckoutIdentifiers({
      cookieHeader: document.cookie,
      search: window.location.search,
      referrer: document.referrer,
      pathname: window.location.pathname,
      measurementId: GA4_MEASUREMENT_ID,
      now: fbcTimestamp.current,
      landing: readRememberedLandingParams(marketing === "granted" ? "granted" : "denied"),
    });

    return {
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
    };
  }, [analytics, marketing, productKey]);

  // Průběžné doplňování, dokud se identifikátory neobjeví.
  useEffect(() => {
    if (!formRendered) return;
    // "loading" i "unset" znamenají, že rozhodnutí neznáme. Bez rozhodnutí
    // se neukládá nic: nemáme co odeslat a nemáme to podle čeho poslat.
    if (status !== "decided") return;

    let stopped = false;
    const startedAt = Date.now();

    const send = async () => {
      if (stopped || inFlight.current) return;

      const payload = buildPayload();
      const signature = JSON.stringify(payload);
      if (signature === lastSent.current) return;

      inFlight.current = true;
      try {
        await fetch(ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          // Cookie z odpovědi musí dorazit, takže same-origin credentials.
          credentials: "same-origin",
          body: signature,
        });
        // Teprve teď je cookie v prohlížeči a další snímek půjde jako
        // doplnění, ne jako nový proces.
        lastSent.current = signature;
      } catch {
        // Selhání tohohle requestu nesmí nic rozbít: objednávka běží dál a
        // chybějící atribuce znamená jen neodeslanou konverzi. Zkusí se to
        // při dalším tiknutí znovu.
      } finally {
        inFlight.current = false;
      }
    };

    void send();

    const intervalId = window.setInterval(() => {
      if (Date.now() - startedAt > POLL_TIMEOUT_MS) {
        window.clearInterval(intervalId);
        return;
      }
      void send();
    }, POLL_INTERVAL_MS);

    return () => {
      stopped = true;
      window.clearInterval(intervalId);
    };
  }, [buildPayload, formRendered, status]);

  // Poslední snímek ve chvíli objednání, než okno odejde na platební bránu.
  useEffect(() => {
    if (status !== "decided") return;

    const handleOrder = (event: Event) => {
      // Co SimpleShop poslal při vytvoření objednávky. Posílá se serveru,
      // protože je to jediný okamžik, kdy prohlížeč ví, která objednávka
      // právě vznikla - a server si to pak udrží i tehdy, když se
      // kupující na náš web nikdy nevrátí.
      const detail = (event as CustomEvent<Record<string, unknown> | null>).detail ?? null;
      const order =
        detail && typeof detail.orderUuid === "string"
          ? {
              uuid: detail.orderUuid,
              value: typeof detail.value === "number" && Number.isFinite(detail.value) ? detail.value : null,
              currency: typeof detail.currency === "string" ? detail.currency : null,
            }
          : null;

      // Do `lastSent` jde snímek bez objednávky: průběžné doplňování ji
      // neposílá, a kdyby ji tam našlo, posílalo by se zbytečně znovu.
      lastSent.current = JSON.stringify(buildPayload());
      const signature = JSON.stringify({ ...buildPayload(), order });

      // `sendBeacon` je jediný způsob, jak tohle spolehlivě doručit:
      // prohlížeč ho dokončí i poté, co stránka odejde na bránu. Běžný
      // `fetch` by se v té chvíli zrušil.
      try {
        if (typeof navigator.sendBeacon === "function") {
          const blob = new Blob([signature], { type: "application/json" });
          if (navigator.sendBeacon(ENDPOINT, blob)) return;
        }
      } catch {
        /* beacon odmítnut: zkusíme to ještě fetchem */
      }

      void fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        keepalive: true,
        body: signature,
      }).catch(() => undefined);
    };

    window.addEventListener(SIMPLESHOP_ORDER_EVENT, handleOrder);
    return () => window.removeEventListener(SIMPLESHOP_ORDER_EVENT, handleOrder);
  }, [buildPayload, status]);

  return null;
}
