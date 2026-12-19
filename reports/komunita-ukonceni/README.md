# Ukončení propagace placené komunity Fit bez času

Stav k 19. 12. 2026 (aktualizováno po doběhnutí databázových úprav). Web už placenou komunitu (197 Kč/měsíc) nikde nenabízí.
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
| `03-clanek-podpora.sql` | Přepis článku `komunita-fit-bez-casu-jak-funguje` (4 bloky + metadata a slug). **Hotovo**, slug zatím ponechán. |
| `04-zmena-slugu.sql` | Zbývá jediné: změna adresy článku. Pořadí vůči nasazení je libovolné, viz níž. |

**Pozn. ke klíčům:** nadpis i odstavec nesou text v `content->>'text'`,
nikoli v `title`. Podmínky v obou skriptech jsou proti živým datům ověřené —
všech 23 sedí, takže žádný `update` neproběhne naprázdno.

## Hotovo

Databázové úpravy proběhly (`01` a `03`). Ověřeno čtením produkční databáze:
**0 bloků s mrtvou komunitní URL a 0 bloků se slovem „komunit"** z původních 22.

Dočasná náhrada komunitních CTA za běhu (`lib/blog/retired-community-cta.ts`)
tím ztratila smysl a je **smazaná** — neměla zůstat ležet jako mrtvý kód.

## Změna adresy článku

Zbývá spustit `04-zmena-slugu.sql`. Přesměrování je už nasazené v kódu jako
`lib/blog/renamed-articles.ts` a **leží nečinně**, dokud databáze drží starý
slug: článek se najde a na mapu se vůbec nedojde. Jakmile skript proběhne,
stará adresa propadne na přesměrování a odpoví **308** na novou.

Proto se na pořadí nemusí dávat pozor a neexistuje okno, ve kterém by byla
rozbitá jedna nebo druhá adresa. Staticky zapsané přesměrování
v `next.config.ts` by tohle neumělo — platí bezpodmínečně, takže nasazené
před změnou databáze by posílalo čtenářky funkčního článku na adresu, která
ještě neexistuje.

Hlídá to pět testů v `lib/blog/renamed-articles.test.ts`, mimo jiné že se
mapa čte až po neúspěšném dohledání a že jde o 308, ne 307.

## Co zůstává otevřené

1. **Spustit `04-zmena-slugu.sql`** — jediný zbývající krok.
2. Po něm ověřit, že stará adresa vrací 308 na novou (dělá se při závěrečné kontrole webu).
