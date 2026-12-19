# Ukončení propagace placené komunity Fit bez času

Stav k 19. 12. 2026. Web už placenou komunitu (197 Kč/měsíc) nikde nenabízí.
Obsah blogu uložený v Supabase je ale **jen pro čtení** z tohohle prostředí,
takže se rozdělil na dvě části: co šlo udělat v kódu, a co čeká na zápis do
databáze.

## Čím je zápis do databáze zablokovaný

V repozitáři i v admin aplikaci je jen *publishable* (anon) klíč. Ten na
obsah blogu nemá právo zápisu — ověřeno neškodnou sondou, která nezasáhla
žádný řádek:

```
PATCH /rest/v1/blog_article_blocks?id=eq.00000000-0000-0000-0000-000000000000
→ HTTP 401  {"code":"42501","message":"permission denied for table blog_article_blocks"}
```

`PURCHASE_SUPABASE_SERVICE_ROLE_KEY` patří jinému projektu (nákupy), ne blogu.
K dokončení je potřeba **secret/service-role klíč projektu blogu**, nebo
spustit přiložené SQL ručně v Supabase SQL Editoru.

## Co je v téhle složce

| Soubor | K čemu |
| --- | --- |
| `zaloha-bloku-komunita.json` | Záloha všech 22 bloků ve 14 publikovaných článcích, které komunitu zmiňují. Pořízená **před** jakoukoli úpravou. |
| `zaloha-clanek-komunita-jak-funguje.json` | Celý článek `komunita-fit-bez-casu-jak-funguje` včetně všech 20 bloků. |
| `01-obsah-blogu.sql` | 12 CTA bloků + 6 textových bloků. Idempotentní, podmíněné na dosavadní obsah. |
| `02-navrh-clanku-podpora.md` | Návrh přepsaného článku k odsouhlasení: co se mění, co zůstává a proč. |
| `03-clanek-podpora.sql` | Přepis článku `komunita-fit-bez-casu-jak-funguje` (4 bloky + metadata a slug). |

**Pozn. ke klíčům:** nadpis i odstavec nesou text v `content->>'text'`,
nikoli v `title`. Podmínky v obou skriptech jsou proti živým datům ověřené —
všech 23 sedí, takže žádný `update` neproběhne naprázdno.

## Co je hotové v kódu (nasazeno)

12 CTA bloků, které v databázi pořád odkazují na prodejní stránku komunity,
se **při vykreslení nahradí** produktem podle tématu článku —
`lib/blog/retired-community-cta.ts`. Nikdo tak nevidí odkaz na produkt, který
se neprodává, ani dřív než se databáze opraví.

Ta náhrada se **sama vyřadí**: je klíčovaná starou komunitní URL, takže jakmile
`01-obsah-blogu.sql` tyhle bloky přepíše, přestane se na ně vztahovat a článek
se vykreslí z vlastního obsahu. Po úspěšném spuštění SQL je možné soubor
`lib/blog/retired-community-cta.ts` i jeho napojení v `ArticleContent.tsx`
smazat.

## Co zůstává otevřené

1. **Spustit `01-obsah-blogu.sql`** (12 CTA + 6 textových bloků).
2. **Přepsat článek `komunita-fit-bez-casu-jak-funguje`** — návrh je
   v `02-navrh-clanku-podpora.md`, hotové SQL v `03-clanek-podpora.sql`.
   Z 20 bloků se mění jen čtyři (14, 17, 18, 19); zbytek je už dnes
   nadčasový a přepisovat ho by zahodilo SEO hodnotu článku.
   Mění-li se slug, musí ve **stejném** nasazení přibýt přesměrování
   v `next.config.ts`. Dřív ne — přesměrování nasazené před změnou slugu
   rozbije živý článek.
3. Po obojím smazat `lib/blog/retired-community-cta.ts` (viz výše).
