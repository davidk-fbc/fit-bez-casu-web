# Závěrečný report — co je ověřené, co simulované a co zůstává

Uzavření projektu. Dokument 21 popisuje **průběh** nasazení; tenhle třídí
**jistotu**, se kterou se dá o každé funkci mluvit.

Rozdíl mezi prvními dvěma oddíly je jediný: v oddílu A se měřila ta věc
sama, v oddílu B něco, co ji zastupuje.

---

## A. Skutečně ověřené funkce

Všechno v téhle tabulce bylo změřeno **na produkci**, na skutečných
systémech, a výsledek je doložený.

| Funkce | Jak se to ověřilo | Doklad |
| --- | --- | --- |
| Databázová migrace | 20 kontrol v SQL editoru po aplikaci | otisk C1 `918a0acc…` souhlasí se zálohou, verze `20261225090000`, 43 migrací v registru |
| Záloha je obnovitelná | obnova do odděleného prostředí a porovnání | **12 z 12 otisků** souhlasí (16) |
| Nasazený commit | endpoint existuje jen v `ea344ac` a odpovídá | `origin/main` = `ea344ac`, endpoint vrací 401 |
| Ochrana plánovače | pět sond na produkční endpoint | bez tajemství 401, špatné tajemství 401, hlavička mimo pořadí 401, `?secret=` 401, `POST` 405 |
| **Odmítnutí špatného klíče** | nechtěný, ale skutečný ostrý pokus 27. 12. v 10:41 | `curl: (22) … error: 401` v žurnálu |
| Obsah tří e-mailů akce | SHA-256 těla, předmětu, náhledu a odesílatele | **bajtová shoda** se zdrojovými kampaňovými e-maily (19) |
| Konfigurace pravidel po přepnutí | zpětné načtení všech devíti pravidel z API | tři změněná mají `send_email`, ostatní beze změny |
| **Odeslání uvítacího e-mailu** | skutečné odeslání na testovací kontakt, odečtené ze záznamů o doručení | **právě jeden** e-mail při prvním i opakovaném přidání štítku, u všech tří produktů |
| Kampaň se nepřeplánovala | registrace kontaktu před a po | totéž id registrace, tentýž `lastStepScheduledDate` |
| Plánovač běží každých pět minut | žurnál systemd | kola 11:10:16 a 11:15:16, rozestup **5 min 0 s**, 0 selhání |
| Tep se zapisuje a zobrazuje | karta administrace před a po kole | „neozval se 21 → 22 minut" → po kole **„Nic nečeká na zásah"** |
| Integrace po nasazení | administrace přihlášeným prohlížečem | tři štítky nalezené, 12 událostí, všechny Dokončeno |
| Úklid po testech | API Systeme.io | 9 štítků, 9 kampaní, 9 pravidel, žádný testovací objekt |
| Zabezpečení nových tabulek | dotaz veřejným klíčem | `HTTP 401 permission denied` u tepu i u událostí |
| **Závěrečná kontrola databáze** | jeden dotaz nad třemi tabulkami v SQL editoru | **5 z 5 OK**: 0 nerozhodnutých doručení, 1 řádek tepu a ten aktuální, 0 prošlých zámků, 0 čekajících opakování, 12 událostí `legacy` |
| **Celá cesta od webhooku SimpleShopu** | dvě testovací objednávky 27. 12. (153111 a 153112) | obě **Dokončeno na první pokus**: ověření platby, zápis události, klient, zakázka, nákup, čtyřtýdenní období, štítek, automatizace (24) |
| **Navázání obnovy na předchozí podporu** | testovací objednávka 153112 po uzavření čtyř týdnů | období **24. 1. – 20. 2. 2027** = konec předchozí + 1 den, pak 28 dní; **tentýž klient**, původní zakázka označená „Pokračování vytvořeno" |
| **Pojistka proti obnově bez historie** | testovací objednávka 153112 bez předchozí konzultace | **Trvalá chyba** `renewal_without_previous_consultation`, 1 pokus, bez opakování, nic rozdělaného v Systeme.io |
| **Větev Fit Talíře se nedotkla** | živý odečet z API Fit Talíře přes administraci | 10 uživatelů, **ani jeden** není testovací účet |

---

## B. Simulované scénáře

Tady se měřilo něco, co zastupuje skutečnou situaci. Výsledek platí
**pro tu zástupnou cestu** — a kde se liší od skutečné, je to napsané.

| Scénář | Čím se zastoupil | Co to neprokazuje |
| --- | --- | --- |
| **První nákup** | ruční přidání štítku kontaktu, který ho neměl | cestu od SimpleShopu — **tu doložily až testovací objednávky 27. 12.** (24) |
| **Opakovaný nákup** | ruční cyklus odebrat → přidat štítek | totéž; sám cyklus ale odpovídá tomu, co dělá nasazený procesor |
| **Produkční migrace nanečisto** | skutečný PostgreSQL 18.7 mimo produkci, 65 kontrol | nic — produkční běh pak proběhl a 20/20 kontrol souhlasilo |
| **Restart serveru** | stav jednotek: `enabled`, symlink v `timers.target.wants`, `WantedBy`, značka v `/var/lib/systemd/timers` | že server po skutečném restartu nabootuje jinak; restartovat produkci jsme nechtěli |
| **Výpadek plánovače** | dvacet minut bez kola mezi ručním během a zapnutím časovače | skutečný výpadek za provozu (síť, výpadek administrace) |

Dvě poznámky k prvním dvěma řádkům. Odeslání e-mailu v nich **skutečné
bylo** — simulovaný byl nákup, ne zpráva. A cyklus odebrat → přidat není
vymyšlený: je to přesně to, co nasazený procesor u každého nákupu dělá
(`lib/integrations/processor.ts`).

---

## C. Zbývající omezení

| Omezení | Proč |
| --- | --- |
| **Konverze v GA4 a Meta Ads** nejsou ověřené | prokáže je jedině první skutečná placená objednávka; testovací doklad se do obou kanálů schválně nedostane (22, oddíl 5) |
| **Předání bonusového přístupu do Fit Talíře** při nákupu osobního rozboru (153110) není ověřené | ten produkt jsme schválně neobjednali, aby se audit Fit Talíře nedotkl; doložené je jen čtení kódu — `lib/integrations/fittalir.ts` mapuje na Fit Talíř jediný produkt a je to právě tenhle — a negativní odečet, že obě testovací objednávky do Fit Talíře nesáhly |
| **„Automatizace spuštěna" neznamená „odesláno"** | veřejné API Systeme.io nemá o odeslaných e-mailech žádný zdroj; administrace to schválně nepředstírá (`lib/integrations/display.ts`) |
| **TEST režim u čtyř produktů** nelze ověřit zvenčí | SimpleShop ho ve formuláři neoznačuje; zůstává na vizuální kontrole |
| **`measurement_status = 'sent'`** u testovacího dokladu | znamená jen „web nákup převzal"; zahození se děje až za tou odpovědí |
| **E-mail `TEST-T7`** nejde smazat | Systeme.io mazání e-mailů akce nenabízí |
| **Identifikátory skutečných objednávek** jsou v dokumentaci nahrazené | devět ostrých nákupů je vedeno jako N1–N9; převodní tabulka v repozitáři není (25, oddíl I) |
| **Administrace nemá zálohy** | Supabase Free: žádné automatické zálohy ani PITR; záloha před migrací byla ruční |
| **Dvě uložené hodnoty `CRON_SECRET`** | jedna z nich nefunguje; stojí za to ji označit |

---

## D. Co zbývá udělat

| Co | Kde | Pozn. |
| --- | --- | --- |
| Vypnout TEST režim u 153111 a 153112, ověřit 153110 a 164538 | SimpleShop | bod R1; zvenčí se ověřit nedá |
| Rozhodnout o smazání testovacího klienta (zůstal bez služby) | administrace | smazání je možné a bezpečné, viz 21, oddíl 8 |
| Export objednávek od 7. 12. | SimpleShop | z dřívějších etap |
| Ruční úprava e-mailu č. 19, rozhodnutí o odkazu na WhatsApp | Systeme.io | z dřívějších etap |
| Aktivace připravených e-mailů | Systeme.io | podle tvého rozhodnutí ručně |
| Označit neplatnou druhou uloženou hodnotu `CRON_SECRET` | VPS | ať příště nestojí hodinu hledání |

Kroky „NOVÝ NÁVRH 01" (6438075, 6438222, 6438232) **neaktivovat** — jsou to
nehotové návrhy a 6438223 je doslovný duplikát aktivního kroku (14).

---

## E. Stav repozitářů

| Repozitář | Stav |
| --- | --- |
| `admin-fit-bez-casu` | čistý, shodný s originem, commit `ea344ac` |
| `fit-bez-casu-web` | čistý; dokumentace auditu zařazena jedním commitem na `main`, **zatím nevypushovaná** |

Push na `main` spustí ve Vercelu produkční nasazení webu. Dokumenty se do
sestavení nepromítají — build z `reports/` nic nečte — ale je to produkční
událost, tak čeká na tvoje slovo.
