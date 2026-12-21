# Úklid po testovací objednávce 13642866

Doklad **13642866 / TEST00001**, osobní rozbor jídelníčku, 490 Kč,
`davidkrulisek+rozbor1220@gmail.com`, 20. 12. 2026.

**Nic z toho zatím není provedené.** Čeká se na schválení majitelem.

## Než se cokoli smaže

Záloha administrace z 20. 12. (`~/prace/zaloha-admin-2026-12-20/`) **není
pro tenhle úklid pojistka** — vznikla před testem, takže obnovením by se
ztratilo i všechno ostatní, co od té doby přibylo.

Pojistka je cílený odečet dotčených řádků do souboru **těsně před mazáním**.
Čtyři `select *` nad `service_clients`, `service_cases`, `service_purchases`
a `diet_review_workflows` omezené na tenhle doklad, výstup uložený mimo
repozitář. Teprve pak se maže.

## Pořadí je závazné

Všechny cizí klíče mezi těmihle tabulkami jsou **`on delete restrict`**.
Žádná kaskáda. Špatné pořadí skončí chybou — což je dobře, ale stojí to
rozdělaný úklid.

Pozor na `integration_webhook_events`: ta nese `service_client_id`
i `service_case_id`, taky s `restrict`. Musí proto z cesty **dřív** než
zakázka a klient, i když patří do jiné vrstvy.

```
1. diet_review_workflows
2. service_purchases
3. integration_webhook_events   (nebo jen vynulovat obě vazby)
4. service_cases
5. service_clients
```

## Administrace (Supabase `usuhuricohbyqpnwtmkq`)

```sql
begin;

with t as (
  select service_client_id as cl, service_case_id as cs
  from service_purchases where external_document_id = '13642866'
)
delete from diet_review_workflows x using t where x.case_id = t.cs;

delete from service_purchases where external_document_id = '13642866';

delete from integration_webhook_events
where external_document_id::text = '13642866';

-- Zakázku a klienta je nutné adresovat přes id odečtená v předchozím kroku,
-- protože vazba přes service_purchases už neexistuje.
-- delete from service_cases   where id = '<ID ZAKÁZKY>';
-- delete from service_clients where id = '<ID KLIENTA>';

commit;
```

**Id zakázky a klienta se musí odečíst dřív**, než zmizí `service_purchases`.
Proto se celé mazání dělá v jedné transakci a id se vypíší na začátku.

### Varianta, která nic nemaže

`integration_webhook_events` je auditní záznam a je to jediný doklad, že
rozvětvení měření 20. 12. poprvé ostře proběhlo. Dává smysl ho **nechat**
a jen vynulovat jeho vazby:

```sql
update integration_webhook_events
set service_client_id = null, service_case_id = null
where external_document_id::text = '13642866';
```

## Fit Talíř (Supabase `qaghqbcdnjnegsflzbhl`)

```sql
begin;
delete from user_entitlements
where origin_purchase_grant_id = (
  select id from purchase_access_grants where external_document_id = '13642866'
);
delete from purchase_access_grants where external_document_id = '13642866';
commit;
```

Účet v `auth.users` se maže ručně: Supabase → Authentication → Users →
`davidkrulisek+rozbor1220@gmail.com`. **Nesmí se splést s
`davidkrulisek@gmail.com` (QA Trial) ani `davidkrulich@gmail.com` (ostrý
účet majitele).**

## Web (Supabase `usuhuricohbyqpnwtmkq`)

Doporučení: **nemazat.** Konverzní událost má `is_test = true`, takže se do
žádného výkaznictví nepočítá, a `checkout_attribution` neobsahuje žádné
osobní údaje — bez souhlasu se IP ani user agent neuložily. Je to záznam
o průběhu testu.

Kdyby se mazat mělo, pořadí je `conversion_events` → `webhook_deliveries` →
`checkout_attribution`.

## Mimo databáze

| Kde | Co | Kdo |
| --- | --- | --- |
| Systeme.io | kontakt `davidkrulisek+rozbor1220@gmail.com` a štítek `zakaznik-osobni-rozbor` | majitel |
| SimpleShop | doklad TEST00001 — doporučení **nechat**, je v testovací řadě a do výkazů nevstupuje | majitel |
| Gmail | tři doručené e-maily | majitel |

## Po úklidu

Zopakovat kontrolní dotaz nad devíti tabulkami administrace. Musí vyjít
samé nuly s výjimkou toho, co se vědomě nechalo.

---

## Provedeno 20.–21. 12. 2026 ✅ DOKONČENO

### Záloha

`~/prace/uklid-test-13642866-2026-12-20/` (mimo repozitář, práva 600):

| Soubor | Obsah |
| --- | --- |
| `administrace-pred-uklidem.json` | 5 tabulek, úplné řádky včetně všech sloupců |
| `fit-talir-pred-uklidem.json` | nárok, oprávnění, účet |

Oba soubory se ověřily přes `json.load` — nejsou useknuté.

### Fit Talíř — hotovo

Mazalo se podle **primárních klíčů odečtených ze zálohy**, ne podle
podmínky, takže nešlo zasáhnout nic jiného.

| Co | Výsledek |
| --- | --- |
| `user_entitlements` `1e519ba6…` | smazáno |
| `purchase_access_grants` `45abf8c7…` | smazáno |
| `auth.users` `83bc6cd8…` | smazáno |
| Kontrola zbytků | **28 tabulek** prohledáno podle e-mailu i `user_id` → **nic nezbylo** |

### Web — ponecháno záměrně

Ověřeno, že záznamy neobsahují osobní údaje a neovlivňují statistiky:

- `checkout_attribution.client_ip` = **NULL**, `client_user_agent` = **NULL**
  (bez marketingového souhlasu se neukládají),
- `conversion_events.is_test` = **true**, takže do výkaznictví nevstupuje,
- žádná z tabulek `conversion_events`, `checkout_attribution`,
  `webhook_deliveries` nemá sloupec s e-mailem, jménem ani telefonem.

### Administrace — předáno majiteli, dokončeno 21. 12.

**Z SQL konzole to udělat nejde a obcházet se to nemá.** Volání
`can_permanently_delete_service_case()` odsud skončí na
`active_admin_required` — funkce vyžaduje přihlášeného aktivního
administrátora, protože `auth.uid()` je v konzoli prázdné.

Administrace má na to **hotové bezpečné mazání**
(`supabase/migrations/20260802120000_safe_client_service_deletion.sql`),
které je na tenhle případ přímo stavěné: má režim `test_simpleshop`,
smaže workflow i jeho kroky (`diet_review_steps` — na ty by ruční DELETE
narazil), smaže nákup a **záznam o zpracování webhooku ponechá**, jen ho
označí `admin_cleanup_reason = 'test_data_deleted'`. Přesně to, co se po
úklidu chtělo.

Postup pro majitele:

1. `https://admin.fitbezcasu.cz/diet-reviews/11641f9e-259a-408e-8e2f-3df5cc065c89`
   → akce trvalého smazání služby, potvrzení slovem **SMAZAT**.
2. `https://admin.fitbezcasu.cz/clients/2a5f86cf-3e6f-41fa-b97d-e43a7cb637ab`
   → smazat klienta, který je teď už prázdný.

### Systeme.io — předáno majiteli, dokončeno 21. 12.

Z tohoto serveru není přístup (klíč je jen ve Vercelu).

| Údaj | Hodnota |
| --- | --- |
| Kontakt | `459960682`, `davidkrulisek+rozbor1220@gmail.com` |
| Štítek | `2114131` = `zakaznik-osobni-rozbor` |

Nejdřív sundat štítek (tím se zastaví zařazení do kampaně), pak zrušit
naplánované e-maily a nakonec smazat kontakt.

### SimpleShop

Doklad TEST00001 zůstává. Je v testovací řadě a do výkazů nevstupuje.

## Závěrečná kontrola 21. 12. 2026 ✅ (pouze pro čtení)

Majitel dokončil úklid v administraci a v Systeme.io. Následující kontrola
nic neměnila — samé `select`.

### Nezbylo nic, co mělo zmizet

Cíleně podle primárních klíčů ze zálohy:

```
ZBYVA klient=0 zakazka=0 zakazky_klienta=0 nakup=0 workflow=0 kroky=0
      hodnoceni=0 odkazy=0 poznamky=0 ukoly=0 konzultace=0
```

Jedenáct míst, všechna na nule — včetně `diet_review_steps`, na které by
ruční DELETE narazil.

Aby to nestálo jen na tabulkách, které někoho napadly, proběhlo i **plošné
hledání přes všech 48 základních tabulek schématu `public`**
(`query_to_xml` nad `x::text`, tedy včetně obsahu jsonb sloupců) na
testovací e-mail a na jméno „Test Rozbor":

```
ZBYTKY: NIC NEZBYLO | prohledano tabulek: 48
```

**V celé databázi už není ani jeden výskyt testovacího e-mailu nebo jména.**

### Co zůstalo a proč to vyhovuje zadání

Druhé plošné hledání, tentokrát na číslo dokladu, ukázalo přesně čtyři
místa:

```
DOKLAD zustava v: checkout_attribution=1, conversion_events=1,
                  integration_webhook_events=1, webhook_deliveries=3
```

| Tabulka | Řádků | Co nese | Osobní údaj |
| --- | --- | --- | --- |
| `integration_webhook_events` | 1 | `stav=completed`, `mereni=sent`, `pokusu=1` | ne — e-mail jen jako `customer_email_hash` |
| `webhook_deliveries` | 3 | `link/attempt`, `link_by_uuid/already_linked`, `paid/accepted` | ne — sloupce jsou jen id, čas, provider, event, doklad, výsledek, korelace |
| `checkout_attribution` | 1 | `490 CZK`, `osobni-rozbor-jidelnicku` | ne — `ip=NULL`, `ua=NULL` |
| `conversion_events` | 1 | `purchase` | ne |

Obě podmínky zadání jsou splněné doslova:

* **neobsahují osobní údaje** — plošné hledání na e-mail i jméno vrátilo
  nulu přes všech 48 tabulek, takže to není odhad podle názvů sloupců;
* **neovlivňují statistiky** — `conversion_events.is_test = true`
  a obě měření skončila na `skipped_no_consent`, takže do GA4 ani do Mety
  nic neodešlo.

Záznam o zpracování webhooku navíc nese stopu úklidu přesně tak, jak to
bezpečné mazání zamýšlí:

```
UDALOST stav=completed mereni=sent duvod_uklidu=test_data_deleted
        uklid=21.12. 13:06 klient=- zakazka=- nakup=- doklad=13642866
```

Cizí klíče na klienta, zakázku i nákup jsou vynulované, technická pravda
o tom, že webhook i měření proběhly, zůstala.

### Stav testu osobního rozboru

**Uzavřeno.** Proces ověřen od objednávky po přístup do aplikace, testovací
data uklizena, technické záznamy zachovány. Jediné omezení testu zůstává
zapsané v `README.md`: chyběl souhlas s cookies, takže doručení do GA4
a Mety ověřené není.

---

## Úklid testu 4týdenní podpory — 21. 12. 2026

Doklad **TEST00003 / 13649584**, testovací adresa
`davidkrulisek+podpora1221@gmail.com`.

### Pořadí, v jakém to proběhlo — a co z toho plyne

Bezpečné mazání v administraci proběhlo **ve 23:18:43**, tedy dřív, než
padlo schválení úklidu a než jsem stihl pořídit cílenou zálohu. Zálohu
smazaných řádků administrace už proto nebylo možné vytvořit. Jejich obsah
je zapsaný z odečtů pořízených ve 23:05–23:10, před smazáním:

```
~/prace/uklid-test-13649584-2026-12-21/administrace-smazane-zaznamy.md
```

**Poučení pro příští test: cílenou zálohu pořídit hned po ověření řetězce,
ne až po schválení úklidu.** Mezi těmi dvěma okamžiky je prostor, ve kterém
data zmizí, a na Supabase Free neexistuje záloha ani PITR, ze kterých by
se daly získat zpátky.

Záloha měřicích záznamů — tedy přesně těch řádků, které jsem opravdu
měnil — vznikla před zápisem a je úplná:

```
~/prace/uklid-test-13649584-2026-12-21/merici-zaznamy-pred-uklidem.json
4 720 B, práva 600, mimo repozitář, ověřeno `json.load`
```

### Co jsem vymazal

Jediným příkazem, oba zápisy v jedné transakci, klíčované na doklad
13649584. Dotčeny přesně dva řádky: `UPRAVENO atribuce=1 udalost=1`.

| Tabulka | Sloupec | Co to bylo |
| --- | --- | --- |
| `checkout_attribution` | `client_ip` | 85.160.39.181 |
| `checkout_attribution` | `client_user_agent` | prohlížeč a systém kupujícího |
| `checkout_attribution` | `ga_client_id`, `ga_session_id` | identifikátory GA4 |
| `checkout_attribution` | `fbp`, `fbc` | identifikátory Mety |
| `integration_webhook_events` | `customer_email_hash` | SHA-256 e-mailu, 64 znaků |
| `integration_webhook_events` | `systeme_contact_id` | 460087275 |

Oproti prvnímu testu tu IP adresa a user agent skutečně uložené byly —
tentokrát padl marketingový souhlas, takže je aplikace zaznamenala.

### JSON sloupce

Zadání výslovně žádalo prověřit i identifikátory v JSON sloupcích.
V žádné ze čtyř dotčených tabulek **není ani jeden sloupec typu `json`
nebo `jsonb`**. V celém schématu jich je devatenáct, ale plošné hledání
(které prochází `x::text`, tedy i obsah jsonb) nenašlo mimo ty čtyři
tabulky nic.

Pozornost si zasloužil `admin_deletion_audit_log.deletion_summary` —
záznam, který bezpečné mazání samo zapisuje. Má čtyři řádky a ani jeden
neobsahuje řetězec „Podpora": audit si vede id entit, důvod, příznak
`is_test` a čas, ne jména. Zůstal nedotčený, je to technický důkaz
o provedeném mazání.

### Co zůstalo a proč

```
ATRIBUCE  ga=NULL sess=NULL fbp=NULL fbc=NULL ip=NULL ua=NULL
          zůstalo: produkt=4tydenni-podpora  hodnota=990 CZK
                   doklad=13649584  ANA=true  MKT=true

UDALOST   hash=NULL  kontakt=NULL
          zůstalo: stav=completed  štítek=2114132  fáze=added
                   produkt=153111  měření=sent  úklid=test_data_deleted

KONVERZE  simpleshop/purchase  tx=TEST00003  990 CZK  is_test=true
          GA4 skipped_test pokusů=0 odesláno=NIKDY
          META skipped_test pokusů=0 odesláno=NIKDY

LOG       4 záznamy: paid/rejected:not_paid ## link/attempt
                     ## link_by_uuid/already_linked ## paid/accepted
```

Záznam o souhlasech zůstal schválně: je to doklad o tom, že souhlas byl
dán, ne identifikátor osoby. Stejně tak zůstalo číslo dokladu,
`transaction_id` a `simpleshop_order_uuid` — identifikují objednávku,
kterou zadání výslovně chce mít dohledatelnou, a právě uuid je důkazem,
že krok `link_by_uuid` zafungoval.

### Závěrečná kontrola

**Administrace a web** (48 tabulek, hledáno na číslo dokladu, testovací
adresu, `TEST00003`, jméno „Test Podpora" i id kontaktu 460087275):

```
ZBYLO: checkout_attribution=1, conversion_events=1,
       integration_webhook_events=1, webhook_deliveries=4
```

Nic víc. Samostatné hledání na jméno a na obě testovací adresy — tedy
i na `+rozbor1220` z prvního testu — vrátilo **NIC NENALEZENO**.

| Co se ověřovalo | Výsledek |
| --- | --- |
| testovací zakázka, klient, nákup | 0 |
| workflow a týdny podpory testu | 0 |
| osiřelé workflow bez klienta | 0 |
| přístup do Fit Talíře | žádný — 35 tabulek, nic |
| technické záznamy | zachovány, viz výše |
| odeslání do GA4 / Mety | 0 pokusů, `sent_at` prázdné u obou |

**Zákaznická data nedotčená.** Zápis se týkal dvou řádků klíčovaných na
testovací doklad. Souhrny po úklidu: klienti 11, zakázky 9, workflow 5,
týdny 20 (= 5 × 4), konverze 12, nákupní procesy 35. Ve Fit Talíři je
poslední nárok ze SimpleShopu z 17. 12. 2026 13:07 a poslední oprávnění
i účet z 19. 12. 2026 — tedy ještě před oběma testy.

### Stav testu 4týdenní podpory

**Uzavřeno.** Proces ověřen od objednávky po čtyři týdny podpory
v administraci, testovací data uklizena, identifikátory odstraněny,
technické záznamy zachovány. Omezení zůstává stejné jako u osobního
rozboru a je zapsané v `README.md`: testovací objednávka se do GA4 ani
do Mety nikdy neodešle, takže skutečné doručení konverze prokáže až jedna
opravdová placená objednávka.
