import type { Metadata } from "next";
import Image from "next/image";
import { OrderReturn } from "@/components/cookbooks/OrderReturn";
import { COOKBOOK_ORDER_PAGE } from "@/lib/cookbooks/order";
import { SITE_NAME } from "@/lib/seo";

/**
 * Kam se kupující vrátí po objednání kuchařky.
 *
 * K ČEMU TO JE
 * ------------
 * Dvě věci, a obě potřebují, aby ta stránka byla naše:
 *
 * 1. Kupující se po platební bráně nedostane na cizí stránku, ale zpátky
 *    na web, kde objednávala.
 * 2. Je to jediný okamžik, kdy se dá propojit prohlížeč (ten ví, odkud
 *    přišla a jaký dala souhlas) s konkrétním dokladem ve SimpleShopu (ten
 *    ví, co a za kolik si koupila). Bez toho by zaplacená objednávka
 *    nemohla v GA4 ukázat svou kampaň a do Mety by se nesměla poslat vůbec.
 *    Jak přesně, stojí v components/cookbooks/OrderReturn.tsx.
 *
 * CO TU NENÍ
 * ----------
 * Žádná konverze. Nic na téhle stránce nedokazuje, že platba proběhla:
 * při platbě převodem se na ni kupující dostane ještě před zaplacením a
 * načíst se dá i podruhé. Purchase vykazuje jen webhook "po uhrazení",
 * který si stav dokladu ověří v API SimpleShopu.
 *
 * Taky tu není nic na prodej. Je po objednávce; nabízet jí teď další
 * produkt znamená zpochybnit ten, který právě koupila.
 */

export const metadata: Metadata = {
  title: `Děkujeme | ${SITE_NAME}`,
  // Stejně jako objednávka: tohle není stránka, na kterou má kdokoli
  // přijít z vyhledávání. Není ani v sitemapě (app/sitemap.ts vypisuje
  // adresy po jedné).
  robots: { index: false, follow: false },
};

export default function ChristmasCookbookThankYouPage() {
  return (
    <main className="flex-1 bg-[#fffaf4]">
      <div className="mx-auto w-full max-w-xl px-6 pb-16 pt-7 sm:px-8 sm:pt-10 sm:pb-20">
        {/* Tentýž znak jako na objednávce, aby bylo zřejmé, že je pořád u
            nás - a žádná navigace, protože tady se nic dalšího dělat
            nemusí. */}
        <div className="flex items-center justify-center gap-2.5">
          <span className="relative h-9 w-9 shrink-0 overflow-hidden rounded-full sm:h-10 sm:w-10">
            <Image src="/images/brand/logo-fbc.png" alt="" fill sizes="40px" className="object-contain" />
          </span>
          <span className="whitespace-nowrap text-xl font-extrabold tracking-tight text-[var(--color-text)] sm:text-2xl">
            {SITE_NAME}
          </span>
        </div>

        <h1 className="mt-6 text-balance text-center text-3xl font-bold leading-[1.1] tracking-[-0.03em] text-[var(--color-text)] sm:mt-8 sm:text-4xl">
          Děkujeme, objednávka je přijatá
        </h1>
        <p className="mt-3 text-center text-lg leading-relaxed text-[var(--color-text-muted)]">
          {COOKBOOK_ORDER_PAGE.product} ti přijde e-mailem, který jsi zadala v objednávce. U platby kartou to je
          otázka chvilky, u převodu až po připsání platby.
        </p>
        <p className="mt-5 text-center text-sm leading-relaxed text-[var(--color-text-muted)]">
          Kdyby e-mail nikde nebyl, mrkni do hromadné pošty a do spamu. A kdyby ani tam ne, napiš nám -
          dohledáme to.
        </p>

        {/* Nic nevykresluje: spojí tuhle návštěvu s dokladem, aby se
            zaplacená objednávka dala změřit. */}
        <OrderReturn />
      </div>
    </main>
  );
}
