# Úklid testovacích dat a uzavření auditu

Oba testy prošly (výsledky ve 24). Tenhle dokument je **seznam úkonů
k provedení** a popis stavu, ve kterém má audit skončit.

Pořadí A → B → C → D doporučuju dodržet: po úklidu v administraci se
závěrečný dotaz dívá na uklizený stav.

## A. Administrace — testovací klient a jeho dvě služby

Vznikly dvě zakázky klienta **David Test2026**, oba s testovacím nákupem:

| Zakázka | Období | Nákup |
| --- | --- | --- |
| `974cc008-158c-4627-9ee9-542a47c8a8de` | 27. 12. 2026 – 23. 1. 2027 | doklad 13676712, produkt 153111 |
| `f3f788b4-1806-4633-b997-2924fc05c037` | 24. 1. – 20. 2. 2027 | doklad 13676822, produkt 153112 |

**Postup:** otevřít **kteroukoli** z nich a kliknout **„Trvale smazat
testovací službu"**. V dialogu opsat potvrzovací text, který dialog uvádí.

**Pořadí neřeš.** Funkce `service_case_deletion_chain` si řetěz navázání
najde **oběma směry** a smaže obě zakázky najednou, včetně obou testovacích
nákupů, obou průběhů, všech osmi týdnů a souvisejících interních dat.
Mazání po jedné by narazilo na vazbu mezi nimi; takhle ne.

Smazání projde jen proto, že u obou nákupů platí `is_test`, obě události
jsou `completed` a provisioned, a žádná zakázka v řetězu nenese produkční
nákup. Kdyby cokoli z toho neplatilo, administrace nabídne jen archivaci —
a to je správně.

**Technické záznamy webhooků zůstanou**, jen se u nich zapíše dokončený
úklid. To je žádoucí: jsou to doklady o tom, co se stalo.

Potom klient zůstane bez služeb. Schválil jsi odstranění zakázek, ne klienta,
takže **klient zůstal** — v seznamu je teď jako „Bez služby".

### Provedeno 27. 12. 2026

Administrace si řetěz našla sama a nabídla **„Trvale smazat celý testovací
řetězec"**. Dialog pojmenoval, co odejde:

> Služba je součástí testovacího řetězce o **2 službách**. Celý řetězec bude
> odstraněn společně; **žádný jeho článek nemá produkční SimpleShop nákup**.
> Společně budou odstraněny: **2 služeb, 2 testovacích nákupů, 0 poznámek,
> 0 úkolů, 0 odkazů, 10 workflow a dalších servisních záznamů.**

Těch deset je dvojí průběh podpory a osm týdnů. Potvrzeno textem `SMAZAT VŠE`.

Po úklidu, odečteno z načtených stránek:

| Kontrola | Výsledek |
| --- | --- |
| E-mailové konzultace | **5** (bylo 7), testovací klient v seznamu **vůbec** |
| Klienti | **9**, „David Test2026" zůstal, nově **„Bez služby"**, 0 služeb |
| Integrační události | **15**, obě testovací stále **Dokončeno** |

**Technická historie webhooků zůstala celá** — to byl smysl toho, že se maže
služba, ne událost.

## B. Systeme.io — testovací kontakt

Z kontaktu `davidkrulisek+t62412@gmail.com` (id 460498363) odebrat **jediný
štítek, který testy přidaly**:

* **`zakaznik-obnova-4-tydny-podpory`** — odebrat.
* `zakaznik-4-tydny-podpory` a `zakaznik-osobni-rozbor` **nechat** — na
  kontaktu byly už před testy.

**Odebrání štítku nespouští nic.** Pravidla reagují na `tag_added`, ne na
odebrání; ověřeno v konfiguraci všech devíti pravidel.

Kontakt **nemaž** — používá se na opakované testy. E-maily v jeho historii
odstranit nejdou a nevadí: jsou to doklady o doručení.

Kampaně, pravidla ani kroky **neměnit**. Registrace `563045609` v kampani
1169499 je v pořádku, oběma testy se nezměnila.

### Provedeno 27. 12. 2026

Odebráno hromadnou akcí nad **jediným** zaškrtnutým kontaktem (Kontakty →
výběr → „Odebrat štítek"). Ve výběru štítku jsem psal „obnova", takže nabídka
zúžila na jediný štítek — na ten správný. Po načtení kontaktu:

> Štítky: `zakaznik-osobni-rozbor` · `zakaznik-4-tydny-podpory`

Přesně původní stav. Třetí štítek je pryč a nic se tím nespustilo.

### Naplánované testovací zprávy: žádné

Čtyři nezávislé odečty:

| Zdroj | Výsledek |
| --- | --- |
| Registrace v kampaních | jediná (`563045609`), poslední krok **24. 12. 22:47**, žádný další naplánovaný |
| Kampaň „4týdenní podpora" | má **jediný aktivní krok** („💙 Přidej se k nám na WhatsApp", zpoždění 5 minut) a ten byl kontaktu doručen už 24. 12. |
| Úlohy automatizace kontaktu | 25, **všechny s datem použití v minulosti**, nejnovější 27. 12. 19:51 |
| Pracovní postupy a prodejní procesy | „Tento kontakt není součástí žádného aktivního workflow", prodejní procesy žádné |

K tomu seznam e-mailů kontaktu: 19 záznamů, **ani jeden s datem v budoucnu**,
nejnovější 27. 12. 19:51:10.

## C. SimpleShop — TEST režimy

| Produkt | Co udělat |
| --- | --- |
| **153111** | vypnout TEST režim |
| **153112** | vypnout TEST režim |
| 153110 | zkontrolovat, že je vypnutý |
| 164538 | zkontrolovat, že je vypnutý |

Testovací doklady (TEST00009 / 13676624, TEST00013 / 13676822 a doklad
13676712 z objednávky podpory) **zůstanou** v evidenci SimpleShopu jako
testovací. Mazat je není potřeba a nejde to bezpečně.

TEST režim se zvenčí ověřit nedá — zůstává na vizuální kontrole v detailu
produktu. To je jediné místo celého úklidu, které nemám jak zkontrolovat
za tebe.

## D. Databáze

1. **Označit neúspěšnou testovací událost** — spustit
   `sql-etapa-7/05-oznaceni-testovaci-udalosti-ignored.sql`. Musí vrátit
   **právě jeden řádek**.
2. **Závěrečný odečet** — spustit
   `sql-etapa-7/03-zaverecna-kontrola-jeden-dotaz.sql`.

### Jak má závěrečný odečet dopadnout

| Kontrola | Očekávám |
| --- | --- |
| 1a. Rozpis stavů uvítacího e-mailu | `legacy = 12, resolved_manually = 1, triggered = 2` |
| 1b. Dokončená objednávka s nerozhodnutým e-mailem | OK (0) |
| 2a. Tep plánovače | OK (1 řádek) |
| 2b. Stáří tepu | OK (pod 6 minut) |
| 3. Zámky po splatnosti | OK (0) |
| 4. Události čekající na opakování | OK (0) |

Celkem tedy **15 událostí** a **5 z 5 kontrol OK**. V administraci má karta
hlásit **„Nic nečeká na zásah"**.

Kdyby 1a hlásilo i `pending`, znamená to rozpracovanou objednávku — ozvi se,
než se cokoli bude opakovat.

## E. Fit Talíř

**Nic.** Ani jeden ze dvou testů se ho nedotkl a ověřil jsem to i odečtem
z jeho vlastních dat (24, oddíl 11).

## F. Co zůstane po úklidu neuklizené — a schválně

| Co | Proč zůstává |
| --- | --- |
| Tři integrační události testovacích objednávek | doklad o průběhu; nesou `is_test` a jsou kdykoli rozpoznatelné |
| Událost `96a0d4c0` ve stavu `ignored` | doklad funkčnosti pojistky `renewal_without_previous_consultation` |
| Tři testovací doklady ve SimpleShopu | mazat je nejde bezpečně |
| Uvítací e-maily v historii testovacího kontaktu | doklad skutečného doručení |
| E-mail `TEST-T7` v Systeme.io | mazání e-mailů akce rozhraní nenabízí |

## G. Co zbývá mimo úklid

| Co | Odkud |
| --- | --- |
| Export objednávek od 7. 12. | z dřívějších etap |
| Ruční úprava e-mailu č. 19, rozhodnutí o odkazu na WhatsApp | z dřívějších etap |
| Ruční aktivace připravených vzdělávacích e-mailů | tvoje rozhodnutí |
| Označit neplatnou druhou uloženou hodnotu `CRON_SECRET` | ať příště nehledáš hodinu |
| Rozhodnout o smazání testovacího klienta (zůstal bez služby) | smazání je možné a bezpečné (21, oddíl 8) |

Kroky „NOVÝ NÁVRH 01" (6438075, 6438222, 6438232) **neaktivovat**.

## H. Čím audit končí

Po provedení A–D je doložené tohle:

* uvítací e-mail se doručuje **přímou akcí pravidla**, prokazatelně
  u prvního nákupu i u opakovaného, u všech tří produktů,
* **celá cesta od webhooku SimpleShopu** funguje: ověření platby, zápis
  události, založení klienta, zakázky, nákupu a čtyřtýdenního období,
  přiřazení štítku, spuštění automatizace i navázání obnovy,
* **pojistky fungují**: obnova bez předchozí konzultace skončí trvalou
  chybou a neopakuje se; obnova před uzavřením čtyř týdnů neprojde ani
  v rozhraní,
* testovací objednávka **nezkreslí ostré konverze** — doložené kódem obou
  kanálů a tím, že v GA4 nevznikla žádná událost,
* **plánovač** běží každých pět minut, zapisuje tep a administrace ho
  zobrazuje.

Co zůstává neověřené, je v `23-co-je-overene.md`, oddíl C. Po dnešních
dvou testech z něj vypadávají dvě položky: cesta od webhooku SimpleShopu
a větev Fit Talíře (ta jako doložené „nic se nestalo"). **Konverze v GA4
a Meta Ads** prokáže pořád jedině první skutečná placená objednávka.

## I. Anonymizace dokumentace (provedeno 27. 12. 2026)

### Co se v dokumentaci našlo

Prohledal jsem celou složku auditu na e-maily, jména, telefony, adresy,
`ga_client_id`, otisky `fbp`/`fbc`, IP adresy a čísla dokladů.

**Žádné jméno, telefon ani adresa zákaznice v dokumentaci nejsou** a nikdy
nebyly — slovo „zákaznice" je všude použité obecně. Ze **všech** e-mailových
adres v textech nepatří žádná zákaznici: jsou to firemní adresy, testovací
adresy a tvoje vlastní účty.

Zůstávaly ale **identifikátory skutečných objednávek**, a ty jsou pryč:

| Co | Kde | Čím nahrazeno |
| --- | --- | --- |
| Devět čísel dokladů ostrých nákupů kuchařky (4.–7. 12.) | `README.md`, `02-navazna-analyza.md` | pseudonymy **N1–N9** v pořadí, jak nákupy proběhly |
| Doklad zákaznické obnovy z 22. 12. | `24-…`, `18-…` | popis „zákaznická obnova z 22. 12." |
| Zkrácené ID její integrační události | `18-…` | totéž |

Převodní tabulka **není nikde v repozitáři**. Dohledá se ve SimpleShopu podle
data a času, které v analýze zůstaly — bez nich by rozbor atribuce ztratil
smysl, protože celý stojí na tom, o kolik minut se nákup minul s procesem.

Pseudonymy drží napříč oběma soubory, takže věty typu „pět z devíti se
nedostalo ani do jednoho kanálu" jde pořád dohledat až ke konkrétnímu řádku.

### Co tím vyřešené není

Stejná čísla jsou i ve **čtyřech starších souborech** mimo složku auditu:
`reports/objednavkovy-system-2026-12-19/` (tři soubory) a
`docs/mereni-nakupu-simpleshop.md`. Ty jsou **už vypublikované** v historii
repozitáře, takže i kdybych je teď přepsal, z historie je to nesmaže —
to by znamenalo přepsat historii a vynutit push. Rozhodnutí je na tobě;
sám jsem do nich nesáhl, protože zadání mluvilo o dokumentaci auditu.
