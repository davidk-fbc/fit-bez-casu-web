# Závěrečný report — produkční nasazení 25.–27. 12. 2026

Uvítací e-mail po nákupu se přestal doručovat přes kampaň a začal chodit
přímou akcí automatizačního pravidla. K tomu plánovač, který každých pět
minut dořeší rozpracované objednávky.

Podrobnosti každé etapy jsou v dokumentech 15–20, časování kampaní ve 14,
celý plán ve 13.

## 1. Proč se to dělalo

Test T7 ukázal dvě vady původního řešení:

* **opakovaný legitimní nákup** (zákaznice si podporu koupí znovu) uvítací
  e-mail **nedoručil** — kampaň už kontakt jednou prošla a podruhé ho
  nespustila,
* u **prvního** nákupu hrozil naopak e-mail **dvakrát**, kdyby se obě cesty
  překryly.

Varianta B obojí řeší: e-mail posílá pravidlo přímou akcí při každém přidání
štítku, kampaňový krok je deaktivovaný.

## 2. Etapy a jejich doklady

| # | Etapa | Doklad |
| --- | --- | --- |
| 1 | Záloha před migrací | 12 otisků, obnova ověřena (15, 16) |
| 2 | Produkční migrace | 20/20 kontrol, otisk C1 `918a0acc…`, verze `20261225090000`, 43 migrací v registru (17) |
| 3 | Nasazení administrace | commit `ea344ac`, endpoint plánovače 401, integrace beze změny (18) |
| 4 | Tři e-maily akce | obsah **bajtově shodný** se zdrojovými, včetně předmětu, náhledu a odesílatele (19) |
| 5 | Přepnutí doručování | tři produkty, nejdelší okno bez doručování **2 vteřiny** (19) |
| 6 | Plánovač na VPS | dvě pravidelná kola s rozestupem 5 min 0 s, 0 selhání (20) |
| 7 | Závěrečné ověření | tenhle dokument |

## 3. Co to udělalo zákaznicím

**Nic viditelného.** Uvítací e-mail přichází stejný, od stejného odesílatele,
ve stejnou chvíli po nákupu. Mění se jen to, co ho odesílá.

Doloženo živým testem na testovacím kontaktu (etapa 5): první i opakovaný
nákup u všech tří produktů doručil **právě jeden** uvítací e-mail, pokaždé se
správným předmětem. Registrace v kampani se přitom nezměnila — navazující
kroky se nepřeplánovaly.

Počty kontaktů na krocích kampaní proti stavu z 25. 12.:

| Kampaň | Krok | 25. 12. | 27. 12. | Poznámka |
| --- | --- | --- | --- | --- |
| 1169498 | 6093250 (aktivní) | 2 | **2** | beze změny |
| 1169499 | 6093822 (aktivní) | 4 | **4** | beze změny |
| 1169939 | 5936354 (deaktivovaný) | 3 | 0 | viz níže |

U deaktivovaného kroku hlásí Systeme.io nulu — stejně jako u všech ostatních
deaktivovaných kroků, i těch, které byly prázdné už předtím. **Ten údaj tedy
neříká, že by někdo o něco přišel, ale ani to nevyvrací.** Co platí
nezávisle na něm: ten krok měl prodlevu 0 vteřin, takže ho ty tři zákaznice
dávno dostaly, a žádný další krok za ním v kampani není. Nebylo tedy co
doručit.

## 4. Čím je to doložené

* **Nasazený commit:** endpoint `/api/cron/integrations/sweep` existuje jen
  v `ea344ac`; odpovídá, takže běží ten build.
* **Ochrana endpointu:** bez tajemství, se špatným tajemstvím i hlavičkou
  mimo pořadí vrací **401**, `POST` vrací 405. Potvrdil to i nechtěný
  produkční test 27. 12. v 10:41, kdy plánovač běžel se špatným klíčem.
* **Obsah e-mailů:** SHA-256 těla, předmětu, náhledu a odesílatele shodné se
  zdrojovými kampaňovými e-maily.
* **Plánovač:** kola v 11:10:16 a 11:15:16 — rozestup 5 min 0 s, obě
  `Finished`, 0 selhání po zapnutí.
* **Tep v databázi:** karta administrace přešla z „neozval se 22 minut" do
  „Nic nečeká na zásah" do dvou minut po kole. Prázdný tep by nehlásil nic,
  takže ten přechod může znamenat jen zápis a jeho aktualizaci.
* **Odolnost:** `enabled`, symlink v `timers.target.wants`, systémová
  jednotka v `system.slice` — na přihlášení nezávisí, restart přežije.
* **Závěrečná kontrola databáze (27. 12.):** jeden dotaz nad třemi tabulkami,
  **5 z 5 hodnocených kontrol OK** — žádná dokončená objednávka
  s nerozhodnutým uvítacím e-mailem, právě jeden řádek tepu a ten aktuální,
  žádný prošlý zámek, žádné čekající opakování. Všech **12 evidovaných
  událostí** je historických (`legacy`); od nasazení tedy zatím neprošla
  žádná objednávka a první `triggered` vyrobí teprve testovací objednávka.

## 5. Co zbývá majiteli

| Co | Proč to nejde udělat za tebe |
| --- | --- |
| **Vypnout TEST režim** u produktů 153111 a 153112, zkontrolovat 153110 a 164538 | SimpleShop TEST režim ve formuláři neoznačuje; zvenčí se ověřit nedá |
| Export objednávek od 7. 12. | Z dřívějších etap. |
| Ruční úprava e-mailu č. 19, rozhodnutí o odkazu na WhatsApp | Z dřívějších etap. |
| Označit neplatnou druhou uloženou hodnotu `CRON_SECRET` | Dvě uložená tajemství, z nichž jedno nefunguje, stojí příště hodinu hledání. |

### Co testovací objednávky prokázaly a co ne

Tři testovací objednávky 27. 12. (podrobně ve 22 a 24) posunuly hranici
ověřeného. **Objednávkový proces je doložený celý**: ověření platby u
SimpleShopu, zápis události, založení klienta, zakázky, nákupu a
čtyřtýdenního období, přiřazení štítku, spuštění automatizace, skutečné
doručení právě jednoho uvítacího e-mailu a navázání obnovy na předchozí
podporu — vždy **dokončeno na první pokus**. Doložená je i pojistka, která
obnovu bez předchozí konzultace zastaví.

**Dvě věci ověřené pořád nejsou**, a je mezi nimi a vším výše rozdíl:

* **Ostré měření konverzí v GA4 a Meta Ads.** Testovací doklad se do obou
  kanálů schválně nedostane, takže o ostrém měření neříká nic. Prokáže ho
  jedině první skutečná placená objednávka.
* **Předání bonusového přístupu do Fit Talíře** při nákupu osobního rozboru.
  Ten produkt jsme objednat nesměli, aby se audit Fit Talíře nedotkl.
  Doložené je jen čtení kódu a negativní odečet: obě testovací objednávky do
  Fit Talíře nesáhly a jeho seznam uživatelů se nezměnil.

**Nové e-maily zůstávají neaktivní** podle tvého rozhodnutí aktivovat je
ručně. Kroky „NOVÝ NÁVRH 01" (6438075, 6438222, 6438232) neaktivovat —
podrobnosti ve 14.

## 6. Návrat zpět

| Co se pokazí | Co udělat |
| --- | --- |
| Uvítací e-maily nechodí nebo chodí dvakrát | V Systeme.io aktivovat zpátky kampaňový krok a odebrat z pravidla akci „Poslat e-mail" |
| Plánovač zlobí | `sudo systemctl disable --now fit-bez-casu-integrace-sweep.timer` |
| Administrace se chová nečekaně | Rollback ve Vercelu na předchozí **build** |
| Migrace | Vracet není potřeba — nic nemaže a starý kód o nových sloupcích neví |

Jediné, co návrat neumí vzít zpět, jsou už odeslané e-maily.

## 7. Stav repozitářů

* `admin-fit-bez-casu` — pracovní strom **čistý**, shodný s originem,
  commit `ea344ac`.
* Identifikátory skutečných zákaznických objednávek jsou v dokumentaci
  nahrazené pseudonymy (25, oddíl I).
* `fit-bez-casu-web` — pracovní strom **čistý** a shodný s originem; dokumenty tohohle auditu
  jsou zařazené do repozitáře jedním commitem na `main`, který zatím **není
  vypushovaný**. Push spustí ve Vercelu produkční nasazení webu, i když se
  dokumenty do sestavení nepromítají.

## 8. Uzavření auditu (27. 12. 2026)

### Závěrečná databázová kontrola

Spuštěná majitelem v SQL editoru Supabase po úklidu testovacích dat.

| Kontrola | Výsledek |
| --- | --- |
| Rozpis stavů uvítacího e-mailu | `legacy = 12`, `triggered = 2`, `resolved_manually = 1` |
| Dokončená objednávka s nerozhodnutým e-mailem | **OK** (žádná) |
| Tep plánovače a jeho stáří | **OK** |
| Zámky po splatnosti | **OK** (žádné) |
| Události čekající na opakování | **OK** (žádné) |

Pět z pěti hodnocených kontrol OK. Rozpis sedí na očekávání z 25, oddílu D:
dvanáct historických událostí z doby před přímým doručováním, dvě dnešní
úspěšné testovací objednávky a jedna ručně dořešená.

Ta jedna je **původní neúspěšná testovací událost**, teď ve stavu `ignored`
**se zachovaným chybovým kódem** `renewal_without_previous_consultation`,
počtem pokusů, časy i dokladem. Zůstává tedy dokladem, že pojistka
zafungovala — jen přestala volat o pozornost.

### Stav administrace

Karta na stránce integrace hlásí po úklidu:

> **Nic nečeká na zásah** — Žádná objednávka není rozpracovaná a žádná
> uvítací zpráva nečeká na dořešení.

Konfigurační karta vedle ní drží „Všechny tři požadované štítky byly nalezeny
pod přesnými názvy". Událostí je **15** a obě testovací objednávky v nich
stojí jako Dokončeno — technická historie je celá.

### Testovací klient bez služby

Klient „David Test2026" zůstal po smazání zakázek v evidenci jako **„Bez
služby"**. Administrace u něj nabízí **„Trvale smazat klienta a testovací
data"** a dialog shrnuje, co by odešlo:

> Tato akce je nevratná. Klient, jeho ruční služby a ověřená testovací data
> budou trvale odstraněny. **Produkční historie tuto operaci vždy zablokuje.**
> Společně budou odstraněny: **0 služeb, 0 testovacích nákupů, 0 poznámek,
> 0 úkolů, 0 odkazů, 0 workflow a dalších servisních záznamů.**
> Pro potvrzení napiš `SMAZAT`.

Samé nuly — po klientovi nezbylo nic než jeho vlastní řádek. **Technickou
historii webhooků to ohrozit nemůže**, a to dvojím způsobem: integrační
události už na klienta nevedou (úklid zakázek jim vazbu vynuloval a zapsal
důvod `test_data_deleted`), a kdyby na něj některá ještě vedla, smazání
klienta by skončilo chybou `client_delete_conflict` místo toho, aby událost
strhlo s sebou. Funkce maže výhradně poznámky, úkoly, odkazy a řádek klienta;
nad tabulkou událostí jen drží zámek.

### Produkce a repozitáře k uzavření

| Co | Stav |
| --- | --- |
| `admin-fit-bez-casu` | pracovní strom **čistý**, shodný s originem |
| `fit-bez-casu-web` | pracovní strom **čistý**, dokumentace auditu **vypushovaná** na `main` běžným posunem bez přepisu historie |
| web.fitbezcasu.cz | odpovídá **200** |
| admin.fitbezcasu.cz | nepřihlášeně **200 na `/login`**, tedy brána drží |
| Plánovač na VPS | časovač **aktivní**, poslední běh v řádu desítek sekund, další do pěti minut |

Co z toho ověřit nejde: **které sestavení Vercel nasadil**. Push spustil
produkční nasazení webu, ale přístup do Vercelu nemám, takže jeho dokončení
dokládá jen to, že web dál odpovídá. Dokumenty se do sestavení nepromítají.

### Kontrola objednávek od 7. 12.

Porovnáním seznamu prodejů ve SimpleShopu s oběma evidencemi (26) vyšlo, že
po 7. 12. **neexistuje zákaznická objednávka Fit bez času, která by někde
chyběla**. Jediný skutečný nákup v tom období je kuchařka ze 7. 12. a ta je
v měření doručená do GA4 i Mety; všech sedm dalších dokladů jsou naše
testovací objednávky, všechny dohledané v administraci. Zbytek seznamu patří
Hraváriu nebo jde o majitelovy vlastní nákupy.

Výhrada: rozdělení stojí na částkách, protože seznam prodejů nezobrazuje
produkt. Uzavře ji až sloupec s produktem nebo export (26, oddíl 5).

Při té kontrole se opravilo dřívější tvrzení dokumentů 18 a 24: obnova
z 22. 12. nebyla zákaznická, byl to testovací doklad TEST00007.
