"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { useConsent } from "@/components/consent/consent-provider";
import { rememberLandingParams, type MarketingConsent } from "@/lib/purchases/landing-params";

/**
 * Zapamatuje si, s čím kupující na web přišla, aby to bylo k dispozici ještě
 * na objednávce.
 *
 * Reklama posílá lidi na prodejní stránku, ne na objednávkový formulář.
 * `fbclid` a UTM jsou tedy v adrese jen na vstupu; o dvě kliknutí dál, kde
 * se pořizuje snímek atribuce, už po nich není památky. Proto visí tahle
 * komponenta v layoutu - na každé stránce, hned při načtení.
 *
 * Běží i při přechodu na jinou stránku, protože layout se mezi stránkami
 * neodpojuje a `useEffect` bez tohohle vazebního klíče by se podruhé
 * nespustil.
 *
 * Nic neodesílá. Do `sessionStorage` uloží UTM; `fbclid` tam zapíše teprve
 * tehdy, když je udělený marketingový souhlas. Jestli UTM smí do úložiště
 * ještě před rozhodnutím, je otevřený bod - podrobnosti i zdůvodnění
 * souhlasu jsou v `lib/purchases/landing-params.ts`.
 *
 * Efekt visí i na stavu souhlasu, ne jen na adrese. Bez toho by nový
 * proklik z reklamy po odmítnutí zůstal v úložišti ležet: závislost na
 * `pathname` by ho uložila a změna souhlasu, která ho má odklidit, by už
 * nepřišla.
 */
export function LandingParams() {
  const pathname = usePathname();
  const { status, marketing } = useConsent();

  // "loading" i "unset" znamenají, že kupující ještě nerozhodla. Není to
  // odmítnutí: click ID se zatím nesmí uložit, ale ani zahodit.
  const consent: MarketingConsent =
    status !== "decided" ? "unknown" : marketing === "granted" ? "granted" : "denied";

  useEffect(() => {
    rememberLandingParams(window.location.search, consent);
  }, [consent, pathname]);

  return null;
}
