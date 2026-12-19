import Link from "next/link";
import { ConsentSettingsButton } from "@/components/consent/consent-settings-button";
import { CONTACT_PATH } from "@/lib/navigation";

/**
 * Patička objednávkových a děkovacích stránek.
 *
 * PROČ NE OBYČEJNÁ PATIČKA WEBU
 * -----------------------------
 * Ta nese loga sítí, propagaci Fit Talíře a tlačítko "Vyzkoušet zdarma".
 * Uprostřed rozepsané objednávky je to nabídka, jak od ní odejít. Tahle
 * patička nese jen to, co kupující může v tu chvíli opravdu potřebovat:
 * podmínky, pod kterými nakupuje, kam se obrátit, když se něco pokazí, a
 * možnost změnit si souhlas se sledováním - ta musí být dostupná na každé
 * stránce, i tady.
 *
 * Odkazy na podmínky vedou na fittalir.fitbezcasu.cz, protože tam právní
 * dokumenty žijí pro celou značku. Jinam nevedou proto, že by se to
 * nehodilo - jinde prostě nejsou.
 */
export function OrderFooter() {
  return (
    <div className="mt-12 border-t border-[var(--color-border-light)] pt-5">
      <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1.5 text-center text-xs leading-relaxed text-[var(--color-text-muted)]">
        <a
          href="https://fittalir.fitbezcasu.cz/obchodni-podminky"
          className="underline underline-offset-4 transition hover:text-[var(--color-text)]"
        >
          Obchodní podmínky
        </a>
        <span aria-hidden="true">·</span>
        <a
          href="https://fittalir.fitbezcasu.cz/ochrana-osobnich-udaju"
          className="underline underline-offset-4 transition hover:text-[var(--color-text)]"
        >
          Ochrana osobních údajů
        </a>
        <span aria-hidden="true">·</span>
        <ConsentSettingsButton className="underline underline-offset-4 transition hover:text-[var(--color-text)]">
          Nastavení cookies
        </ConsentSettingsButton>
        <span aria-hidden="true">·</span>
        <Link href={CONTACT_PATH} className="underline underline-offset-4 transition hover:text-[var(--color-text)]">
          Kontakt a podpora
        </Link>
      </div>
    </div>
  );
}
