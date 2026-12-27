# Objednávky od 7. 12. 2026 — hledání chybějícího nákupu

Otázka zní: **existuje skutečná uhrazená objednávka produktu Fit bez času po
7. 12. 2026, která chybí v evidenci webhooků nebo v měření konverzí?**

**Odpověď: nenašel jsem žádnou.** S jednou výhradou, která je v oddílu 5
a nejde ji zavřít ničím, co mám po ruce.

## 1. Co se vlastně porovnává

O jednom nákupu vznikají **dvě nezávislé evidence**, každá svým webhookem:

| Evidence | Tabulka | Které produkty |
| --- | --- | --- |
| **Měření konverzí** (web) | `conversion_events` | všechny **čtyři** |
| **Doručení služby** (administrace) | `integration_webhook_events` | jen **tři** služby |

Produkty Fit bez času jsou čtyři, nic jiného do těchhle evidencí nepatří:

| Produkt | ID ve SimpleShopu | Cena | Do administrace |
| --- | --- | --- | --- |
| Vánoční kuchařka | 164538 | **197 Kč** | **ne** — není to služba |
| Osobní rozbor jídelníčku | 153110 | **490 Kč** | ano |
| 4týdenní e-mailová konzultace | 153111 | **990 Kč** | ano |
| Obnovení 4týdenní podpory | 153112 | **990 Kč** | ano |

Dvě věci, které by jinak vypadaly jako nález a nejsou:

* **Kuchařka chybí v evidenci webhooků vždycky.** Do administrace se vědomě
  neposílá — není z čeho zakládat zakázku. Správná evidence je u ní jedině
  měření.
* **Objednávky Hravária se neobjeví nikde.** Jsou to jiné produkty a
  webhooky Fit bez času se jich netýkají.

## 2. Co ukazuje SimpleShop (screenshoty z 27. 12. 2026)

Řada dokladů je **souvislá od 420260031 do 420260046**, bez jediné mezery.
V seznamu tedy nic nechybí ani nebylo smazáno.

Od 7. 12. včetně je v něm **16 objednávek a 7 testovacích dokladů**:

| Doklad | Částka | Vystaveno | Uhrazeno | Co to je |
| --- | --- | --- | --- | --- |
| 420260032 | **197 Kč** | 07. 12. | ano | **Fit bez času — kuchařka** |
| 420260033 | 247 Kč | 08. 12. | ano | cizí cena → Hravárium |
| 420260034 | 177 Kč | 09. 12. | ano | majitelův vlastní nákup |
| 420260035 | 99 Kč | 10. 12. | ano | majitelův vlastní nákup |
| 420260036 | 247 Kč | 11. 12. | ano | cizí cena → Hravárium |
| 420260037 | 177 Kč | 12. 12. | ano | majitelův vlastní nákup |
| 420260038 | 217 Kč | 15. 12. | ano | cizí cena → Hravárium |
| 420260039 | 99 Kč | 17. 12. | ano | majitelův vlastní nákup |
| 420260040 | 247 Kč | 17. 12. | **ne — splatnost dnes** | cizí cena → Hravárium |
| 420260041 | 217 Kč | 20. 12. | ano | cizí cena → Hravárium |
| 420260042 | 247 Kč | 21. 12. | ano | cizí cena → Hravárium |
| 420260043 | 247 Kč | 21. 12. | ano | cizí cena → Hravárium |
| 420260044 | 497 Kč | 21. 12. | ano | cizí cena → Hravárium |
| 420260045 | 217 Kč | 23. 12. | ano | cizí cena → Hravárium |
| 420260046 | 247 Kč | 25. 12. | ano | cizí cena → Hravárium |

**Po 7. 12. se neobjevila ani jedna částka Fit bez času** — žádných 197, 490
ani 990 Kč mimo testovací doklady. Prodej kuchařky skončil 7. 12.

Testovací doklady v tomtéž období:

| Doklad | Částka | Datum | Série |
| --- | --- | --- | --- |
| TEST00001 | 490 Kč | 20. 12. | test obnovy z 19. 12. |
| TEST00003 | 990 Kč | 21. 12. | test obnovy z 19. 12. |
| TEST00005 | 990 Kč | 22. 12. | test obnovy z 19. 12. |
| TEST00007 | 990 Kč | 22. 12. | test obnovy z 19. 12. |
| TEST00009 | 990 Kč | 27. 12. | závěrečný audit |
| TEST00011 | 990 Kč | 27. 12. | závěrečný audit |
| TEST00013 | 990 Kč | 27. 12. | závěrečný audit |

## 3. Co drží administrace

Stránka integrace vypisuje **15 událostí za celou dobu**, od 7. 12. je jich
sedm — a sedí **kus po kuse na sedm testovacích dokladů** výše:

| Událost | Produkt | Doklad | Stav |
| --- | --- | --- | --- |
| 20. 12. 23:44 | 153110 | TEST00001 | Dokončeno, 1 pokus |
| 21. 12. 23:05 | 153111 | TEST00003 | Dokončeno, 1 pokus |
| 22. 12. 12:52 | 153111 | TEST00005 | Dokončeno, 1 pokus |
| 22. 12. 14:18 | 153112 | TEST00007 | Dokončeno, 1 pokus |
| 27. 12. 18:54 | 153112 | TEST00009 | **Ignorováno** (pojistka) |
| 27. 12. 19:24 | 153111 | TEST00011 | Dokončeno, 1 pokus |
| 27. 12. 19:51 | 153112 | TEST00013 | Dokončeno, 1 pokus |

Párování TEST00001/3/5/7 na doklady není dohad — stojí černé na bílém
v předchozí sérii reportů (`reports/objednavkovy-system-2026-12-19/`), která
každý z nich vede pod jeho interním číslem i úklidem po něm.

**Žádná zákaznická objednávka služby po 7. 12. neexistuje.** Všech sedm
událostí v tom období jsou naše vlastní testy.

> **Oprava dřívějšího tvrzení.** Dokumenty 18 a 24 mluvily o „zákaznické
> obnově z 22. 12.". Byl to **TEST00007**, tedy testovací objednávka z
> prosincové série, ne nákup zákaznice. Opraveno.

## 4. Závěr

| Otázka | Odpověď |
| --- | --- |
| Skutečná uhrazená objednávka Fit bez času po 7. 12. | **jediná: 420260032, kuchařka, 197 Kč, 7. 12.** |
| Chybí v měření konverzí? | **ne** — je to nákup N9 z oddílu 4.2 reportu 02, doručený do GA4 i Mety (`sent` / `sent`) |
| Chybí v evidenci webhooků? | **ne, a chybět tam má** — kuchařka není služba a do administrace se neposílá |
| Chybí nějaká služba? | **ne** — po 7. 12. si žádnou zákaznice nekoupila |
| Objednávky Hravária | 10 uhrazených a 1 neuhrazená; do evidencí Fit bez času nepatří |
| Majitelovy vlastní nákupy | 4 (99 a 177 Kč); také mimo produkty Fit bez času |
| Testovací doklady | 7, všechny dohledané v administraci |

## 5. Výhrada, kterou nejde zavřít z databáze

Rozdělení výše stojí na **částkách**, protože seznam prodejů produkt
nezobrazuje. Částka ale není totéž co produkt, a existuje jeden mechanismus,
který by nákup Fit bez času uměl schovat:

Webhook měření **odmítne doklad, jehož částka nesedí na očekávanou cenu**
(`verify-payment.ts`, `value_mismatch`, tolerance 1 haléř) a do
`conversion_events` nezapíše **nic**. Kdyby se tedy kuchařka někdy prodala
za jinou cenu — sleva, balíček, změna ceníku — byla by v tomhle seznamu
k nerozeznání od Hravária a zároveň by chyběla v měření.

U služeb to riziko není: administrace má na částku vlastní kontrolu a doklad,
který jí neprojde, skončí jako **chybová událost** — a žádná taková tam není.

**Zavře to jediná věc: sloupec s produktem.** Buď ho přidat do seznamu
Prodeje (ozubené kolo vpravo), nebo exportovat prodeje od 7. 12. s produktem.
Pak se u každé z těch jedenácti „cizích" objednávek uvidí přímo, že je
Hravária.
