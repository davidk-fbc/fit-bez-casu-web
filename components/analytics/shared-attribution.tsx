"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { useConsent } from "@/components/consent/consent-provider";
import {
  deleteAttributionCookie,
  mergeAttribution,
  readAttributionCookie,
  readTouchFromLocation,
  writeAttributionCookie,
} from "@/lib/attribution/shared-cookie";

/**
 * Zapíše atribuci do sdílené cookie na `.fitbezcasu.cz`, aby ji viděla
 * i aplikace Fit Talíř na své subdoméně.
 *
 * PROČ TO NESTAČÍ DNEŠNÍM MECHANISMEM
 * -----------------------------------
 * `<LandingParams />` ukládá do `sessionStorage`. To je per-origin, takže
 * `fittalir.fitbezcasu.cz` se k tomu nedostane, a zavření prohlížeče to
 * smaže. Zákaznice, která si přijde koupit Fit Talíř za pět dní, by tedy
 * byla vedená jako přímá návštěva.
 *
 * CO SE TÍM NEMĚNÍ
 * ----------------
 * Nic. `<LandingParams />` zůstává a měření vánoční kuchařky i ostatních
 * produktů jde dál přes `lib/purchases/*` úplně stejně. Tahle komponenta
 * jen navíc zapíše cookie.
 *
 * SOUHLAS
 * -------
 * Kampaňové údaje s analytickým souhlasem, click ID s marketingovým.
 * Dokud kupující nerozhodne, nezapisuje se nic - cookie je uložení do
 * koncového zařízení, takže na ni platí totéž pravidlo. Odmítnutí i
 * odvolání ji smaže.
 */
export function SharedAttribution() {
  const pathname = usePathname();
  const { status, analytics, marketing } = useConsent();

  useEffect(() => {
    if (status !== "decided") return;

    const consent = { analytics: analytics === "granted", marketing: marketing === "granted" };

    if (!consent.analytics && !consent.marketing) {
      deleteAttributionCookie();

      return;
    }

    const stored = readAttributionCookie();
    const prichozi = readTouchFromLocation(window.location.href, document.referrer || null, new Date());

    writeAttributionCookie(mergeAttribution(stored, prichozi, consent));
  }, [pathname, status, analytics, marketing]);

  return null;
}
