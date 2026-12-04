"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { useConsent } from "@/components/consent/consent-provider";
import { forgetLandingFbclid, rememberLandingParams } from "@/lib/purchases/landing-params";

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
 * Nic neodesílá. Jen uloží do `sessionStorage`, co je v adrese - a jakmile
 * je jasné, že marketingový souhlas není, smaže odtud click ID. Podrobnosti
 * i zdůvodnění souhlasu jsou v `lib/purchases/landing-params.ts`.
 */
export function LandingParams() {
  const pathname = usePathname();
  const { status, marketing } = useConsent();

  useEffect(() => {
    rememberLandingParams(window.location.search);
  }, [pathname]);

  useEffect(() => {
    if (status !== "decided") return;
    if (marketing === "granted") return;
    forgetLandingFbclid();
  }, [marketing, status]);

  return null;
}
