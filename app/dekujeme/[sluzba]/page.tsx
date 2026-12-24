import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { OrderReturn } from "@/components/orders/OrderReturn";
import { OrderShell } from "@/components/orders/OrderShell";
import { ORDERABLE_PRODUCTS, findOrderableProduct } from "@/lib/orders/catalog";
import { SITE_NAME } from "@/lib/seo";

/**
 * Kam se kupující vrátí po objednání - pro všechny produkty naráz.
 *
 * K ČEMU TO JE
 * ------------
 * 1. Po platební bráně se nevrátí na cizí stránku, ale k nám.
 * 2. Dozví se, jak to s objednávkou stojí - podle stavu dokladu v API
 *    SimpleShopu, ne podle toho, že se vrátila z brány.
 * 3. Je to jediný okamžik, kdy se dá propojit prohlížeč (ví, odkud přišla
 *    a jaký dala souhlas) s konkrétním dokladem ve SimpleShopu (ví, co a
 *    za kolik koupila). Jak přesně, stojí v components/orders/OrderReturn.tsx.
 *
 * CO TU NENÍ
 * ----------
 * ŽÁDNÁ KONVERZE. Nic na téhle stránce nedokazuje, že platba proběhla: při
 * platbě převodem se na ni kupující dostane ještě před zaplacením a načíst
 * se dá i podruhé. `purchase` vykazuje jen webhook "po uhrazení", který si
 * stav dokladu ověří v API SimpleShopu.
 *
 * Taky tu nejsou žádné údaje z objednávky, které by se daly vytáhnout
 * zkoušením čísel v adrese: stav platby server prozradí jedině prohlížeči,
 * který doklad prokazatelně vlastní. Kdo přijde s cizím číslem, dostane
 * neutrální text a nedozví se ani, že takový doklad existuje.
 *
 * A nic na prodej. Je po objednávce; nabízet teď další produkt znamená
 * zpochybnit ten, který právě koupila.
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
    title: `Děkujeme | ${SITE_NAME}`,
    description: product ? `Potvrzení objednávky: ${product.name}.` : undefined,
    robots: { index: false, follow: false },
  };
}

export default async function ThankYouPage({ params }: { params: Promise<{ sluzba: string }> }) {
  const { sluzba } = await params;
  const product = findOrderableProduct(sluzba);
  if (!product) notFound();

  return (
    <OrderShell
      heading={product.thankYou.heading ?? "Děkujeme, objednávka je přijatá"}
      product={product.name}
      width="narrow"
      logoHref="/"
    >
      {/* Stav platby a spoj s dokladem. Nic z toho nemůže vykreslit server:
          v okamžiku renderu ještě není jasné, jestli prohlížeč ten doklad
          vlastní. */}
      <OrderReturn />

      {/* Co se bude dít dál. Věty jsou převzaté ze skutečného procesu té
          které služby - viz lib/orders/catalog.ts - ne vymyšlené, a žádná
          z nich neslibuje termín, který nemáme potvrzený. Odstavec pod čárou
          se vypisuje doslova; šablona k němu nepřidává ani slovo, jinak by se
          u služby, která si radu s hromadnou poštou nese ve svém textu,
          řekla dvakrát. */}
      <section className="mt-8 rounded-2xl border border-[var(--color-border-light)] bg-white p-6">
        <h2 className="text-lg font-extrabold tracking-tight text-[var(--color-text)]">Co bude dál</h2>
        <ol className="mt-4 space-y-4">
          {product.thankYou.nextSteps.map((step, index) => (
            <li key={step} className="flex gap-3">
              <span
                aria-hidden="true"
                className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--color-surface-muted)] text-sm font-black text-[var(--color-accent-purple)]"
              >
                {index + 1}
              </span>
              <span className="min-w-0 text-base leading-relaxed text-[var(--color-text-muted)]">{step}</span>
            </li>
          ))}
        </ol>
        {product.thankYou.emailNote ? (
          <p className="mt-5 border-t border-[var(--color-border-light)] pt-4 text-base leading-relaxed text-[var(--color-text-muted)]">
            {product.thankYou.emailNote}
          </p>
        ) : null}
      </section>

      <p className="mt-5 text-center text-base leading-relaxed text-[var(--color-text-muted)]">
        Kdyby cokoli nedorazilo nebo nesedělo, napiš nám na{" "}
        <a
          href="mailto:podpora@fitbezcasu.cz"
          className="font-semibold text-[var(--color-accent-purple)] underline underline-offset-4 transition hover:text-[var(--color-text)]"
        >
          podpora@fitbezcasu.cz
        </a>{" "}
        a dohledáme to.
      </p>

      <div className="mt-8 text-center">
        <Link
          href="/"
          className="inline-flex items-center justify-center rounded-full px-7 py-3 text-sm font-bold text-white transition hover:opacity-90"
          style={{ background: "var(--gradient-fittalir)" }}
        >
          Zpět na Fit bez času
        </Link>
      </div>
    </OrderShell>
  );
}
