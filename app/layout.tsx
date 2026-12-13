import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { GoogleTagManager } from "@next/third-parties/google";
import { ConsentMode } from "@/components/analytics/consent-mode";
import { LandingParams } from "@/components/analytics/landing-params";
import { SharedAttribution } from "@/components/analytics/shared-attribution";
import { SimpleShopPurchaseGuard } from "@/components/analytics/simpleshop-purchase-guard";
import { DocumentIdScrub } from "@/components/analytics/document-id-scrub";
import { CtaTracking } from "@/components/analytics/cta-tracking";
import { ConsentProvider } from "@/components/consent/consent-provider";
import { ConsentBanner } from "@/components/consent/consent-banner";
import { ConsentSettingsDialog } from "@/components/consent/consent-settings-dialog";
import { JsonLd } from "@/components/JsonLd";
import { DEFAULT_OG_IMAGE, SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/seo";
import { getOrganizationSchema, getWebSiteSchema } from "@/lib/structured-data";
import "./globals.css";

// Read once at module scope - NEXT_PUBLIC_* vars are inlined at build time
// anyway, so this doesn't add a runtime env lookup per render. GTM only
// renders when the variable is actually set (e.g. missing in local/preview
// environments that don't define it), never with a hardcoded fallback ID.
// GA4/Meta Pixel/Clarity are meant to be configured entirely inside this
// GTM container going forward, not loaded directly by app code - see
// components/analytics/consent-mode.tsx for the Consent Mode v2 default/
// update bridge that runs ahead of it.
const GTM_ID = process.env.NEXT_PUBLIC_GTM_ID;

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: SITE_NAME,
  description: SITE_DESCRIPTION,
  openGraph: {
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
    siteName: SITE_NAME,
    locale: "cs_CZ",
    type: "website",
    images: [DEFAULT_OG_IMAGE],
  },
  // Every route segment below inherits this as-is unless it defines its own
  // `twitter` object (none currently do except blog articles) - see
  // lib/seo.ts's DEFAULT_OG_IMAGE comment and the audit notes in this repo's
  // SEO report for why this only needs to be declared once here.
  twitter: {
    card: "summary_large_image",
    images: [DEFAULT_OG_IMAGE],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="cs"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      {/* Před GTM i před skriptem SimpleShopu: zastavuje Purchase, který
          si SimpleShop posílá už při vytvoření objednávky, tedy před
          platbou. Proč to nejde řešit až na objednávkové stránce, stojí v
          components/analytics/simpleshop-purchase-guard.tsx. */}
      <SimpleShopPurchaseGuard />
      {/* Taky před GTM: vyndá číslo dokladu z adresy děkovací stránky dřív,
          než ho kontejner stihne přečíst do `page_location`. Viz
          components/analytics/document-id-scrub.tsx. */}
      <DocumentIdScrub />
      {GTM_ID && <GoogleTagManager gtmId={GTM_ID} />}
      <body className="flex min-h-full flex-col font-sans">
        {/* Rendered once here (not per-page) so Organization/WebSite never
            duplicate - every page-level schema below references these two
            by @id instead of redeclaring them. */}
        <JsonLd data={[getOrganizationSchema(), getWebSiteSchema()]} />
        <ConsentProvider>
          {children}
          {/* Drží fbclid a UTM ze vstupní stránky, kde jediné jsou v adrese,
              až k objednávce, kde se pořizuje snímek atribuce. */}
          <LandingParams />
          <SharedAttribution />
          <ConsentMode />
          <CtaTracking />
          <ConsentBanner />
          <ConsentSettingsDialog />
        </ConsentProvider>
      </body>
    </html>
  );
}
