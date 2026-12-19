import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CheckoutAttribution } from "@/components/analytics/checkout-attribution";
import { OrderShell } from "@/components/orders/OrderShell";
import { SimpleShopForm } from "@/components/orders/SimpleShopForm";
import {
  ORDERABLE_PRODUCTS,
  beginCheckoutFor,
  findOrderableProduct,
  simpleShopFormUrl,
} from "@/lib/orders/catalog";
import { SITE_NAME } from "@/lib/seo";

/**
 * Kde se objednává - pro všechny produkty naráz.
 *
 * Tahle jedna routa nahradila tři kopie téže stránky. Nový produkt se
 * přidá do lib/orders/catalog.ts a adresa vznikne sama; nedá se zapomenout
 * na noindex ani na patičku, protože obojí je tady.
 *
 * CO SE MĚŘÍ
 * ----------
 * Jediná událost: `begin_checkout`, a to až když se formulář SimpleShopu
 * opravdu vykreslí - ne při otevření stránky, protože formulář, který se
 * nenačetl, není začatá objednávka. Přímý příchod se počítá stejně jako
 * proklik z prodejní stránky; rozezná je `cta_click`, který jednomu
 * předchází a druhému ne.
 *
 * Žádný `purchase`. Otevřený formulář není nákup a o tom, co kupující
 * opravdu koupila, rozhoduje webhook po uhrazení.
 */

export const dynamicParams = false;

export function generateStaticParams() {
  return ORDERABLE_PRODUCTS.map((product) => ({ sluzba: product.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ sluzba: string }>;
}): Promise<Metadata> {
  const { sluzba } = await params;
  const product = findOrderableProduct(sluzba);
  return {
    title: `Dokonči objednávku | ${SITE_NAME}`,
    description: product ? `Dokončení objednávky: ${product.name}.` : undefined,
    // Objednávka nemá ve vyhledávání co dělat: je to krok nákupu, ne
    // stránka, na kterou má kdokoli přijít zvenčí. Z sitemapy je taky venku
    // (app/sitemap.ts vypisuje adresy po jedné), ale robots.txt ji
    // neblokuje - zablokovaná stránka je stránka, jejíž noindex nikdo
    // nepřečte.
    robots: { index: false, follow: false },
  };
}

export default async function OrderPage({ params }: { params: Promise<{ sluzba: string }> }) {
  const { sluzba } = await params;
  const product = findOrderableProduct(sluzba);
  if (!product) notFound();

  return (
    <OrderShell heading="Dokonči objednávku" product={product.name} note={product.orderNote}>
      {/* Odsud dolů je to formulář SimpleShopu. Dáme mu místo a odstup od
          nadpisu a uvnitř nestylujeme nic. */}
      <div className="mt-7 sm:mt-9">
        <SimpleShopForm
          formKey={product.formKey}
          fallbackUrl={simpleShopFormUrl(product)}
          beginCheckout={beginCheckoutFor(product)}
        />
      </div>

      {/* Nic nevykresluje a nic neměří. Jen řekne našemu serveru, kdo se
          dívá na formulář - GA4 client_id, _fbp, UTM a stav souhlasu -
          protože až webhook o zaplacení přijde, nebude to vědět nikdo. */}
      <CheckoutAttribution productKey={product.productKey} />
    </OrderShell>
  );
}
