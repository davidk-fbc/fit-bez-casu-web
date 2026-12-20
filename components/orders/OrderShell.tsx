import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { OrderFooter } from "@/components/orders/OrderFooter";
import { SITE_NAME } from "@/lib/seo";

/**
 * Společné rozložení objednávkové i děkovací stránky.
 *
 * CO TU ZÁMĚRNĚ NENÍ
 * ------------------
 * Hlavní navigace, patička webu, jiné produkty a druhé objednávkové
 * tlačítko. Prodávalo se předtím; odsud má kupující před sebou jedinou
 * věc. Menu by jí nabídlo cestu z rozepsané objednávky pryč, a to je přesně
 * ten okamžik, kdy se objednávky nedokončují.
 *
 * ZNAČKA ANO, ODKAZ NE
 * --------------------
 * Logo a název nahoře tu jsou proto, že formulář uvnitř je cizí - bez nich
 * stránka vypadá jako něčí jiná. Na objednávce ale logo není odkaz:
 * vedlo by pryč. Na děkovací stránce odkaz je, protože objednávka je za ní.
 *
 * ŠÍŘKA
 * -----
 * max-w-2xl na objednávce (formulář potřebuje místo) a max-w-xl na
 * poděkování (jen text). Obojí je užší než zbytek webu - čím míň je na
 * stránce vidět, tím líp je vidět, co se po ní chce.
 */
export function OrderShell({
  heading,
  product,
  note,
  width = "wide",
  logoHref,
  children,
}: {
  heading: string;
  product: string;
  note?: string;
  width?: "wide" | "narrow";
  /** Když je zadané, je značka nahoře odkaz. Na objednávce nikdy. */
  logoHref?: string;
  children: ReactNode;
}) {
  const brand = (
    <>
      <span className="relative h-9 w-9 shrink-0 overflow-hidden rounded-full sm:h-10 sm:w-10">
        <Image src="/images/brand/logo-fbc.png" alt="" fill sizes="40px" className="object-contain" />
      </span>
      <span className="whitespace-nowrap text-xl font-extrabold tracking-tight text-[var(--color-text)] sm:text-2xl">
        {SITE_NAME}
      </span>
    </>
  );

  return (
    /* POZADÍ
       -------
       #f6f6fb není zvolený odstín, ale odečtený: je to vypočtená
       background-color prvku <main> na produkční objednávce Fit Talíře
       (fittalir.fitbezcasu.cz/objednavka/app-rocne, rgb(246, 246, 251),
       20. 12. 2026). Objednávka a poděkování jsou jediné dvě stránky
       tohohle webu, které mají vypadat jako pokračování Fit Talíře -
       kupující na nich přechází z jedné značky do druhé. Krémová #fffaf4,
       která tu stála do 20. 12., patří prodejním stránkám kuchařek; tam
       zůstává. */
    <main className="flex-1 bg-[#f6f6fb]">
      <div
        className={`mx-auto w-full ${width === "wide" ? "max-w-2xl" : "max-w-xl"} px-6 pb-16 pt-7 sm:px-8 sm:pt-10 sm:pb-20`}
      >
        {logoHref ? (
          <Link href={logoHref} className="flex items-center justify-center gap-2.5 transition hover:opacity-80">
            {brand}
          </Link>
        ) : (
          <div className="flex items-center justify-center gap-2.5">{brand}</div>
        )}

        {/* Menší než hero prodejní stránky. Nic se tu neprodává, takže
            nadpis jen říká, kde kupující je. */}
        <h1 className="mt-6 text-balance text-center text-3xl font-bold leading-[1.1] tracking-[-0.03em] text-[var(--color-text)] sm:mt-8 sm:text-4xl">
          {heading}
        </h1>
        <p className="mt-2 text-center text-lg font-semibold text-[var(--color-text-muted)] sm:text-xl">{product}</p>
        {note ? (
          <p className="mx-auto mt-3 max-w-lg text-center text-sm leading-relaxed text-[var(--color-text-muted)]">
            {note}
          </p>
        ) : null}

        {children}

        <OrderFooter />
      </div>
    </main>
  );
}
