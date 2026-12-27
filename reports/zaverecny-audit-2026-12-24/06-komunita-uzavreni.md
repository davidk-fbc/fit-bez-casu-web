# Ukončení Komunity Fit bez času — závěrečná kontrola

**Datum kontroly:** 24. 12. 2026, 23:00–23:30
**Deaktivaci provedl:** majitel ručně v Systeme.io (trychtýř, oba e-maily, předplatné)
**Režim kontroly:** pouze čtení. Nic jsem neměnil; pokus o zápis e-mailu č. 19 skončil
bez zásahu (viz oddíl 6) a e-mail zůstal bajt po bajtu v původním stavu.

---

## 1. Nedostupnost prodejní a děkovací stránky — ✅

| Adresa | Před | Po deaktivaci |
|---|---|---|
| `www.fitbezcasu.cz/komunita-fit-bez-casu` | objednávková stránka, HTTP 200 | **„Neaktivní stránka / Inactive Page"**, 55 077 B |
| `www.fitbezcasu.cz/dekujeme-komunita` | děkovací stránka, HTTP 200 | **totéž, bajt po bajtu shodné** (`cmp` bez rozdílu) |

Celý viditelný text obou adres je dnes:

> Neaktivní stránka · Inactive Page · Please contact the website owner if you think
> this is a mistake.

**HTTP kód je dál 200, ne 404.** Je to chování Systeme.io, ne chyba nastavení, a nevadí:
náhradní stránka nese `<meta name="robots" content="noindex">`, takže ji vyhledávače
nebudou držet v indexu.

**Sitemapa trychtýře Komunity vrací 404** (`/sitemaps/funnel/7447417/sitemap.xml`),
zatímco sitemapy obou kurzů dál vracejí 200. To je nezávislé potvrzení, že trychtýř
z veřejné části webu zmizel.

## 2. Nemožnost vytvořit novou objednávku — ✅

| Kontrola | Výsledek |
|---|---|
| Objednávkový formulář na stránce | **žádný** — nula výskytů `payment[`, `simpleshop`, „objednat", „koupit" i řetězce `197` |
| Obsah stránky | jen náhradní „Neaktivní stránka"; původní obsah se nenačítá vůbec |
| Trychtýř v seznamu | ze seznamu **Aktivní** zmizel; filtr aktivních ukazuje už jen 2 trychtýře |
| Historie prodejů | **zachována** — trychtýř je deaktivovaný, ne smazaný |

## 3. Předplatná a budoucí platby — ✅

| Kontakt | Plán | Stav |
|---|---|---|
| `hry@hravarium.cz` | Komunita Fit bez času | Zrušeno |
| `krulich-t@seznam.cz` | Komunita Fit bez času | **Zrušeno** *(dříve Aktivní)* |

**Aktivních předplatných Komunity: 0.** V detailu kontaktu `krulich-t@seznam.cz` jsou
čtyři platby po 197 Kč (14. 9., 14. 10., 16. 11., **21. 12. 2026**, celkem 788 Kč)
a **žádná naplánovaná další**. Očekávaná platba kolem 21. 1. 2027 tedy nepřijde.

Historie plateb i dokladů zůstala nedotčená.

## 4. Funkčnost Jídelníčku a 21denní výzvy — ✅

| Co | Jídelníček pro zdravé hubnutí | 21denní výzva |
|---|---|---|
| Trychtýř | 7442475 · **Aktivní** | 7439831 · **Aktivní** |
| Prodejní stránka | 200, 182 512 B, vykresluje se celý prodejní text | 200, 133 447 B, totéž |
| Sitemapa trychtýře | 200 | 200 |
| Komunita kurzu | 73770 — **nedotčena** | 73761 — **nedotčena** |
| Kurz | 652790 | 652789 |
| Kampaň | 0 aktivních / 26 neaktivních *(beze změny)* | 0 aktivních / 20 neaktivních *(beze změny)* |

Ani jedna stránka nevrací „Neaktivní stránka". Ukončení Komunity (komunita 73836,
produkt 3388695, cenový plán 3367080) se jich nedotklo.

## 5. Stav kampaní po zásahu

| Kampaň | Aktivní | Neaktivní | Změna oproti auditu |
|---|---|---|---|
| **Komunita Fit bez času** | **0** | **2** | **z 2/0 → 0/2** ✅ |
| Obnova 4týdenní podpora | 1 | 1 | beze změny |
| 4týdenní podpora | 2 | 6 | beze změny |
| Osobní rozbor jídelníčku | 2 | 5 | beze změny |
| Fit Talíř – onboarding | 1 | 28 | beze změny |
| 21denní výzva | 0 | 20 | beze změny |
| Jídelníček pro zdravé hubnutí | 0 | 26 | beze změny |

Oba e-maily Komunity jsou deaktivované, **ani jeden nebyl smazán** — historie odeslání
(2 e-maily ze 14. 9. 2026) zůstává.

---

## 6. E-mail č. 19 — zápis se NEPROVEDL, a proč

Schválené znění **jsem do Systeme.io neuložil**. Narazil jsem na dvě věci, z nichž
druhá potřebuje tvoje rozhodnutí.

### 6.1 V e-mailu je obrázek, který prodává Komunitu za 197 Kč

E-mail obsahuje jeden vložený bannerový obrázek (`…_Návrhbeznázvu.png` na CDN
Systeme.io). Má do sebe **vypálený text**:

> Chceš se pravidelně hýbat, jíst lépe a mít víc energie?
> V Komunitě Fit bez času najdeš krátké tréninky, jednoduché recepty, praktické tipy
> a podporu.
> **Vstup do komunity za 197 Kč měsíčně**
> Členství můžeš kdykoliv ukončit.

Tvůj pokyn zněl „grafiku zachovej". Jenže tahle grafika **je** inzerát na ukončený
produkt — kdyby zůstala, e-mail by textem nabízel 4týdenní podporu za 990 Kč a obrázkem
Komunitu za 197 Kč měsíčně. Obrázek nejde přepsat, je to rastr; jde ho jen odstranit
nebo nahradit.

**Doporučuju banner odstranit bez náhrady.** Důvod je měřitelný: z 20 e-mailů kampaně
21denní výzvy **17 žádný obrázek nemá**. Obrázek mají jen uvítací e-mail (6437013),
bonusový (6437017) a tenhle. E-mail bez banneru tedy nebude z kampaně vyčnívat —
naopak se zařadí k většině. Obě sousední zprávy (den 23 a den 28) jsou bez obrázku.

Druhá možnost je nechat vyrobit nový banner na 4týdenní podporu. To je ale práce
navíc a nový text by beztak opakoval, co e-mail říká slovy.

### 6.2 Tělo e-mailu nejde v tomhle režimu editovat

E-mail je vytvořený v **novém editoru**. Obrazovka
`/dashboard/campaigns/1167107/campaign-step/6437031/edit` umí měnit odesílatele,
**předmět** a **náhledový text**, ale tělo na ní je jen náhled v `iframe` — nula
editovatelných prvků, klikání do textu nic neotevírá, najetím myší se neobjeví žádné
ovládání.

Jediná nabízená cesta je odkaz **„Přepněte do klasického editoru"**. Ten ale převádí
e-mail do jiného formátu, je to jednosměrná změna struktury a tys mi schválil změnu
textů, ne přestavbu e-mailu. **Nepoužil jsem ho.**

### 6.3 Co jsem udělal a co po mně zůstalo

Náhledový text jsem do pole vepsal, ale **neuložil** — stránku jsem opustil
s zahozením rozepsaných změn. Ověřeno hned potom přes API:

| Vlastnost | Hodnota po mém odchodu |
|---|---|
| Aktivní | `false` *(zůstává neaktivní)* |
| Předmět | „Nemusíš na to být sama" |
| Náhledový text | „Objev komunitu pro ženy, které chtějí pokračovat vlastním tempem." *(původní)* |
| Velikost HTML | **10 521 B** — shodná s hodnotou před zásahem |
| Struktura | `a 3, div 4, h3 2, img 1, li 3, p 11, span 16, strong 4, table 23, td 24, tr 23, ul 1` — **shodná** |

**E-mail č. 19 je tedy přesně v tom stavu, v jakém byl.**

### 6.4 ROZHODNUTO 24. 12. 2026

Majitel **schválil odstranění banneru bez náhrady**; ostatní grafické prvky a jednotný
styl kampaně zůstávají. Zároveň potvrdil, že **přepnutí do klasického editoru se nesmí
použít** — pokud nový editor bezpečnou úpravu neumožní, provede ji ručně později při
nastavování kampaní.

**Stav e-mailu č. 19:** neaktivní, obsahově nedotčený. K dopsání zbývá:

| # | Co | Kde |
|---|---|---|
| 1 | náhledový text → „Osobní podpora v oblasti jídla, která ti pomůže udělat další krok." | pole **Náhled** na obrazovce kroku |
| 2 | **odstranit bannerový obrázek** (`…_Návrhbeznázvu.png`) | tělo e-mailu |
| 3 | nadpis → „Na jídlo nemusíš být sama" | tělo |
| 4 | dva odstavce, podnadpis a tři odrážky | tělo |
| 5 | tlačítko → „Zjistit více o 4týdenní podpoře" + adresa `https://web.fitbezcasu.cz/nabidka-podpory/emailova-konzultace` | tělo |
| 6 | doplnit řádek „4 týdny osobní podpory za 990 Kč. Jednorázová platba." | tělo |
| 7 | závěrečný odstavec | tělo |

Předmět „Nemusíš na to být sama" je už správný a nemění se. Kompletní znění všech bloků
je v [05-email-19-zneni.md](05-email-19-zneni.md).

**Tahle položka neblokuje nic dalšího** — e-mail je neaktivní a kampaň 21denní výzvy
se zapíná ručně až někdy v budoucnu.

### 6.5 Původní návrh (ponecháno pro historii)

Potřebuju od tebe rozhodnutí o banneru. Pak jsou dvě cesty:

1. **Přepíšeš tělo ty** v editoru (znění je připravené v
   [05-email-19-zneni.md](05-email-19-zneni.md), stačí kopírovat blok po bloku).
   Předmět je už správný; náhledový text a tělo zbývají. Nejrychlejší cesta.
2. **Zkusím to znovu já**, pokud mi řekneš, kde se tělo nového editoru u vás otevírá —
   možná je to jiná obrazovka, kterou jsem nenašel.

Aktivace e-mailu se tím nemění: zůstává neaktivní a aktivuješ ho později ručně s celou
kampaní.

---

## 7. Závěr

| Kontrola | Stav |
|---|---|
| Prodejní a děkovací stránka nedostupná | ✅ |
| Nelze vytvořit novou objednávku | ✅ |
| Žádné aktivní předplatné ani budoucí platba | ✅ |
| Jídelníček a 21denní výzva fungují beze změny | ✅ |
| Historie prodejů, dokladů a e-mailů zachována | ✅ |
| Nové znění e-mailu č. 19 uloženo | ⏳ **odloženo** — majitel schválil odstranění banneru a text dopíše ručně (oddíl 6.4) |

**Téma Komunity majitel uzavřel 24. 12. 2026.** Jediná otevřená položka je text
e-mailu č. 19, který je neaktivní, nikomu nic neodesílá a nic neblokuje; majitel ho
dopíše ručně při nastavování kampaní podle [05-email-19-zneni.md](05-email-19-zneni.md).

Dalším krokem je **test T6** — [07-test-t6.md](07-test-t6.md).
