# Finální ověření objednávkového procesu

**Stav k 20. 12. 2026. Žádná objednávka ani platba nevznikla a v SimpleShopu,
Systeme.io, GA4, Metě ani v žádné produkční konfiguraci jsem nic neměnil.**

Cílem je prokázat celý řetěz od kliknutí na prodejní stránce až po konverzi
v GA4 a v Metě u obou služeb osobní podpory — *Osobního rozboru jídelníčku*
(153110) a *4týdenní podpory* (153111).

---

## Část 1 — Konfigurace: co je ověřené

| # | Co | Čím je to prokázané | Výsledek |
| --- | --- | --- | --- |
| 1 | Administrace načte **celou** konfiguraci měření | Webhook administrace odpovídá na dotaz s neplatným tokenem `401 {"status":"unauthorized"}`. Prostředí se parsuje **dřív** než se porovná token, a nové proměnné jsou povinné, jakmile je měření zapnuté — kdyby kterákoli chyběla nebo měla špatný tvar, vrátil by se `500`. | **✅ v pořádku** |
| 2 | `PURCHASE_MEASUREMENT_ENABLED`, `…_URL`, `…_SECRET` | Vercel → *admin-fit-bez-casu*. Všechny tři existují, rozsah **Production**, přidané ~3 h před posledním produkčním sestavením administrace. | **✅ existují** |
| 3 | `SIMPLESHOP_PRODUCT_OSOBNI_ROZBOR_ID`, `SIMPLESHOP_PRODUCT_4TYDENNI_PODPORA_ID` | Vercel → *fit-bez-casu-web*. Hledáno **přesným názvem** z kódu (`lib/purchases/products.ts`) — obě se našly, rozsah **Production**, přidané 19. 12. Dnešní produkční nasazení webu je tedy obsahuje. | **✅ existují, názvy sedí** |
| 4 | `SIMPLESHOP_PRODUCT_DIET_REVIEW_ID` ve Fit Talíři | Vercel → *fit-bez-casu*. Existuje, Production, přidaná 23. 9. Poslední produkční nasazení Fit Talíře je z 19. 12. večer (`b66494f`), tedy mnohem novější než ta proměnná — běžící verze ji má. | **✅ existuje** |
| 5 | Webhook Fit Talíře žije a má načtený `SIMPLESHOP_WEBHOOK_SECRET` | `GET /api/webhooks/simpleshop` bez tokenu → `401 {"status":"failed"}`; holá adresa → `400 unknown_event`. Konfigurace se načítá dřív než obojí, takže rozbitá by dala `500`. | **✅ v pořádku** |
| 6 | `FITTALIR_FANOUT_ENABLED`, `FITTALIR_WEBHOOK_URL`, `FITTALIR_SIMPLESHOP_WEBHOOK_SECRET` | Vercel → *admin-fit-bez-casu*. Všechny tři existují, Production, 23. 9. | **✅ existují** |

### Proč „existuje" není „je zapnuto"

Hodnoty jsou ve Vercelu uložené jako **citlivé**: u každé je zámek a položka
*Copy to Clipboard* je nedostupná. **Nepřečte je nikdo — ani majitel.**
A protože `true` i `false` projdou validací stejně, z existence proměnné
neplyne, že je příznak zapnutý.

Zbývají dvě cesty:

1. **Hodnotu přepsat** (Edit → napsat znovu → Save → **a nové nasazení**,
   protože běžící nasazení je neměnné a změna proměnné se do něj nedostane).
   To je zásah do produkční konfigurace.
2. **Nechat to prokázat testovací objednávkou.** Nestojí nic, nic nemění
   a odpověď je jednoznačná.

Doporučuju druhou. Testovací doklad se navíc do GA4 ani do Mety nedostane,
takže se tím statistiky nepoškodí.

---

## Část 2 — Co můžeš ověřit sám, hned a bez objednávky

### 2.1 Token a ID produktů na webu — jedním dotazem

Jediný dotaz rozliší **čtyři** různé stavy. Vezmi hodnotu
`SIMPLESHOP_WEBHOOK_TOKEN` (web) ze svých záznamů a dosaď ji za `<TOKEN>`:

```bash
curl -s -o /dev/null -w '%{http_code}\n' "https://web.fitbezcasu.cz/api/webhooks/simpleshop/osobni-rozbor-jidelnicku?token=<TOKEN>&id=1&id_product=153110"
```

```bash
curl -s "https://web.fitbezcasu.cz/api/webhooks/simpleshop/osobni-rozbor-jidelnicku?token=<TOKEN>&id=1&id_product=153110"
```

| Odpověď | Co to znamená |
| --- | --- |
| `404 {"ok":false}` | **Token nesedí.** |
| `503 {"ok":false,"error":"not_configured"}` | Token sedí, ale ID produktu na webu **chybí**. |
| `200 {"ok":false,"error":"product_mismatch"}` | Token sedí, ID produktu je nastavené, ale je **jiné** než 153110. |
| `503 {"ok":false,"error":"document_not_found"}` | **Token i ID produktu sedí.** Doklad číslo 1 neexistuje, a přesně to je ten důkaz. |

Totéž pro druhou službu — jiný slug, jiné ID:

```bash
curl -s "https://web.fitbezcasu.cz/api/webhooks/simpleshop/4tydenni-podpora?token=<TOKEN>&id=1&id_product=153111"
```

Nic se tím nevytvoří. Do `webhook_deliveries` přibude jeden diagnostický
řádek `rejected:document_not_found` — to je záměr, podle něj se to pozná
i zpětně. **Token nikam nekopíruj** (ani do reportu, ani do chatu) a po
použití smaž řádek z historie shellu.

### 2.2 Co tenhle dotaz neprokáže

Že `PURCHASE_MEASUREMENT_SECRET` v administraci nese **tutéž** hodnotu.
Dotaz prokáže jen to, že hodnota, kterou máš ty, webu vyhovuje. Shodu obou
stran prokáže až první měřený webhook.

---

## Část 3 — Kde se čte stav měření

**Administrace `measurement_status` nikde nezobrazuje.** Sloupce vznikly
19. 12. 2026 v databázi, ale do obrazovky integrace se nepromítly. Čte se
proto v Supabase (projekt *Admin Fit bez času*), SQL editor, jen čtení:

```sql
select
  external_document_id            as doklad,
  external_product_id             as produkt,
  service_key                     as sluzba,
  status                          as zpracovani,
  measurement_status              as mereni,
  measurement_attempt_count       as pokusu,
  measurement_last_error_code     as chyba,
  to_char(measurement_last_attempt_at, 'DD.MM HH24:MI:SS') as posledni_pokus,
  to_char(received_at,  'DD.MM HH24:MI:SS')                as prijato
from public.integration_webhook_events
order by received_at desc
limit 5;
```

### Diagnostická tabulka — tohle je ta odpověď na „je to zapnuté?"

| `mereni` + `chyba` | Co se stalo |
| --- | --- |
| `sent` | **Všechno sedí** — příznak je `true`, adresa i token jsou správné, web konverzi převzal. |
| `failed` + `measurement_disabled` | `PURCHASE_MEASUREMENT_ENABLED` **není** `true`. |
| `failed` + `measurement_not_configured` | Chybí adresa nebo tajemství. |
| `failed` + `measurement_bad_url` | Z `PURCHASE_MEASUREMENT_URL` nejde složit platná adresa. |
| `failed` + `measurement_rejected` | Web odpověděl `404`. Buď **nesedí token**, nebo má `PURCHASE_MEASUREMENT_URL` na konci navíc slug produktu (správně je `https://web.fitbezcasu.cz/api/webhooks/simpleshop` a slug doplní administrace sama). Třetí možnost: doklad neprošel ověřením — jiná částka, jiný produkt. |
| `failed` + `measurement_unavailable` | Web odpověděl `503` → ID produktu na webu chybí, nebo bylo API SimpleShopu dočasně nedostupné. Dosílá se. |
| `failed` + `measurement_timeout` | Web neodpověděl do 8 vteřin. Dosílá se. |
| `not_applicable` | Služba se neměří. Nese ho 8 historických objednávek a tři starší objednávky obnovy 153112 — **obnova se od 22. 12. 2026 měří**, ale zpětně se nedosílá. Nový `not_applicable` by dnes znamenal službu, kterou web nezná. |
| `pending` | Zpracování ještě neskončilo. |

**Zákaznice o tomhle nic neví.** Měření běží až po tom, co je objednávka
vyřízená, a žádný jeho výsledek nedokáže zpracování změnit — hlídají to
testy `nefunkční měření nijak nezmění zákaznickou automatizaci`,
`ani výjimka z měření nezmění výsledek zpracování` a
`rozbité doslání měření nesmí z hotové objednávky udělat 503`.

---

## Část 4 — Přidělení 30 dní Fit Talíře

Takhle to jde za sebou, a každý článek je ověřitelný zvlášť:

1. Administrace vyřídí objednávku 153110 a **nakonec** zavolá webhook Fit
   Talíře (`event=paid&product=diet_review&document_id=…&email=…`).
2. Fit Talíř si doklad **znovu ověří** v API SimpleShopu i proti exportu
   „Kdo koupil" — nic z toho, co mu administrace pošle, nebere na slovo.
3. Teprve pak založí **nárok** v `purchase_access_grants`
   (`app_access`, perioda `bonus_30_days`, tedy přesně 30 dní).
4. Nárok se **aktivuje až přihlášením**: `claim_purchase_access_grants()`
   se spustí v přihlašovacím bootstrapu účtu s touž adresou.

### Dvě místa, kde se to může tiše minout

- **Vypnutý fan-out.** Při `FITTALIR_FANOUT_ENABLED` ≠ `true` vrátí
  administrace `skipped_disabled`, událost **přesto skončí jako
  „Dokončeno"** a nikde to nebude vidět. Hotová událost tedy **není**
  důkazem, že přístup vznikl.
- **Nepřihlášená zákaznice.** Nárok existuje, ale přístup se projeví až
  po přihlášení pod touž adresou. Děkovací stránka to říká správně
  („Informace k aktivaci přístupu ti přijdou e-mailem"), ale ten e-mail
  musí opravdu chodit — viz část 5.3.

### Jak to ověřit po testovací objednávce

V Supabase **Fit Talíře** (jiný projekt než administrace), jen čtení:

```sql
select product_key, billing_period, status, source,
       to_char(valid_from,  'DD.MM.YYYY') as plati_od,
       to_char(valid_until, 'DD.MM.YYYY') as plati_do,
       (claimed_by_user_id is not null)   as prevzato
from public.purchase_access_grants
where external_document_id = '<ČÍSLO TESTOVACÍHO DOKLADU>';
```

Řádek s `app_access` / `bonus_30_days` a rozdílem 30 dní mezi `plati_od`
a `plati_do` znamená, že fan-out proběhl. `prevzato = false` je v pořádku —
znamená jen, že se zatím nikdo pod tou adresou nepřihlásil.
Prázdný výsledek znamená, že se přístup neudělil — nejpravděpodobněji
proto, že je fan-out vypnutý.

---

## Část 5 — Fáze A: testovací objednávky obou produktů

**Nejdřív to nepříjemné:** testovací objednávka vyžaduje zapnout u produktu
**TEST režim**. Po tu dobu by i objednávka skutečné zákaznice vznikla jako
testovací — bez měření a s testovacím dokladem. Dělej to proto v okně, kdy
se neprodává, a hned po testu TEST režim **vypni**.

### 5.1 Čím se to liší od ostrého provozu

| | Testovací objednávka | Skutečná objednávka |
| --- | --- | --- |
| GA4 | `skipped_test` — **nedorazí** | `sent` |
| Meta | `skipped_test` — Graph API se **nevolá** | `sent` |
| Systeme.io, štítek, kampaň | **proběhne normálně** | proběhne |
| Fit Talíř, 30 dní | **udělí se** | udělí se |
| Doklad, e-maily SimpleShopu | vzniknou jako testovací | ostré |

Administrace testovací doklady **nefiltruje**. Testovací objednávka tedy
opravdu rozešle zákaznické e-maily na zadanou adresu — což je přesně to,
co chceš ověřit, ale znamená to, že se musí po sobě uklidit.

### 5.2 Testovací adresy

Dvě **oddělené** adresy, jedna na produkt, obě do schránky, kam se dostaneš:

- `…+rozbor1220@…` pro *Osobní rozbor jídelníčku*
- `…+podpora1220@…` pro *4týdenní podporu*

Pravidla:

- **Nikdy** adresu skutečné zákaznice.
- **Nikdy** `davidkrulich@gmail.com` — to je tvůj ostrý účet Fit Talíře.
- Ani adresy QA účtů Fit Talíře: QA Plus už placený přístup má (30 dní by
  se v něm ztratilo) a QA Trial se používá na testování trialu.
- Adresa nesmí být existujícím kontaktem v Systeme.io, jinak se na ní
  smíchá historie testu se skutečným kontaktem.

### 5.3 Průběh (dělej napřed jen *Osobní rozbor jídelníčku*)

**Napřed si odečti výchozí stav**, jinak se po testu nepozná, co test
způsobil: počet událostí v administraci, poslední číslo dokladu ve
SimpleShopu, a že kontakt s testovací adresou v Systeme.io neexistuje.

1. **Z prodejní stránky**, ne z ručně napsané adresy:
   `web.fitbezcasu.cz/nabidka-podpory/osobni-rozbor-jidelnicku` → tlačítko
   objednávky. **Přijmi cookies včetně marketingových** — bez souhlasu se
   konverze neodesílá nikdy, a je to tak správně.
2. Na `/objednavka/osobni-rozbor-jidelnicku` zkontroluj, že se vykreslil
   formulář SimpleShopu a že se **neobjevil** záchranný odkaz (ten přijde
   až po deseti vteřinách bez formuláře).
3. Vyplň objednávku na testovací adresu. **Na platební bránu nepokračuj** —
   SimpleShop i v TEST režimu přesměrovává na ostrou bránu Comgate.
4. V administraci SimpleShopu označ doklad **ručně jako uhrazený**. Tím se
   spustí webhook.
5. Děkovací stránku otevři **ručně** (ruční označení prohlížeč nevrátí):
   `https://web.fitbezcasu.cz/dekujeme/osobni-rozbor-jidelnicku?doklad=<ČÍSLO>`

### 5.4 Co zkontrolovat a kde

| # | Vrstva | Kde | Co musí být vidět |
| --- | --- | --- | --- |
| 1 | Děkovací stránka | prohlížeč | nové texty (2 body), **jedna** věta o hromadné poště, karta o stavu platby |
| 2 | Nákupní proces a izolace testu | Supabase *webu*, dotaz „Kontrola zaplacené objednávky" z `docs/mereni-nakupu-simpleshop.md` | `test true`, `proces ano`, `souhlas a*true*-m*true*`, `ga1`, `dupl 1`, `ga4 skipped_test`, `meta skipped_test` |
| 3 | Zpracování v administraci | `/integrations/simpleshop-systeme` | nová událost, stav **Dokončeno** |
| 4 | **Měření** | Supabase *administrace*, dotaz z části 3 | `mereni = sent` → příznak, adresa i token jsou v pořádku |
| 5 | Systeme.io | kontakt + štítek `zakaznik-osobni-rozbor` | kontakt vznikl, štítek přesně ten |
| 6 | **Fit Talíř** | Supabase *Fit Talíře*, dotaz z části 4 | řádek `app_access` / `bonus_30_days` |
| 7 | **E-maily** | testovací schránka | viz níž |

### 5.5 E-maily: co má přijít a co v nich musí být

Tohle je ta část, kterou nejde ověřit odjinud než ze schránky. Zkontroluj
u každého e-mailu **odesílatele, předmět, čas doručení a obsah**, a hlavně
jestli **sedí se slibem na děkovací stránce**:

*Osobní rozbor jídelníčku* — stránka slibuje dvě věci:

1. „e-mail se všemi potřebnými instrukcemi k osobnímu rozboru jídelníčku" —
   musí dorazit a musí opravdu obsahovat postup (vstupní dotazník, jak
   zapsat pět běžných dní);
2. „Informace k aktivaci přístupu ti přijdou e-mailem" — musí dorazit
   návod, jak si účet Fit Talíře založit/přihlásit se **toutéž adresou**,
   jinak se nárok nikdy neaktivuje.

*4týdenní podpora* — stránka slibuje tři věci: informace k zahájení
spolupráce, týdenní zpětnou vazbu po čtyři týdny a **možnost přidat se do
skupiny na WhatsAppu**. Ověř, že e-mail odkaz na skupinu skutečně nese.

Když některý e-mail nedorazí, podívej se v Systeme.io, jestli je kampaň
spuštěná a jednotlivé e-maily v ní **aktivní** (ne pozastavené). Vypnutý
e-mail v kampani se nijak neohlásí — kontakt dostane štítek, kampaň se
„spustí" a zákaznici nepřijde nic.

### 5.6 Druhý produkt

Totéž pro *4týdenní podporu*, zkráceně: nové texty (3 body), štítek
`zakaznik-4-tydny-podpory`, `mereni = sent`, e-maily včetně WhatsAppu.
Fit Talíř se u ní **nekontroluje** — e-mailové konzultace přístup do
aplikace nedostávají a `grantAccess` je pro ně `skipped_not_applicable`.

### 5.7 Úklid po testu

1. **Vypni TEST režim** u obou produktů.
2. Testovací doklady ve SimpleShopu stornuj.
3. V Systeme.io odeber štítky a smaž oba testovací kontakty.
4. Ve Fit Talíři zruš nárok z testovacího dokladu (pokud se claimnul,
   i přístup).
5. V databázi webu testovací řádky **nech být** — `is_test` je vyřazuje
   ze statistik i z hlídky poruch.

---

## Část 6 — Fáze B: jedna skutečná objednávka

**Nedělat teď.** Zbývá jako poslední krok, až fáze A projde u obou produktů.
Je to jediná věc, která prokáže konverzi v GA4 a v Metě, protože testovací
doklad se tam z principu nedostane a Meta nemá žádný validační endpoint.

Až na to dojde: TEST režim vypnutý, objednávka z prodejní stránky v jiném
prohlížeči než fáze A, platba **kartou** (u převodu čeká celý řetěz na
banku). Do minuty musí být `ga4 sent` a `meta sent`, v GA4 v reálném čase
`purchase` 490 CZK a v Metě jediná událost `Purchase` z Conversions API.
Pak zkouška duplicity: obnovit děkovací stránku a nechat doručit webhook
znovu — `dupl` zůstane `1`, druhý nákup nikde nepřibude a administrace
odpoví `already_processed`.

**Vrácení platby konverzi z GA4 ani z Mety nesmaže.** V obou zůstane
natrvalo jeden nákup k tomu datu; počítej s tím v reportech.

---

## Část 7 — Co se ověřit nedá vůbec

- **Hodnoty citlivých proměnných.** Nepřečte je nikdo; jedinou odpovědí je
  chování (část 3).
- **Atribuce na konkrétní kampaň Meta Ads.** Z vlastní návštěvy nevznikne
  `fbc`; bez skutečného reklamního prokliku páruje Meta událost jen podle
  hashovaného e-mailu a IP, což je slabší spoj.
- **Chování při platbě převodem.** Ověří ho až první taková skutečná
  objednávka: děkovací stránka tehdy ukáže „čeká na platbu" a konverze
  vznikne až po připsání peněz.
- **Zařazení do kampaně v Systeme.io přes API.** Jejich API neumí
  přihlášení ke kampani přečíst — jde to jen očima v jejich administraci.
