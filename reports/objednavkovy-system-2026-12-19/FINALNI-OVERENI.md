# Finální ověření objednávkového procesu — návrh

**20. 12. 2026. Jen návrh. Žádná objednávka ani platba nevznikla a nic
v SimpleShopu, Systeme.io, GA4 ani Metě jsem neměnil.**

Cílem je prokázat celý řetěz od kliknutí na prodejní stránce až po konverzi
v GA4 a v Metě — u obou služeb osobní podpory, tedy *Osobního rozboru
jídelníčku* (153110) a *4týdenní podpory* (153111).

---

## Nejdřív tři věci, které rozhodují o tom, jak se dá testovat

### 1. Testovací objednávka GA4 ani Metu nikdy nezasáhne

Je to schválně a je to tak od spuštění prodeje kuchařky. Doklad, který má
v API SimpleShopu `test_mode = true`, skončí v obou kanálech jako
`skipped_test` a **neodešle se nikam** (`lib/purchases/dispatch.ts`).
Proměnná `PURCHASE_ALLOW_TEST_DISPATCH`, která testovací doklady pouštěla
aspoň na validační endpoint GA4, byla před ostrým provozem odstraněna.

Z toho plyne jediný možný závěr: **že konverze doopravdy dorazí do GA4 a do
Mety, prokáže výhradně jedna skutečná placená objednávka.** Testovací
objednávka prokáže všechno ostatní — a prokáže i to, že se testovací doklad
do statistik nedostane, což je samo o sobě hodnotná kontrola.

### 2. Testovací objednávka naopak spustí zákaznickou automatizaci celou

Administrace testovací doklady nijak nefiltruje
(`lib/integrations/processor.ts`): ověří platbu, založí kontakt v
Systeme.io, přidá štítek, a pokud je zapnutý `FITTALIR_FANOUT_ENABLED`,
předá objednávku i Fit Talíři. Testovací objednávka tedy **opravdu rozešle
zákaznické e-maily** na adresu, kterou v ní zadáš.

Proto: testovací objednávku zadávej na vlastní e-mail, který ještě není
kontaktem v Systeme.io, a po testu po sobě ukliď (štítek, kontakt).

### 3. V TEST režimu se neplatí, ale ani nevrací

SimpleShop i v TEST režimu přesměrovává na **ostrou** bránu Comgate.
Testovací objednávku proto nech **nezaplacenou** a označ ji jako uhrazenou
ručně v administraci SimpleShopu. Ruční označení webhook spustí, ale
prohlížeč na „URL po objednání" **nevrátí** — děkovací stránku je pak nutné
otevřít ručně, s číslem dokladu v adrese:
`https://web.fitbezcasu.cz/dekujeme/osobni-rozbor-jidelnicku?doklad=<ČÍSLO>`.

---

## Co je potřeba zkontrolovat ještě před testem

| # | Co | Kde | Proč to rozhoduje |
| --- | --- | --- | --- |
| 1 | `PURCHASE_MEASUREMENT_ENABLED` = `true` | Vercel → administrace | Při `false` projde všechno kromě konverze. Hodnotu nejde přečíst (Secret), obě varianty jsou platné. |
| 2 | `PURCHASE_MEASUREMENT_URL` = `https://web.fitbezcasu.cz/api/webhooks/simpleshop` | Vercel → administrace | Bez koncového slugu produktu; ten doplní administrace podle služby. |
| 3 | `SIMPLESHOP_ADMIN_PROVISIONING_ENABLED` a `FITTALIR_FANOUT_ENABLED` | Vercel → administrace | Rozhodují, jestli se 30 dní Fit Talíře udělí samo, nebo ručně. Děkovací stránka ten přístup od 20. 12. 2026 slibuje. |
| 4 | Interní ID obou produktů | Vercel → web | Bez nich webhook vrátí `503 not_configured`. Zvenčí to nejde poznat: token se kontroluje dřív než produkt. |
| 5 | TEST režim produktu | SimpleShop → produkt → Ostatní | Pro fázi A zapnutý, pro fázi B vypnutý. |

---

## Fáze A — testovací objednávka (bez peněz)

Dělá se u **jednoho** produktu, stačí *Osobní rozbor jídelníčku*. Druhý
produkt sdílí tutéž šablonu i tutéž cestu, liší se jen slug a štítek.

**Před:** odečti si výchozí stav, jinak se po testu nepozná, co způsobil.
Počet událostí v administraci (`/integrations/simpleshop-systeme`), poslední
číslo dokladu ve SimpleShopu a to, že kontakt s testovacím e-mailem
v Systeme.io ještě neexistuje.

1. **Z prodejní stránky**, ne přes ručně napsanou adresu:
   `web.fitbezcasu.cz/nabidka-podpory/osobni-rozbor-jidelnicku` → tlačítko
   objednávky. Přijmi cookies včetně marketingových — bez souhlasu se
   konverze neodešle nikdy a je to správně.
2. Na `/objednavka/osobni-rozbor-jidelnicku` zkontroluj, že se vykreslil
   formulář SimpleShopu a že se **neobjevil** záchranný odkaz (ten se ukáže
   až po deseti vteřinách bez formuláře).
3. Vyplň objednávku na vlastní e-mail. Na bránu **nepokračuj**.
4. V administraci SimpleShopu označ doklad **ručně jako uhrazený**.
5. Otevři děkovací stránku ručně s číslem dokladu (viz výš). Tady se
   kontrolují i **nové texty**: dva body u rozboru, tři u podpory, a pod
   čarou právě jedna věta o hromadné poště — ne dvě.

**Co se kontroluje potom:**

| Vrstva | Kde | Co musí být vidět |
| --- | --- | --- |
| Nákupní proces | Supabase, dotaz „Kontrola zaplacené objednávky" z `docs/mereni-nakupu-simpleshop.md` | `test true`, `proces ano`, `souhlas a*true*-m*true*`, `ga1`, `dupl 1` |
| Webhook o úhradě | tentýž dotaz, sloupec `webhook log` | `accepted` u prvního doručení |
| Izolace testu | tentýž dotaz | `ga4 skipped_test`, `meta skipped_test` — **tohle je správný výsledek**, ne porucha |
| Systeme.io | kontakt + štítek `zakaznik-osobni-rozbor` | kontakt vznikl, štítek sedí přesně |
| Administrace | `/integrations/simpleshop-systeme` | nová událost, stav **Dokončeno** |
| Měření | detail události | `measurement_status = sent`, `attempt_count = 1` |
| Fit Talíř | účet s testovacím e-mailem | 30 dní přístupu, pokud je fan-out zapnutý |
| E-maily | schránka testovacího e-mailu | co kampaň opravdu pošle |

**Úklid:** doklad ve SimpleShopu stornuj, v Systeme.io odeber štítek a smaž
testovací kontakt, v Fit Talíři přístup zruš. V databázi webu testovací
řádek **nech být** — `is_test` ho ze statistik i z hlídky poruch vyřazuje.

---

## Fáze B — jedna skutečná objednávka (490 Kč)

Tohle je jediná část, která prokáže konverzi v GA4 a v Metě. Bez ní zůstane
poslední článek řetězu neověřený.

**Napřed vypni TEST režim produktu.**

1. Znovu z prodejní stránky, v **jiném prohlížeči nebo anonymním okně** než
   fáze A (jinak se nový nákupní proces zamíchá se starými cookies).
2. Zaplať **kartou**, ne převodem. U převodu čeká celý řetěz na banku a
   ověření se protáhne o dny.
3. Po platbě tě SimpleShop sám vrátí na děkovací stránku. Zkontroluj kartu
   **„Platba je potvrzená"** — a že to tvrdí stránka, ne adresa.

**Co se kontroluje potom:**

| Kdy | Kde | Co musí být vidět |
| --- | --- | --- |
| do minuty | Supabase, tentýž dotaz | `test false`, `ga4 sent +Xs`, `meta sent +Xs`, `dupl 1` |
| do minuty | GA4 → Přehledy → V reálném čase | `purchase`, hodnota 490 CZK |
| do minuty | Meta → Správce událostí → dataset 709837008538034 | `Purchase` z Conversions API, 490 CZK, **jedna** událost |
| do 5 minut | administrace | událost **Dokončeno**, `measurement_status = sent` |
| do 5 minut | Systeme.io | kontakt + štítek |
| za 24–48 h | GA4 → Monetizace / Akvizice | nákup přiřazený ke zdroji, ze kterého jsi přišel |

**Zkouška duplicity (dělej ji):** obnov děkovací stránku a nech SimpleShop
doručit webhook o úhradě znovu (v administraci u dokladu). Správný výsledek
je `{"ok":true,"repeat":true}`, `dupl` zůstane `1`, v GA4 ani v Metě
nepřibude druhý nákup a administrace odpoví `already_processed`.

**Úklid a co po něm zůstane:** platbu ve SimpleShopu vrať. **Konverzi už
z GA4 ani z Mety nikdo nesmaže** — v obou zůstane natrvalo jeden nákup za
490 Kč k tomuhle datu. Počítej s tím v reportech a poznač si datum.

---

## Co se tímhle ověřit nedá vůbec

- **Hodnotu `PURCHASE_MEASUREMENT_ENABLED`.** Je uložená jako Secret;
  `true` i `false` projdou validací a `false` se pozná jedině podle toho,
  že `measurement_status` zůstane `pending`.
- **Atribuci na konkrétní kampaň Meta Ads.** Z vlastní návštěvy nevzejde
  `fbc`, pokud nepřijdeš přes skutečný reklamní proklik. Bez něj Meta
  událost spáruje jen podle e-mailu a IP, což je slabší spoj.
- **Chování při platbě převodem.** Ověří ho až první skutečná taková
  objednávka: děkovací stránka tehdy ukáže „čeká na platbu" a konverze
  vznikne až po připsání peněz.

---

## Pořadí, které doporučuju

1. Pět kontrol konfigurace z tabulky výš — bez nich nemá test smysl.
2. Fáze A na *Osobním rozboru jídelníčku*.
3. Fáze A na *4týdenní podpoře*, zkráceně: stačí štítek
   `zakaznik-4-tydny-podpory`, nové texty a `measurement_status`.
4. Fáze B — **jedna** skutečná objednávka, levnější z obou služeb.
5. Po 48 hodinách odečti atribuci v GA4 a doplň ji do tohohle dokumentu.

Fázi B nedělej dřív, než projde fáze A. Skutečná objednávka v řetězu, který
se ještě ladí, znamená peníze, zákaznický e-mail a konverzi ve statistikách,
které už nejdou vzít zpět.
