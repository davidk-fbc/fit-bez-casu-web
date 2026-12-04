import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { OrderReturn } from "@/components/cookbooks/OrderReturn";
import { COOKBOOK_ORDER_PAGE } from "@/lib/cookbooks/order";
import { SITE_NAME } from "@/lib/seo";

/**
 * Kam se kupující vrátí po objednání kuchařky.
 *
 * K ČEMU TO JE
 * ------------
 * Tři věci, a všechny potřebují, aby ta stránka byla naše:
 *
 * 1. Kupující se po platební bráně nedostane na cizí stránku, ale zpátky
 *    na web, kde objednávala.
 * 2. Dozví se, jak to s její objednávkou stojí - a to podle stavu dokladu
 *    v API SimpleShopu, ne podle toho, že se vrátila z brány.
 * 3. Je to jediný okamžik, kdy se dá propojit prohlížeč (ten ví, odkud
 *    přišla a jaký dala souhlas) s konkrétním dokladem ve SimpleShopu (ten
 *    ví, co a za kolik si koupila). Bez toho by zaplacená objednávka
 *    nemohla v GA4 ukázat svou kampaň a do Mety by se nesměla poslat
 *    vůbec. Jak přesně, stojí v components/cookbooks/OrderReturn.tsx.
 *
 * CO TU NENÍ
 * ----------
 * Žádná konverze. Nic na téhle stránce nedokazuje, že platba proběhla:
 * při platbě převodem se na ni kupující dostane ještě před zaplacením a
 * načíst se dá i podruhé. Purchase vykazuje jen webhook "po uhrazení",
 * který si stav dokladu ověří v API SimpleShopu.
 *
 * Taky tu není odkaz na samotné PDF ani nic z objednávky, co by se dalo
 * zjistit zkoušením čísel v adrese. Kuchařku doručuje SimpleShop e-mailem
 * a tak to zůstane; tahle stránka o doručení jen informuje.
 *
 * A nic na prodej. Je po objednávce; nabízet jí teď další produkt znamená
 * zpochybnit ten, který právě koupila.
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

        {/* Nadpis mluví o OBJEDNÁVCE, ne o platbě: platí i tehdy, když
            kupující platí převodem a zaplaceno ještě není. O platbě se
            vyjadřuje jedině karta níž, a to až podle odpovědi serveru. */}
        <h1 className="mt-6 text-balance text-center text-3xl font-bold leading-[1.1] tracking-[-0.03em] text-[var(--color-text)] sm:mt-8 sm:text-4xl">
          Děkujeme, objednávka je přijatá
        </h1>
        <p className="mt-2 text-center text-lg font-semibold text-[var(--color-text-muted)] sm:text-xl">
          {COOKBOOK_ORDER_PAGE.product}
        </p>

        {/* Stav platby a spoj s dokladem. Nic z toho nemůže vykreslit
            server: v okamžiku renderu ještě není jasné, jestli prohlížeč
            ten doklad vlastní. */}
        <OrderReturn />

        <p className="mt-5 text-center text-sm leading-relaxed text-[var(--color-text-muted)]">
          Kdyby e-mail nikde nebyl, mrkni do hromadné pošty a do spamu. A kdyby ani tam ne, napiš nám -
          dohledáme to.
        </p>

        {/* Stejný patní odkazový pruh jako na objednávce, plus cesta zpátky
            na web: objednávka je za ní, takže už odsud někam vede. */}
        <div className="mt-12 border-t border-[var(--color-border-light)] pt-5 text-center text-xs leading-relaxed text-[var(--color-text-muted)]">
          <Link href="/" className="underline underline-offset-4 transition hover:text-[var(--color-text)]">
            Zpět na web
          </Link>
          <span aria-hidden="true" className="px-2">
            ·
          </span>
          <a
            href="https://fittalir.fitbezcasu.cz/obchodni-podminky"
            className="underline underline-offset-4 transition hover:text-[var(--color-text)]"
          >
            Obchodní podmínky
          </a>
          <span aria-hidden="true" className="px-2">
            ·
          </span>
          <a
            href="https://fittalir.fitbezcasu.cz/ochrana-osobnich-udaju"
            className="underline underline-offset-4 transition hover:text-[var(--color-text)]"
          >
            Ochrana osobních údajů
          </a>
        </div>
      </div>
    </main>
  );
}
