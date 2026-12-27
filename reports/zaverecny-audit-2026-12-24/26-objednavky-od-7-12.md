# Objednávky od 7. 12. 2026 — hledání chybějícího nákupu

Otázka zní: **existuje skutečná uhrazená objednávka produktu Fit bez času po
7. 12. 2026, která chybí v evidenci webhooků nebo v měření konverzí?**

## 1. Co se vlastně porovnává

O jednom nákupu vznikají **dvě nezávislé evidence**, každá svým webhookem:

| Evidence | Tabulka | Které produkty |
| --- | --- | --- |
| **Měření konverzí** (web) | `conversion_events` | všechny **čtyři** |
| **Doručení služby** (administrace) | `integration_webhook_events` | jen **tři** služby |

Obě leží v tomtéž projektu Supabase, takže se dají porovnat jedním dotazem.

Produkty Fit bez času jsou čtyři, nic jiného do těchhle evidencí nepatří:

| Produkt | ID ve SimpleShopu | Cena | Do administrace |
| --- | --- | --- | --- |
| Vánoční kuchařka | 164538 | 197 Kč | **ne** — není to služba |
| Osobní rozbor jídelníčku | 153110 | 490 Kč | ano |
| 4týdenní e-mailová konzultace | 153111 | 990 Kč | ano |
| Obnovení 4týdenní podpory | 153112 | 990 Kč | ano |

**Objednávky Hravária se v žádné z tabulek neobjeví.** Jsou to jiné produkty
a webhooky Fit bez času se jich netýkají; jejich nepřítomnost tedy není
nález, jen doklad, že se evidence nemíchají.

A pozor na jeden snadný omyl: **kuchařka chybí v evidenci webhooků vždycky**,
protože se do administrace vědomě neposílá — není z čeho zakládat zakázku.
U ní je správná evidence jedině měření.

## 2. Co drží administrace (odečteno 27. 12. 2026)

Stránka integrace vypisuje **15 událostí za celou dobu**. Od 7. 12. jsou
mezi nimi **čtyři skutečné zákaznické objednávky** a tři naše testovací:

| # | Kdy | Produkt | Služba | Stav |
| --- | --- | --- | --- | --- |
| Z1 | 20. 12. 23:44 | 153110 | Osobní rozbor jídelníčku | Dokončeno, 1 pokus |
| Z2 | 21. 12. 23:05 | 153111 | 4týdenní konzultace | Dokončeno, 1 pokus |
| Z3 | 22. 12. 12:52 | 153111 | 4týdenní konzultace | Dokončeno, 1 pokus |
| Z4 | 22. 12. 14:18 | 153112 | Obnovení podpory | Dokončeno, 1 pokus |
| T1 | 27. 12. 18:54 | 153112 | Obnovení podpory | **Ignorováno** (pojistka) |
| T2 | 27. 12. 19:24 | 153111 | 4týdenní konzultace | Dokončeno, 1 pokus |
| T3 | 27. 12. 19:51 | 153112 | Obnovení podpory | Dokončeno, 1 pokus |

Zbylých osm událostí je z 1. 8. a 23. 9. 2026, tedy mimo zkoumané období.

Čísla dokladů tady nejsou schválně — platí pravidlo o anonymizaci z 25,
oddílu I. V CSV z dotazu níž je uvidíš.

**Žádná z těch čtyř zákaznických objednávek neskončila chybou** a žádná
nepotřebovala druhý pokus. Pokud tedy nějaký nákup chybí, nechybí proto, že
by se zpracování nepovedlo — chyběl by rovnou celý webhook.

## 3. Co zbývá dotáhnout

Administrace sama otázku nezodpoví. Potřebuju k ní dvě věci:

1. **Výpis měření** — `sql-etapa-8/06-objednavky-od-7-12-jeden-dotaz.sql`.
   Jeden dotaz, jedna tabulka, jedno CSV. Spojí obě evidence přes číslo
   dokladu a ke každému nákupu dá verdikt:

   | Verdikt | Co znamená |
   | --- | --- |
   | `OK` | nákup je v obou evidencích |
   | `OK (mimo administraci)` | kuchařka — do administrace nepatří |
   | `POZOR: chybí v evidenci webhooků` | služba se změřila, ale administrace o ní neví |
   | `POZOR: chybí v měření` | služba doručená, ale konverze nikde |

   Dotaz je ověřený na skutečném PostgreSQL proti světu, kde oba druhy
   chybění schválně nastaly — oba verdikty se rozsvítily.

2. **Seznam objednávek ze SimpleShopu.** Tenhle krok nejde obejít: nákup,
   který nedorazil **ani do jedné** evidence, se z databáze poznat nedá.
   Vidí ho jedině SimpleShop.

   Potřebuju u každé **zaplacené** objednávky od 7. 12.: datum a čas úhrady,
   produkt (název nebo ID), číslo objednávky, číslo dokladu, částku a zda je
   testovací.

## 4. Stav

Výsledek zatím **není**: přiložené screenshoty v předaném zadání nedorazily,
došel jen text. Až budou, doplní se sem tabulka všech tří evidencí vedle sebe
a závěr. Do té doby je zodpovězena jen část otázky — ta, na kterou stačí
administrace: **mezi čtyřmi zákaznickými objednávkami od 7. 12. žádná
neselhala**.
