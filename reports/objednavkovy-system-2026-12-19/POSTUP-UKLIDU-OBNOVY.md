# Postup úklidu po testu obnovy 4týdenní podpory

Doklady **TEST00005 / 13654122** (první 4týdenní podpora, produkt 153111)
a **TEST00007 / 13654780** (obnova, produkt 153112), testovací klient
**David Test Obnova**, `davidkrulisek+obnova1222@gmail.com`, 22. 12. 2026.

> **Schváleno a provedeno 22. 12. 2026.** Výsledky jsou na konci dokumentu.

---

## 1. Záloha — ověřeno, platí

`~/prace/test-obnovy-2026-12-22/zaloha/`, mimo databázi i mimo git, práva `600`.

| Soubor | Co je uvnitř |
| --- | --- |
| `zaloha-2026-12-22.json` | všech **21 řádků** z 8 tabulek, všechny sloupce |
| `zaloha-2026-12-22-citelna.json` | tatáž data odsazená |
| `obnova-2026-12-22.sql` | obnovovací skript v transakci |
| `kontrolni-otisky.txt` | md5 každého řádku zvlášť |
| `OVERENI.md` | jak vznikla a čím je ověřená |

### Co bylo ověřeno

| Kontrola | Výsledek |
| --- | --- |
| Úplnost přenosu | SHA-256 v prohlížeči i nad složeným souborem `8db66a5c…a315` — shoda na bajt |
| Platnost JSON | ano, 8 polí tabulek, 21 řádků |
| Soulad se schématem | všech 8 tabulek přetypováno zpět (`jsonb_populate_recordset`) a porovnáno otiskem — **SHODA** |
| Poznámky, úkoly, odkazy klienta | 0 — v záloze tedy nemohou chybět |
| **Nezměnilo se něco od pořízení zálohy?** | **Ne.** Ověřeno 22. 12. v 17:12: u všech 8 tabulek sedí počet řádků i `created_at` a `updated_at` na hodnoty ze zálohy |

Poslední zápis do kterékoli z těch tabulek je `13:18:17` UTC — okamžik, kdy
doběhlo zpracování obnovy. Od té doby se jich nic nedotklo.

### Co záloha nepokrývá a proč

* `webhook_deliveries` (3 + 3 řádky) — úklid je nemaže ani nemění. Tabulka
  navíc **z definice** neobsahuje osobní údaj: jen id dokladu, výsledek,
  korelační id a hash dotazu, bez e-mailu a bez celých query stringů.
* Fit Talíř — nevznikl tam žádný záznam (0 uživatelů, 0 oprávnění).
* SimpleShop a Systeme.io — cizí systémy, zálohovat je nelze.

**Co tím prokázané není:** že by `INSERT` ze zálohy skutečně prošel přes cizí
klíče v okamžiku obnovy. Obnova ze zálohy **nebyla prakticky provedena** —
na Supabase Free není kam ji nahrát a heslo k databázi není k dispozici.
Skript proto běží v transakci a při jakékoli chybě se celý vrátí zpět.

---

## 2. Závislosti a pořadí — `continuation_case_id`

**Žádný cizí klíč mezi těmito tabulkami nekaskáduje.** Všechny jsou
`on delete restrict`, takže špatné pořadí skončí chybou — což je pojistka,
ne komplikace.

Rozhodující je tahle vazba:

```
workflow 1. období  ──continuation_case_id──▶  zakázka obnovy
(f73ba3b7…)                                   (82a47a6b…)
```

Z toho plyne tvrdé omezení: **zakázku obnovy nelze smazat, dokud existuje
workflow prvního období.** Pořadí je proto závazné:

```
1. email_consultation_weeks      (8 řádků, obě období)
2. email_consultation_workflows  (2 řádky — tím padne i continuation_case_id)
3. integration_webhook_events    (jen vynulovat vazby, NEMAZAT)
4. service_purchases             (2 řádky)
5. service_cases                 (2 řádky, obě období naráz)
6. service_clients               (1 řádek, až úplně nakonec)
```

### Ručně se to dělat nemá a nemusí

Administrace má na přesně tenhle případ hotové bezpečné mazání
(`supabase/migrations/20260802133000_delete_test_client_service_data.sql`).
Funkce `service_case_deletion_chain()` si řetěz dohledá sama — rekurzivně,
v obou směrech — takže **ať se začne od kterékoli ze dvou zakázek, vyjde
stejná dvojice.** Ověřeno: `retez_z_prvni=2`, `retez_z_druhe=2`.

Celé mazání proběhne **v jedné transakci** a v pořadí uvedeném výše. Navíc si
po každém kroku kontroluje počty a při neshodě celé skončí chybou
`service_delete_conflict` a vrátí se.

### Z SQL konzole to nejde

Volání těch funkcí z konzole skončí na `active_admin_required` — vyžadují
přihlášeného aktivního administrátora a `auth.uid()` je v konzoli prázdné.
**Mazání musí proběhnout z administrace.** To je záměr, ne překážka.

### Způsobilost ověřena

Bezpečné mazání si před zápisem kontroluje šest podmínek. Všechny platí
(ověřeno 22. 12. v 17:12, pouze čtením):

| Podmínka | Stav |
| --- | --- |
| nákupů u klienta | 2 |
| z toho `is_test = true` | **2** |
| z toho **ostrých** | **0** ← jinak se mazání zablokuje |
| `provider` i `source` = `simpleshop` | 2 |
| události `status = completed` | 2 |
| události `admin_provisioned_at` vyplněné | 2 |
| události už jednou uklizené | 0 |
| vazby nákup ↔ událost sedí na všechny tři sloupce | 2 |
| zakázky nepodporovaného typu | **0** |
| poznámky / úkoly / odkazy / hodnocení | 0 / 0 / 0 / 0 |

---

## 3. Administrace — přesný postup pro majitele

### Doporučená cesta: jedním krokem od klienta

Jedna transakce, jeden auditní záznam, žádný mezistav.

**Krok 1.** Otevřít
`https://admin.fitbezcasu.cz/clients/65265afc-a0c0-41c6-9565-9c0bc13ed15a`

**Krok 2.** Nahoře v řádku tlačítek — vedle „Připravit e-mail", „Upravit"
a archivace — kliknout na červené
**„Trvale smazat klienta a testovací data"**.

**Krok 3.** V dialogu „Trvale smazat klienta a jeho testovací data?"
zkontrolovat shrnutí. Musí ukazovat **2 služby** a **2 testovací nákupy**.

**Krok 4.** Do políčka napsat přesně **`SMAZAT VŠE`** (s mezerou, s diakritikou)
a potvrdit.

Pokud by se místo toho objevilo jen `SMAZAT`, znamená to, že klient už nemá co
mazat — pak je něco jinak, než jsme ověřili, a je potřeba se zastavit.

### Záložní cesta: po zakázkách

Kdyby první cesta z jakéhokoli důvodu nešla:

**Krok A.** `https://admin.fitbezcasu.cz/email-consultations/154afe1d-0c3e-4b0a-b4c2-98f0121d6fe2`
→ v řádku tlačítek nahoře, za archivací, bude červené
**„Trvale smazat celý testovací řetězec"**, potvrzení
**`SMAZAT VŠE`**. Smaže **obě období naráz** — jinak to kvůli
`continuation_case_id` ani nejde.

**Krok B.** Teprve potom klient podle kroků 1–4 výše, tentokrát s potvrzením
**`SMAZAT`** (klient už bude prázdný).

Na zakázku obnovy (`82a47a6b…`) klikat nemusíte — řetěz se dohledá z obou
stran stejně.

### Co bezpečné mazání samo zachová

Záznamy o zpracování webhooků **se nemažou**. Mazání u nich jen:

* vynuluje `service_client_id`, `service_case_id`, `service_purchase_id`,
* vynuluje `admin_provisioned_at`,
* zapíše `admin_cleanup_completed_at = now()` a
  `admin_cleanup_reason = 'test_data_deleted'`.

Zůstane tedy `status = completed`, `measurement_status = sent`, štítky
2114132 a 2115355, produkty 153111 a 153112 a počty pokusů — tedy celý
technický důkaz, že obnova proběhla.

Mazání si o sobě zapíše řádek do `admin_deletion_audit_log` s důvodem
`test_client_cleanup` a `is_test = true`.

---

## 4. Měřicí záznamy — odstranění osobních údajů

Konverze i události **zůstávají**. Odstraní se z nich jen identifikátory
osoby. Spustit **až po úspěšném mazání v administraci**, v SQL editoru
projektu `usuhuricohbyqpnwtmkq`:

```sql
begin;

update public.checkout_attribution
set client_ip = null,
    client_user_agent = null,
    ga_client_id = null,
    ga_session_id = null,
    fbp = null,
    fbc = null
where document_id in (13654122, 13654780);

update public.integration_webhook_events
set customer_email_hash = null,
    systeme_contact_id = null
where external_document_id in ('13654122', '13654780');

commit;
```

Musí ohlásit **2 a 2 řádky**. Všechny dotčené sloupce jsou `null`-ovatelné,
žádné omezení to neporuší.

### Co konkrétně zmizí

| Tabulka | Sloupec | Co to bylo |
| --- | --- | --- |
| `checkout_attribution` | `client_ip` | IP adresa kupujícího, u obou objednávek stejná |
| | `client_user_agent` | prohlížeč a systém kupujícího |
| | `ga_client_id` | identifikátor GA4, u obou objednávek stejný |
| | `ga_session_id` | identifikátory relací GA4, u každé objednávky jiný |
| | `fbp` | identifikátor Mety z cookie pixelu |
| | `fbc` | už teď `NULL` (bez `fbclid`) |
| `integration_webhook_events` | `customer_email_hash` | SHA-256 e-mailu, 64 znaků |
| | `systeme_contact_id` | `460161348` |

Konkrétní hodnoty tu schválně nejsou. Odstraňovaly se z databáze právě proto,
že to jsou osobní a pseudonymní identifikátory — vypsat je do reportu by ten
úklid zrušilo. Kdo je potřebuje dohledat, najde je v záloze mimo repozitář.

### Co zůstane a proč

* **souhlasy** `consent_analytics` / `consent_marketing` / `consent_recorded_at`
  — doklad o tom, že souhlas padl, ne identifikátor osoby,
* **čísla dokladů, `transaction_id`, `simpleshop_order_uuid`** — majitel je
  chtěl kvůli dohledatelnosti zachovat už u předchozího testu,
* `product_key`, `value`, `currency`, `referrer`, `landing_path`, `utm_source`
  — měřicí fakta bez vazby na osobu,
* **`attribution_checkout_id`** v konverzi — spojka na nákupní proces, ne na
  člověka; bez ní by řádek ztratil smysl,
* `is_test = true` a obě měření `skipped_test` s `0` pokusy a prázdným
  `sent_at` — důkaz, že se do GA4 ani do Mety nic neodeslalo.

### JSON sloupce

Ani jedna ze čtyř dotčených tabulek **nemá sloupec typu `json` nebo `jsonb`**.
Ověřeno čtením definic i obsahu všech 21 zálohovaných řádků — žádný vnořený
objekt s e-mailem, jménem ani identifikátorem tam není.

Pozornost si zaslouží `admin_deletion_audit_log.deletion_summary`, který si
bezpečné mazání samo zapíše. Nese jen počty, id entity, důvod a čas — žádné
jméno ani e-mail. Zůstane nedotčený, je to technický důkaz o provedeném
mazání.

---

## 5. Systeme.io — jen majitel, z tohoto serveru přístup není

| Údaj | Hodnota |
| --- | --- |
| Kontakt | `460161348`, `davidkrulisek+obnova1222@gmail.com` |
| Štítek 1 | `2114132` = `zakaznik-4-tydny-podpory` |
| Štítek 2 | `2115355` = `zakaznik-obnova-4-tydny-podpory` |
| Odeslané e-maily | 3 (ověřeno vizuálně majitelem) |

**Důležité upozornění:** odebrání štítku **nezruší přihlášení ke kampani.**
Systeme.io přihlášení k odběru neváže na štítek a přečíst ho přes API ani
nejde. Odebrat štítek tedy naplánované e-maily nezastaví.

Spolehlivě to zastaví až **smazání kontaktu**. Doporučené pořadí:

1. **Odebrat oba štítky** — zabrání novému zařazení do kampaní.
2. **Zrušit naplánované e-maily** u kontaktu ručně v jeho detailu
   (sekce s naplánovanými zprávami), pokud tam nějaké čekají.
3. **Smazat kontakt** — tím padne i zbytek.

Krok 3 sám o sobě stačí; kroky 1 a 2 jsou pojistka pro případ, že by se
mezitím spustila kampaň.

---

## 6. SimpleShop — nechat

Doklady **TEST00005 / 13654122** a **TEST00007 / 13654780** zůstávají.
Jsou v testovací řadě a do výkazů nevstupují. Majitel to tak určil.

---

## 7. Fit Talíř — nic se nemaže

Test obnovy nevytvořil ve Fit Talíři žádný záznam: 0 uživatelů, 0 oprávnění.
Ověřeno po první objednávce i po obnově. Do jeho databáze se nesahá.

---

## 8. Kontrola po úklidu

Až bude hotovo, proběhne závěrečná kontrola **pouze pro čtení**:

1. **Cíleně podle primárních klíčů ze zálohy** — klient, obě zakázky, obě
   workflow, osm týdnů, oba nákupy. Všechno musí vyjít na nulu.
2. **Plošné hledání přes všechny základní tabulky obou schémat**
   (`query_to_xml` nad `x::text`, tedy včetně obsahu jsonb) na: testovací
   e-mail, jméno „Test Obnova", id kontaktu `460161348`, hash e-mailu,
   obě čísla dokladů, `TEST00005` i `TEST00007`.
3. **Ověření, že zbylo přesně to, co zbýt mělo** — po jednom řádku
   v `checkout_attribution`, `conversion_events`
   a `integration_webhook_events` na každý doklad, plus log v
   `webhook_deliveries`, všechno bez identifikátorů.
4. **Ověření, že se nedotklo ničeho cizího** — souhrnné počty klientů,
   zakázek, workflow a konverzí proti stavu před testem.
5. **Fit Talíř** — že tam pořád nic není.

Očekávané hodnoty pro bod 4 — výchozí stav před testem a to, co po úklidu
vědomě zůstane:

| Tabulka | Před testem | Po úklidu | Proč |
| --- | --- | --- | --- |
| klienti | 11 | **11** | testovací klient smazán |
| zakázky | 9 | **9** | obě období smazána |
| workflow | 5 | **5** | obě workflow smazána |
| týdny podpory | 20 | **20** | všech 8 smazáno |
| události webhooku | 10 | **12** | obě **zůstávají** jako technický důkaz |
| konverze | 12 | **14** | obě **zůstávají**, `is_test = true` |
| nákupní procesy (atribuce) | 35 | **37** | obě **zůstávají** bez identifikátorů |
| nákupy (`service_purchases`) | — | **0 testovacích** | oba smazány |


---

# Provedeno 22. 12. 2026 ✅ DOKONČENO

## Administrace — majitel, 19:39

Majitel použil doporučenou cestu: jediné smazání od klienta. Audit o tom nese
jeden řádek:

```
service_client / test_client_cleanup  is_test=true  22.12. 19:39
```

Kontrola po mazání, pouze pro čtení:

```
SMAZANO: klient=0 zakazky=0 zakazky_klienta=0 workflow=0
         tydny=0 nakupy=0 nakupy_dle_dokladu=0
```

### Žádné osiřelé vazby

Nekontroloval jsem jen testovací řádky, ale **celou databázi** — jestli
mazání nenechalo viset něco jiného:

```
OSIRELE CELKOVE: workflow_bez_klienta=0  workflow_bez_zakazky=0
                 workflow_se_slepym_pokracovanim=0  tydny_bez_workflow=0
                 zakazky_bez_klienta=0  nakupy_bez_klienta=0
                 nakupy_bez_zakazky=0
```

Sedm kontrol, všechny na nule. `workflow_se_slepym_pokracovanim` je ta
podstatná: hlídá, že nezůstalo workflow ukazující `continuation_case_id` na
neexistující zakázku. Právě to byla nejrizikovější vazba celého úklidu.

### Souhrny zpátky na stavu před testem

| Tabulka | Před testem | Po úklidu | |
| --- | --- | --- | --- |
| klienti | 11 | **11** | ✅ |
| zakázky | 9 | **9** | ✅ |
| workflow | 5 | **5** | ✅ |
| týdny podpory | 20 | **20** | ✅ |
| události webhooku | 10 | **12** | ✅ obě zůstávají záměrně |
| konverze | 12 | **14** | ✅ obě zůstávají záměrně |
| nákupní procesy | 35 | **37** | ✅ obě zůstávají záměrně |

## Odstranění identifikátorů

Jedna transakce, dva příkazy, klíčované výhradně na doklady 13654122
a 13654780:

```
UPRAVENO atribuce=2 udalosti=2
```

Přesně dva a dva řádky. Žádný jiný se nezměnil.

### Výsledný stav

```
UDALOST 13654122 | stav=completed mereni=sent uklid=test_data_deleted
                   pokusu=1 mer_pokusu=1 stitek=2114132 produkt=153111
                   sluzba=email_consultation
                || hash=NULL kontakt=NULL klient=NULL zakazka=NULL nakup=NULL

UDALOST 13654780 | stav=completed mereni=sent uklid=test_data_deleted
                   pokusu=1 mer_pokusu=1 stitek=2115355 produkt=153112
                   sluzba=email_consultation_renewal
                || hash=NULL kontakt=NULL klient=NULL zakazka=NULL nakup=NULL

KONVERZE 13654122 | 4tydenni-podpora 990 CZK tx=TEST00005 is_test=true
                  | GA4 skipped_test pokusu=0 odeslano=NIKDY
                  | META skipped_test pokusu=0 odeslano=NIKDY

KONVERZE 13654780 | obnova-4tydenni-podpory 990 CZK tx=TEST00007 is_test=true
                  | GA4 skipped_test pokusu=0 odeslano=NIKDY
                  | META skipped_test pokusu=0 odeslano=NIKDY

ATRIBUCE 13654122 | ga_client=NULL ga_session=NULL fbp=NULL fbc=NULL
                    ip=NULL ua=NULL
                 || zustalo: 4tydenni-podpora 990 CZK ANA=true MKT=true
                    uuid=2ff59e2f-1599-4d5b-af17-5833f5ccb69a

ATRIBUCE 13654780 | ga_client=NULL ga_session=NULL fbp=NULL fbc=NULL
                    ip=NULL ua=NULL
                 || zustalo: obnova-4tydenni-podpory 990 CZK ANA=true MKT=true
```

Všech sedm bodů zadání sedí: oba webhooky `completed`, obě měření `sent`,
oba úklidy `test_data_deleted`, obě konverze `is_test=true`, GA4 i Meta
`skipped_test` s nula pokusy a prázdným `sent_at`.

## Plošná kontrola zbytků

48 základních tabulek schématu `public` (administrace i web dohromady),
hledáno přes `x::text`, tedy včetně obsahu jsonb, na sedm vzorků: testovací
e-mail, jméno „Test Obnova", id kontaktu `460161348`, hash e-mailu, IP
adresu, GA4 `client_id` a Meta `fbp`.

**Z testu nezbyl jediný identifikátor.**

### Jeden nález, který do tohoto testu nepatří

Hledání na IP adresu vrátilo jeden řádek v `checkout_attribution`. Není
z tohoto testu:

```
checkout_id=55fea993...  produkt=vanocni-kucharka  doklad=ZADNY
vznik=13.12.2026 22:40   ga_client=vyplneno fbp=vyplneno ua=vyplneno
```

Je z **13. 12. 2026**, patří k Vánoční kuchařce a nikdy nedostal číslo
dokladu — objednávka z něj nevznikla. Se stejnou IP se potkává jen proto,
že u ní seděl tentýž člověk. **Nesahal jsem na něj**: zadání znělo
výhradně na doklady 13654122 a 13654780.

Pro úplnost: IP adresu má vyplněnou **23 z 37** nákupních procesů. Jsou to
běžné záznamy návštěvnic s marketingovým souhlasem, ne pozůstatek testu.

## Co po dokladech zůstalo

```
DOKLADY zustavaji v: checkout_attribution=2, conversion_events=2,
                     integration_webhook_events=2, webhook_deliveries=6
```

| Tabulka | Řádků | Proč zůstává | Osobní údaj |
| --- | --- | --- | --- |
| `integration_webhook_events` | 2 | důkaz, že webhook i měření proběhly | ne |
| `conversion_events` | 2 | `is_test=true`, do výkaznictví nevstupuje | ne |
| `checkout_attribution` | 2 | doklad o souhlasech a částce | ne |
| `webhook_deliveries` | 6 | doručovací log | ne, z definice tabulky |

## Fit Talíř — nedotčený

```
FIT TALIR zbytky: NIC NENALEZENO | prohledano tabulek: 35
UCTY:   uzivatelu s obnova1222=0 | celkem uzivatelu=10
NAROKY: grantu pro oba doklady=0 | celkem grantu=41 celkem opravneni=18
POSLEDNI AKTIVITA: grant=21.12.2026 19:53
                   opravneni=19.12.2026 11:20  ucet=19.12.2026 11:20
```

Poslední účet i poslední oprávnění jsou z 19. 12., poslední nárok z 21. 12.
— tedy před testem obnovy. Test tam nic nevytvořil a úklid tam nic nemazal.

## TEST režim — vypnutý všude

Ověřeno stažením veřejných formulářů:

| Produkt | Klíč | Výskytů „TEST" | Cena | ID |
| --- | --- | --- | --- | --- |
| 4týdenní podpora | `KbKeK` | **0** | 990,00 | 153111 |
| Obnova 4týdenní podpory | `AaQ83` | **0** | 990,00 | 153112 |
| Osobní rozbor jídelníčku | `yXnNB` | **0** | 490,00 | 153110 |
| Vánoční kuchařka | `LrpNl` | **0** | 197,00 | 164538 |

## Data skutečných zákazníků

Nedotčená. Zápis se týkal **čtyř řádků** klíčovaných na dvě testovací čísla
dokladů; mazání proběhlo z administrace přes bezpečné mazání, které
produkční nákup zablokuje. Souhrny jsou zpátky na hodnotách před testem
a v celé databázi nezůstala jediná osiřelá vazba.

## Záloha

`~/prace/test-obnovy-2026-12-22/zaloha/` zůstává mimo repozitář, práva `600`.
Obsahuje osobní údaje testovacího klienta, takže **do Gitu nepatří a není
v něm**. Smaže se, až pomine potřeba obnovy.
