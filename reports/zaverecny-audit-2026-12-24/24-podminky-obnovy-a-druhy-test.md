# Podmínky obnovy a oprava scénáře testovací objednávky

První testovací objednávka (27. 12. 2026) skončila trvalou chybou. Tenhle
dokument říká proč, co všechno musí platit, aby obnova prošla, a jak test
dokončit ve správném pořadí.

## 1. Co se stalo

| Pole | Hodnota |
| --- | --- |
| Událost | `96a0d4c0-ca64-4409-803b-26ff77319c73` |
| Doklad | 13676624 (ve SimpleShopu TEST00009) |
| Produkt | 153112 — Obnova 4týdenní podpory |
| Stav | **Trvalá chyba**, 1 pokus, bez opakování |
| Kód | `renewal_without_previous_consultation` |
| Uvítací e-mail | Zatím nerozhodnuto (`pending`) |
| Fáze štítku | Bez externí změny |

Systeme.io je proti odečtu před testem **beze změny**: 17 e-mailů (z toho 2×
předmět obnovy), dva štítky, jedna registrace v kampani, dějiny pravidla
2356528 tři řádky. Selhání se zastavilo před prvním zásahem do cizího
systému — nic nezůstalo rozdělané.

Vykázání do GA4 a Mety je v procesoru **až za** založením nákupu
(`processor.ts`: provisioning ř. 376, měření ř. 545), takže se nespustilo
vůbec. Fan-out do Fit Talíře je taky až za ním — a 153112 v jeho mapě
stejně není.

**Příčina je správné chování, ne chyba nasazení.** Pojistka pochází
z migrace `20260801150000_simpleshop_admin_provisioning.sql` a tohle
nasazení se jí nedotklo. Výběr produktu byl chybný: 153112 jsem zvolil,
protože se jako jediný nedotkne Fit Talíře, a přehlédl jsem, že je zároveň
jediný s podmínkou na dřívější nákup.

## 2. Všechny podmínky, které musí obnova splnit

Pořadí je pořadím skutečné kontroly. První neúspěch celou objednávku
zastaví.

### Před založením nákupu

1. Webhook projde ověřením tajemství a doklad se u API SimpleShopu potvrdí
   jako **zaplacený**.
2. SimpleShop vrátí **režim objednávky** (`test_mode`). Když ho nevrátí,
   padá `admin_provisioning_conflict:test_mode_missing`.

### Založení nákupu — `provision_simpleshop_purchase`

3. `provider = 'simpleshop'`, `event_type = 'paid'`, produkt jeden ze tří
   známých.
4. **Služba sedí k produktu** (`153112` ↔ `email_consultation_renewal`),
   jinak `service_mismatch`.
5. E-mail je platný a nejdelší 320 znaků, jméno i příjmení do 100 znaků.
6. Částka 0–9 999 999 999,99 na dvě desetinná místa, měna tři velká
   písmena, datum úhrady vyplněné.
7. Klientka se hledá podle **normalizovaného e-mailu**. Obnova tedy musí
   přijít na **přesně stejnou adresu** jako původní podpora — jiná adresa
   znamená jinou klientku.
8. **Existuje předchozí průběh konzultace** — řádek
   `email_consultation_workflows` téhle klientky, jehož zakázka je typu
   `email_consultation` a **není zrušená**. Chybí-li, padá
   `renewal_without_previous_consultation`. **Na tomhle to spadlo.**
9. Ten průběh **ještě není navázaný** na jinou obnovu
   (`continuation_case_id is null`), jinak `previous_already_linked`.
10. **Všechny čtyři týdny předchozí podpory jsou uzavřené.** Podrobně
    v oddílu 3.
11. Zápis navázání musí zasáhnout právě jeden řádek, jinak `renewal_race`.
12. Doklad ještě nemá nákup téhož produktu — brání tomu jedinečnost
    `(provider, external_document_id, external_product_id)`.

První objednávka 4týdenní podpory (153111) má z tohohle seznamu jen body
1–7 a 12. Žádnou podmínku na minulost nemá: klientku i zakázku si založí
sama.

## 3. Podmínka, která by scénář shodila podruhé

Založení obnovy zapisuje do předchozího průběhu `continuation_case_id`
a zároveň `continuation_offer_sent_at`. Nad tím sedí kontrolní spouštěč
`validate_email_consultation_workflow`, který v takové chvíli vyžaduje, aby
**všechny čtyři týdny předchozí podpory byly uzavřené** — každý buď
uzavřený bez reportu, nebo s přijatým reportem i odeslanou odpovědí.

Čerstvá podpora má čtyři týdny a **žádný uzavřený**. Objednávka obnovy hned
po objednávce podpory by tedy spadla znovu — jen s jinou hláškou.

Uzavřít týden bez reportu navíc nejde rovnou: tabulka týdnů má kontrolu
`closed_without_report_at is null or reminder_sent_at is not null`, takže
u každého týdne musí nejdřív odejít **připomínka** a teprve pak jde
uzavřít. Čtyři týdny = osm úkonů v administraci.

### Jak je to ověřené

Na skutečném PostgreSQL mimo produkci, s **nezměněnou produkční migrací**
konzultací, třemi kroky:

| Krok | Výsledek |
| --- | --- |
| Objednávka 153111 uhrazená 27. 12. 2026 | průběh **27. 12. 2026 – 23. 1. 2027**, čtyři týdny |
| Obnova **hned poté** | **odmítnuto** — „Continuation offer can be recorded only after all four weeks are closed" |
| Obnova **po uzavření čtyř týdnů** | **navázáno**, nové období **24. 1. – 20. 2. 2027** |

Navázání tedy počítá `konec předchozího + 1` a období je 28 dní. Přesně to
má bod 4 zadání ověřit.

## 4. Co to znamená pro skutečné zákaznice

Není to past jen na test. Obnova projde automaticky **jen tehdy, když má
předchozí podpora v administraci uzavřené všechny čtyři týdny.** Když je
zákaznice kupuje dřív, nebo když týdny nikdo neuzavřel, skončí objednávka
jako trvalá chyba a čeká na ruční dořešení.

Je to záměr — administrace si nedovolí vymyslet období podpory, na které
nenavazuje nic doloženého. Stojí ale za vědomí, že **uzavírání týdnů je
tím pádem podmínkou prodeje obnovy**, ne jen evidencí.

Testovací obnova z 22. 12. (TEST00007) prošla jako **Dokončeno**, takže
u toho testovacího klienta uzavřené týdny byly.

## 5. Dokončení testu ve správném pořadí

1. **Objednávka 153111** (4týdenní e-mailová konzultace) na stejný
   testovací e-mail, v testovacím režimu, ručně označit jako uhrazenou.
   Vyplnit **jméno i příjmení** — nová klientka se bez nich nezaloží
   (`name_required_for_new_client`).
2. Ověření: klientka, zakázka, průběh se čtyřmi týdny, nákup
   s `is_test = true`, štítek `zakaznik-4-tydny-podpory`, **právě jeden**
   nový uvítací e-mail.
3. V administraci u té klientky **uzavřít všechny čtyři týdny** (u každého
   připomínka → uzavřít bez reportu).
4. **Objednávka 153112** na stejný e-mail, stejným postupem.
5. Ověření navázání období (`konec + 1`) a uvítacího e-mailu obnovy.

### Odečet před druhou objednávkou

| Co | Před testem 153111 | Po něm čekám |
| --- | --- | --- |
| E-mail „💙 Tvoje 4 týdny osobní podpory začínají" | 2× | 3× |
| Štítek `zakaznik-4-tydny-podpory` | **je** (`tag_was_present = true`) | zůstane |
| Dějiny pravidla 2355451 | 7 řádků | 8 |
| Registrace v kampani 1169499 | `563045609` | beze změny |
| Klientka v administraci | neexistuje | nová, s testovacím nákupem |

Pravidlo 2355451 má **obě** akce — přihlásit do kampaně i poslat e-mail.
Na kontaktu, který v kampani už je, se to v etapě 5 chovalo jako prázdná
operace; tady se to změří znovu.

## 6. Původní chybová událost

Zůstává jako doklad funkčnosti pojistky. Protože ale administrace počítá do
karty „Rozpracované objednávky" každý řádek ve stavu `permanent_error`,
držela by upozornění otevřené napořád. V rozhraní pro ni žádná akce není —
formulář „dořešit ručně" se u stavu `pending` nezobrazuje.

Připravený příkaz je v `sql-etapa-7/05-oznaceni-testovaci-udalosti-ignored.sql`:
jediný `update ... returning`, který přepne `status` na `ignored`, zapíše
důvod do `welcome_email_resolution_note` (ukáže se i v detailu události)
a **nechá beze změny** chybový kód, časy, počet pokusů i doklad.

Ověřený na skutečném PostgreSQL ve třech světech: jeden aktivní správce →
právě jeden změněný řádek a opakované spuštění už nezmění nic; dva aktivní
správci → chyba a nezapíše se nic; žádný aktivní správce → zamítne to
databázová kontrola. Žádná varianta nekončí polovičatým zápisem.

## 7. Výsledek objednávky 153111 (27. 12. 2026 19:24)

Prošla celá. Doklad **13676712**, událost
`e40111dc-ce37-4716-ae3c-de7fd2b2aab6`.

### Administrace

| Místo | Výsledek |
| --- | --- |
| Stav události | **Dokončeno**, pokusů **1**, bez opakování |
| Časová osa | přijat 19:24 → zahájeno 19:24 → **dokončeno 19:24** |
| Systeme.io contact id | **460498363** — náš testovací kontakt |
| Systeme.io tag id | 2114132 (`zakaznik-4-tydny-podpory`) |
| Fáze externí změny | **Štítek přidán** |
| Uvítací e-mail | **Automatizace spuštěna**, rozhodnuto 19:24 |

### Klient, zakázka, nákup, období

| Údaj | Hodnota |
| --- | --- |
| Klient | **David Test2026** (založen 19:24) |
| Zakázka | „E-mailové konzultace – David Test2026", Naplánováno, Zaplaceno |
| Cena | 990,00 Kč, objednáno 27. 12. 2026 |
| **Období podpory** | **27. 12. 2026 – 23. 1. 2027** |
| Čtyři týdny | 27. 12.–2. 1. · 3.–9. 1. · 10.–16. 1. · 17.–23. 1. 2027 |
| Nákup | SimpleShop, zaplaceno, **Režim: Testovací**, doklad 13676712, produkt 153111 |
| Zdroj | „Vytvořeno automaticky ze SimpleShopu", záznam 19:24 |
| Pokračování | Nabídka neodeslána, termín 25. 1. 2027 09:00 |

Období sedí na den přesně s tím, co předpověděl zkušební běh migrace na
odděleném PostgreSQL (oddíl 3).

**Tlačítko „Nabídka odeslána" je v administraci neaktivní.** Rozhraní samo
tedy brání navázání, dokud nejsou uzavřené čtyři týdny — tatáž podmínka,
jakou vynucuje databáze.

### Systeme.io, proti odečtu před testem

| Co | Před | Po | Čekal jsem |
| --- | --- | --- | --- |
| E-mailů celkem | 17 | **18** | 18 |
| „💙 Tvoje 4 týdny osobní podpory začínají" | 2× | **3×** | 3× |
| Štítky kontaktu | 2 | 2 | beze změny (štítek se odebral a znovu přidal) |
| Registrace v kampani 1169499 | `563045609` | **`563045609`** | beze změny |
| Dějiny pravidla 2355451 | 7 | **9** | *čekal jsem 8* |

**Řádků přibyly dva, ne jeden — a je to v pořádku.** Dějiny pravidla
evidují **jeden řádek na akci**, ne na spuštění. Obě patří témuž spuštění
v 19:24:11, spuštěnému přidáním štítku `zakaznik-4-tydny-podpory`
u kontaktu 460498363:

* úloha 573346897 — `send_email` → „💙 Tvoje 4 týdny osobní podpory začínají",
* úloha 573346898 — `subscribe_to_campaign` → „4týdenní podpora".

Odeslání uvítacího e-mailu je tím doložené **dvěma nezávislými zdroji**:
dějinami pravidla (akce `send_email` dokončená v 19:24:11) a seznamem
e-mailů u kontaktu (2× → 3×). Přesně jeden nový.

Přihlášení do kampaně proběhlo taky — a u kontaktu, který v kampani už byl,
se chovalo jako **prázdná operace**: tatáž registrace, tentýž plán. Žádné
nežádoucí přihlášení.

### GA4 a Meta

Nákup je u nás vedený jako testovací: administrace to píše u nákupu
rovnou („Testovací objednávka", „Režim: Testovací"), a je to tentýž údaj
`test_mode`, který si web načítá **sám** z API SimpleShopu, než se rozhodne
o měření.

V GA4 jsem se podíval na přehled v reálném čase: **žádné události, nula
aktivních uživatelů**. Purchases za sedm dní ukazují 0. Sám o sobě je to
**slabý důkaz** — realtime neukazuje ani zobrazení stránek, takže nerozliší
„pojistka zabrala" od „GA4 v prohlížeči vůbec neběželo".

Co platí nezávisle na tom odečtu, je kód: Meta se pro testovací doklad
**nevolá vůbec** (`dispatch.ts` ř. 178, bez výjimky a bez přepínače), GA4
buď taky ne, nebo jen na validační endpoint, který událost nezaznamenává.
Na straně Mety žádný odečet, který by to potvrdil nebo vyvrátil, neexistuje
— Events Manager ukazuje jen to, co dorazilo, a sem nedorazilo nic.

## 8. Postup uzavření čtyř testovacích týdnů

V administraci: **E-mailové konzultace → „E-mailové konzultace – David
Test2026" → blok „Čtyři týdny podpory"**.

Tlačítko „Uzavřít bez reportu" se u týdne objeví, **teprve když má
vyplněnou připomínku** (`email-consultation-weeks.tsx` ř. 119). Proto u
každého ze čtyř týdnů:

1. Rozbalit týden a do pole **„Připomínka odeslána"** vyplnit datum a čas.
2. **„Uložit datumy a poznámky"**.
3. Objeví se **„Uzavřít bez reportu"** — kliknout a v dialogu potvrdit
   **„Uzavřít bez reportu"**.

Druhá možnost je u týdne kliknout **„Report přijat"** a pak vyplnit
**„Odpověď odeslána"** — týden se uzavře „standardně". U testovacího
klienta, kterému nikdo nic neposlal, je pravdivější první cesta.

Obojí jde vzít zpět tlačítkem **„Znovu otevřít"**.

Ověřeno na živé stránce: **všechna čtyři pole „Připomínka odeslána"
i všechna čtyři tlačítka „Report přijat" jsou aktivní**, i u týdnů, které
teprve začnou. Žádná z kontrol nehlídá datum, takže se dají uzavřít všechny
dnes.

Až bude průběh na **4 ze 4**, zpřístupní se „Nabídka odeslána". **Tu
nemačkej** — navázání si při objednávce obnovy zapíše procesor sám.

## 9. Uzavření čtyř týdnů (27. 12. 2026, 19:45–19:47)

Provedeno v administraci, **výhradně u testovacího klienta David Test2026**
(zakázka `974cc008-158c-4627-9ee9-542a47c8a8de`), postupem připomínka →
uzavřít bez reportu. **Žádná připomínka se fakticky neodeslala** —
administrace e-maily neodesílá, pole jen eviduje čas.

| Týden | Uzavřeno bez reportu |
| --- | --- |
| 1. (27. 12.–2. 1.) | 27. 12. 2026 19:45 |
| 2. (3.–9. 1.) | 27. 12. 2026 19:46 |
| 3. (10.–16. 1.) | 27. 12. 2026 19:46 |
| 4. (17.–23. 1.) | 27. 12. 2026 19:47 |

Každý týden má navíc interní poznámku „Testovaci uzavreni behem
zaverecneho auditu 27. 12. 2026. Pripominka se fakticky neodesilala."

**Průběh: 4 ze 4 týdnů uzavřeno — 0 standardně · 4 bez reportu · 0 čekají.**

Tlačítko „Nabídka odeslána" je **nově aktivní** (před uzavřením bylo
neaktivní). **Nepoužito** — navázání si má zapsat procesor sám. Pokračování
zůstává „Nabídka neodeslána", termín nabídky 25. 1. 2027 09:00.

### Past při odečtu, kterou stojí za to si pamatovat

Po prvním uzavření stránka **pořád hlásila „0 ze 4"**, i čtyři vteřiny po
potvrzení. Zápis přitom proběhl — ukázalo ho až **nové načtení stránky**.
Serverová akce se vrátí dřív, než se překreslí to, co je na obrazovce.
Odečet ze stejného vykreslení, ve kterém se klikalo, tedy neplatí: po
každém zápisu je potřeba načíst stránku znovu.

## 10. Stav všech dvanácti podmínek obnovy

Číslování podle oddílu 2.

| # | Podmínka | Stav |
| --- | --- | --- |
| 1 | Doklad ověřený u API SimpleShopu jako zaplacený | ověří se až objednávkou; cesta prokázaná objednávkou 153111 téhož dne |
| 2 | SimpleShop vrátí režim objednávky | **ano** — u nákupu 13676712 je „Režim: Testovací" |
| 3 | Provider, typ události, známý produkt | **splněno** pro 153112 |
| 4 | Služba sedí k produktu | **splněno** — i neúspěšná objednávka měla `email_consultation_renewal` |
| 5 | Platný e-mail, jméno a příjmení | **splněno** |
| 6 | Částka, měna, datum úhrady | dodá SimpleShop |
| 7 | **Klientka podle normalizovaného e-mailu** | **splněno** — klient existuje na `davidkrulisek+t62412@gmail.com`. Obnova musí přijít na **stejnou adresu** |
| 8 | **Existuje předchozí průběh konzultace** | **splněno** — zakázka `974cc008`, typ `email_consultation`, stav Naplánováno (není zrušená) |
| 9 | **Průběh není navázaný na jinou obnovu** | **splněno** — „Nabídka neodeslána", žádná navazující zakázka |
| 10 | **Všechny čtyři týdny uzavřené** | **splněno — 4 ze 4** |
| 11 | Zápis navázání zasáhne jeden řádek | splní se, pokud mezitím nikdo jiný průběh nenaváže |
| 12 | Doklad ještě nemá nákup téhož produktu | **splněno** — nový doklad |

Podmínky 7–10 byly tím, co první test shodilo nebo by ho shodilo podruhé.
Všechny čtyři jsou teď splněné.

### Co od objednávky 153112 čekám

| Co | Očekávaný výsledek |
| --- | --- |
| Období navazující podpory | **24. 1. – 20. 2. 2027** (konec předchozí + 1, pak 28 dní) |
| Událost v administraci | Dokončeno, 1 pokus, Štítek přidán, Automatizace spuštěna |
| Klient | **žádný nový** — tentýž David Test2026 |
| Štítek | přibude `zakaznik-obnova-4-tydny-podpory` |
| E-mail „💙 Pokračujeme další 4 týdny" | 2× → **3×** |
| E-mailů u kontaktu celkem | 18 → **19** |
| Dějiny pravidla 2356528 | 3 → **4** (pravidlo má jedinou akci) |
| Registrace v kampaních | **beze změny** — 2356528 do kampaně nepřihlašuje |
| Původní zakázka | Pokračování přejde na navázané |
| Fit Talíř | **nic** |

## 11. Výsledek objednávky obnovy 153112 (27. 12. 2026 19:51)

Prošla celá a **všechny předpovědi z oddílu 10 sedí**. Doklad **13676822**,
událost `c828e6df-bcd2-408d-927e-63ebd3ce6e00`.

### Administrace — událost

| Místo | Výsledek |
| --- | --- |
| Stav | **Dokončeno**, pokusů **1** |
| Časová osa | přijat 19:51 → zahájeno 19:51 → **dokončeno 19:51** |
| Systeme.io contact id | **460498363** |
| Systeme.io tag id | 2115355 (`zakaznik-obnova-4-tydny-podpory`) |
| Fáze externí změny | **Štítek přidán** |
| Uvítací e-mail | **Automatizace spuštěna**, rozhodnuto 19:51 |
| Anonymizovaný kontakt | `c8d3796ed3…` — **tentýž otisk** jako u objednávky 153111 |

Celkem 15 událostí: 13 před testy + dvě testovací.

### Klient a navázání

| Co | Výsledek |
| --- | --- |
| Klientů v administraci | 9, z toho „David Test2026" **právě jednou** |
| Jeho služby | „E-mailové konzultace **2×**" — žádný duplicitní klient nevznikl |
| Původní zakázka `974cc008` | **Pokračování vytvořeno**, „Nabídka odeslána 27. 12. 2026 19:51" |
| Nová zakázka `f3f788b4` | klient David Test2026, **24. 1. 2027 – 20. 2. 2027** |
| 4. týden nové podpory | 14. 2.–20. 2. 2027, uzavřeno 0 ze 4 |
| Nákup | SimpleShop, zaplaceno, **Režim: Testovací**, 990,00 Kč, doklad 13676822, produkt 153112 |
| Pokračování nové zakázky | Nabídka neodeslána, termín 30. 1. 2027 |

**„Nabídka odeslána" zapsal procesor sám** — tlačítko v administraci jsem
nepoužil. Období navazující podpory odpovídá na den tomu, co předpověděl
zkušební běh na odděleném PostgreSQL: konec předchozí (23. 1.) + 1 den,
pak 28 dní.

### Systeme.io, proti odečtu před objednávkou

| Co | Před | Po | Čekal jsem |
| --- | --- | --- | --- |
| Štítky kontaktu | 2 | **3** | +`zakaznik-obnova-4-tydny-podpory` |
| E-mailů celkem | 18 | **19** | 19 |
| „💙 Pokračujeme další 4 týdny" | 2× | **3×** | 3× |
| Dějiny pravidla 2356528 | 3 | **4** | 4 |
| Registrace v kampaních | `563045609` | **`563045609`** | beze změny |

Nový řádek v dějinách: úloha 573354749, akce `send_email` → „💙 Pokračujeme
další 4 týdny", dokončená **19:51:10**, spuštěná přidáním štítku
`zakaznik-obnova-4-tydny-podpory` u kontaktu 460498363. **Žádné přihlášení
do kampaně** — tohle pravidlo má jedinou akci, a registrace to potvrzuje.

Odeslání je opět doložené dvěma nezávislými zdroji: dějinami pravidla
a seznamem e-mailů u kontaktu.

### Měření a Fit Talíř

Nákup je i tady vedený jako **testovací** („Testovací objednávka", „Režim:
Testovací") — a je to tentýž údaj `test_mode`, který si web načítá sám
z API SimpleShopu, než se rozhodne o měření. V GA4 ani čtyři minuty po
objednávce nejsou v přehledu v reálném čase **žádné události** a nula
aktivních uživatelů. Platí k tomu výhrada z oddílu 7: sám o sobě je ten
odečet slabý.

**Fit Talíř: ani jeden ze dvou testů se ho nedotkl.** Stránka „Uživatelé
Fit Talíře" vypisuje 10 uživatelů a **ani jeden není náš testovací účet**.
Není to odečet z našeho zrcadla — administrace se ptá API Fit Talíře
(`lib/platform-api/server.ts`), takže je to živý, čistě čtecí pohled do
jeho vlastních dat.
