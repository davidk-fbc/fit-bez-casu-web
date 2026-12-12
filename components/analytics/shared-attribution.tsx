"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { useConsent } from "@/components/consent/consent-provider";
import {
  deleteAttributionCookie,
  mergeAttribution,
  purgeByConsent,
  readAttributionCookie,
  readTouchFromLocation,
  resolveConsent,
  revocationSnapshot,
  writeAttributionCookie,
} from "@/lib/attribution/shared-cookie";
import { readConsentPreference } from "@/lib/consent/storage";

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
 *
 * Odvolání JEDNOHO účelu navíc vyčistí z cookie i to, co už v ní leží -
 * filtrovat jen příchozí zdroj by znamenalo, že uložená kampaň zůstane
 * ležet dál. S cookie jde taky čas rozhodnutí o souhlasu, podle kterého
 * aplikace pozná snapshot starší než odvolání.
 */
export function SharedAttribution() {
  const pathname = usePathname();
  const { status, analytics, marketing } = useConsent();

  useEffect(() => {
    if (status !== "decided") return;

    const ulozene = readAttributionCookie();

    // Souhlas z tohohle origin, zúžený novějším rozhodnutím ze sdílené
    // cookie. Odvolání v aplikaci se tak projeví i tady.
    const consent = resolveConsent(
      {
        analytics: analytics === "granted",
        marketing: marketing === "granted",
        decidedAt: readConsentPreference()?.updatedAt ?? null,
      },
      ulozene.consent,
    );

    if (!consent.analytics && !consent.marketing) {
      // SERVEROVÉ ODVOLÁNÍ JDE PRVNÍ. Trasa čte identifikátory z cookies
      // vlastního požadavku, a ty za chvíli zmizí - jak náhrobkem, tak
      // úklidem souhlasu. Po nich by už nebylo podle čeho spárovat.
      //
      // Náhrobek je pojistka, ne náhrada: když tahle trasa selže nebo
      // není nastavená, odvolání se do aplikace dostane při další
      // návštěvě. Odpověď se proto nečeká a chyba se nikam nehlásí -
      // zákaznice odvolala souhlas a víc po ní nikdo nechce.
      if (consent.decidedAt) {
        void fetch("/api/odvolani-mereni", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ decidedAt: consent.decidedAt }),
          keepalive: true,
        }).catch(() => undefined);
      }

      // NÁHROBEK, NE SMAZÁNÍ. Smazaná cookie je k nerozeznání od „nikdy
      // tu nebyla", takže by aplikace dál měřila podle svého vlastního,
      // staršího souhlasu. Bez času rozhodnutí se nedá nic doložit, a
      // tam je mazání jediné správné.
      if (consent.decidedAt) {
        writeAttributionCookie(revocationSnapshot(consent.decidedAt));
      } else {
        deleteAttributionCookie();
      }

      return;
    }

    const stored = purgeByConsent(ulozene, consent);
    const prichozi = readTouchFromLocation(window.location.href, document.referrer || null, new Date());

    writeAttributionCookie(mergeAttribution(stored, prichozi, consent));
  }, [pathname, status, analytics, marketing]);

  return null;
}
