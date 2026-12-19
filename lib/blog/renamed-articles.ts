/**
 * Články, kterým se změnil slug: starý -> nový.
 *
 * Tohle je přesměrování, které NELZE nasadit ve špatnou chvíli.
 *
 * Dokud má databáze starý slug, `getArticleBySlug` článek najde a tahle mapa
 * se vůbec nepoužije - leží tu nečinně. Ve chvíli, kdy se slug v databázi
 * změní, stará adresa přestane dohledávat článek, propadne sem a odpoví 308
 * na novou. Kód tedy může jít na produkci PŘED změnou v databázi a neexistuje
 * okno, ve kterém by byla rozbitá jedna nebo druhá adresa.
 *
 * Staticky zapsané přesměrování v `next.config.ts` tohle neumí: platí
 * bezpodmínečně, takže nasazené před změnou databáze by posílalo čtenářky
 * funkčního článku na adresu, která ještě neexistuje - a nasazené po ní by
 * zase nechalo starou adresu chvíli vracet 404.
 *
 * Záznam tu může zůstat natrvalo. Je to jediná paměť o tom, že adresa kdysi
 * vypadala jinak, a odkazy zvenčí na starou adresu nezmizí.
 */
export const RENAMED_ARTICLE_SLUGS: Record<string, string> = {
  // Článek o placené komunitě přepsaný na nadčasový text o významu podpory
  // při změně životního stylu (prosinec 2026).
  "komunita-fit-bez-casu-jak-funguje": "podpora-pri-zmene-zivotniho-stylu",
};

/** Nová adresa článku, pokud se tahle přejmenovala. Jinak null. */
export function renamedArticleSlug(slug: string): string | null {
  return RENAMED_ARTICLE_SLUGS[slug] ?? null;
}
