"use client";

import Script from "next/script";
import { SCRUB_SCRIPT } from "@/lib/analytics/document-id-scrub";

/**
 * Jen zavedení skriptu. Co dělá a proč, stojí v
 * lib/analytics/document-id-scrub.ts - tam je i samotný skript, aby se dal
 * spustit v testu bez Nextu.
 */
export function DocumentIdScrub() {
  return (
    <Script
      id="fbc-document-id-scrub"
      strategy="beforeInteractive"
      dangerouslySetInnerHTML={{ __html: SCRUB_SCRIPT }}
    />
  );
}
