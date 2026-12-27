# Finální postup nasazení ke schválení

**Datum:** 25. 12. 2026
**Navazuje na:** [12-varianta-b-implementace.md](12-varianta-b-implementace.md)
**Stav:** **nic nenasazeno, migrace nespuštěna, produkční automatizace nezměněny**

> **Dokument 15 je novější.** 26. 12. do migrace přibyl tep plánovače
> a existující řádky se nově rozdělují podle toho, jestli jsou doručené
> (`legacy`) nebo ne (`not_triggered` / `pending`). Platné znění migrace,
> výsledky kontrol i etapa 1 jsou v
> [15-etapa-1-zaloha.md](15-etapa-1-zaloha.md); časování kampaní
> v [14-casovani-kampani.md](14-casovani-kampani.md).

> **Oprava dvou tvrzení z dokumentu 12.** Měření ukázalo, že obě byla
> nepřesná: na kroku 5936354 (Obnova podpory) **nečeká nula kontaktů, ale
> tři**, a chování časování po deaktivaci kroku je složitější, než jsem
> odhadoval. Platí oddíly 2.3 a 2.4 níže.

---

## 1. Databázová migrace

### 1.1 Přesné znění

Celý soubor i s vysvětlivkami je
`supabase/migrations/20261225090000_simpleshop_welcome_email_delivery.sql`
v repozitáři `admin-fit-bez-casu` (348 řádků, z toho větší část komentáře).
Tady je její funkční obsah bez komentářů:

```sql
-- 1. Evidence doručení uvítacího e-mailu
alter table public.integration_webhook_events
  add column if not exists welcome_email_status text not null default 'legacy',
  add column if not exists welcome_email_decided_at timestamptz null,
  add column if not exists welcome_email_resolved_at timestamptz null,
  add column if not exists welcome_email_resolved_by uuid null
    references public.admin_users (id) on delete restrict,
  add column if not exists welcome_email_resolution_note text null;

alter table public.integration_webhook_events
  alter column welcome_email_status set default 'pending';

-- (v DO bloku, každá podmíněně podle pg_constraint)
check (welcome_email_status in
  ('legacy','pending','triggered','not_triggered','unverified','resolved_manually'))
check (welcome_email_resolution_note is null
       or char_length(welcome_email_resolution_note) between 1 and 300)
check (welcome_email_status <> 'resolved_manually'
       or (welcome_email_resolved_at is not null and welcome_email_resolved_by is not null))

create index if not exists integration_webhook_events_welcome_email_open_idx
  on public.integration_webhook_events (welcome_email_status, received_at desc)
  where welcome_email_status in ('not_triggered', 'unverified');

-- 2. Zámek na dvojici kontakt + štítek
create table if not exists public.integration_tag_mutation_locks (
  systeme_contact_id text not null check (systeme_contact_id ~ '^[0-9]+$'),
  systeme_tag_id text not null check (systeme_tag_id ~ '^[0-9]+$'),
  owner_token uuid not null,
  event_id uuid not null
    references public.integration_webhook_events (id) on delete cascade,
  locked_until timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (systeme_contact_id, systeme_tag_id)
);

alter table public.integration_tag_mutation_locks enable row level security;
revoke all on table public.integration_tag_mutation_locks from public, anon, authenticated;
grant select on table public.integration_tag_mutation_locks to authenticated;
create policy integration_tag_mutation_locks_active_admin_select
  on public.integration_tag_mutation_locks for select to authenticated
  using ((select public.is_active_admin()));

-- claim_systeme_tag_mutation(contact, tag, owner_token, event_id, lease_seconds)
--   security definer, set search_path = ''
--   odmítne lhůtu mimo 30-900 s
insert into public.integration_tag_mutation_locks as locks (...)
values (..., now() + make_interval(secs => p_lease_seconds))
on conflict (systeme_contact_id, systeme_tag_id) do update
set owner_token = excluded.owner_token,
    event_id = excluded.event_id,
    locked_until = excluded.locked_until
where locks.owner_token = p_owner_token
   or locks.locked_until < now();
-- vrací (row_count = 1)

-- release_systeme_tag_mutation(contact, tag, owner_token)
delete from public.integration_tag_mutation_locks
where systeme_contact_id = p_contact_id
  and systeme_tag_id = p_tag_id
  and owner_token = p_owner_token;

-- set_systeme_welcome_email_status(event_id, processing_token, status)
--   odmítne jiný stav než pending/triggered/not_triggered/unverified
update public.integration_webhook_events
set welcome_email_status = p_status, welcome_email_decided_at = now()
where id = p_event_id
  and status = 'processing'
  and processing_token = p_processing_token
  and welcome_email_status <> 'resolved_manually';

-- resolve_systeme_welcome_email(event_id, note)
--   if not public.is_active_admin() then raise exception 'forbidden'
--   v_actor := auth.uid();  if null then raise exception 'forbidden'
update public.integration_webhook_events
set welcome_email_status = 'resolved_manually',
    welcome_email_resolved_at = now(),
    welcome_email_resolved_by = v_actor,
    welcome_email_resolution_note = nullif(left(trim(coalesce(p_note,'')),300),'')
where id = p_event_id
  and welcome_email_status in ('not_triggered','unverified','pending');

-- 4. Oprávnění
revoke all on function public.claim_systeme_tag_mutation(text,text,uuid,uuid,integer)
  from public, anon, authenticated;
revoke all on function public.release_systeme_tag_mutation(text,text,uuid)
  from public, anon, authenticated;
revoke all on function public.set_systeme_welcome_email_status(uuid,uuid,text)
  from public, anon, authenticated;
revoke all on function public.resolve_systeme_welcome_email(uuid,text)
  from public, anon, authenticated;

grant execute on function public.claim_systeme_tag_mutation(text,text,uuid,uuid,integer) to service_role;
grant execute on function public.release_systeme_tag_mutation(text,text,uuid) to service_role;
grant execute on function public.set_systeme_welcome_email_status(uuid,uuid,text) to service_role;
grant execute on function public.resolve_systeme_welcome_email(uuid,text) to authenticated;
```

### 1.2 Dopad na existující data

| Co | Dopad |
|---|---|
| Existující řádky `integration_webhook_events` | Dostanou `welcome_email_status = 'legacy'`. **Žádný z nich nevyvolá upozornění.** |
| Nové řádky po migraci | Výchozí `pending`. |
| Ostatní sloupce a tabulky | Nedotčené. Migrace nic nemaže, nepřepisuje ani nepřesouvá. |
| Zámky | Nová prázdná tabulka. |
| Doba běhu | Přidání sloupců s výchozí hodnotou je v Postgresu od verze 11 jen zápis do katalogu, tabulka se nepřepisuje. Na dnešní velikosti jde o zlomek vteřiny. |

Trik s dvojí výchozí hodnotou (`legacy` → pak `pending`) je stejný, jaký
v téhle tabulce už jednou použil sloupec `measurement_status`. Bez něj by se
desítky hotových objednávek z doby, kdy uvítací zprávu posílala kampaň,
označily za nevyřízené.

### 1.3 Bezpečnost

* Všechny čtyři funkce jsou `security definer` se `set search_path = ''` a
  všechno uvnitř je schématem kvalifikované.
* Tři z nich smí volat **jen `service_role`**; `public`, `anon` ani
  `authenticated` ne. To není samozřejmost — nová funkce v `public` je
  ve výchozím stavu volatelná i bez přihlášení, proto je v migraci explicitní
  `revoke` u každé z nich (ověřeno negativně, viz 1.5).
* `resolve_systeme_welcome_email` je jediná, kterou volá přihlášený správce.
  **Nebere žádný parametr s identitou** — uživatele si bere z relace přes
  `auth.uid()` a sama si ověří `is_active_admin()`.
* Tabulka zámků má zapnuté RLS, `authenticated` z ní smí jen číst a jen
  jako aktivní správce; `anon` nečte nic.
* `welcome_email_resolved_by` míří na `public.admin_users` s `on delete
  restrict`. Původně tam bylo `auth.users` s `on delete set null` — to byla
  chyba: smazání správce by sloupec přepsalo na NULL, porušilo kontrolu
  „ručně vyřešeno musí vědět kým" a smazání by selhalo. Opraveno.

### 1.4 Ověření po aplikaci

Spustit v SQL editoru Supabase a porovnat s očekáváním:

```sql
-- 1. Sloupce existují a nic nečeká na dořešení
select welcome_email_status, count(*)
from public.integration_webhook_events
group by 1 order by 1;
-- čekej: jen 'legacy' (a 'pending' u objednávek přijatých po nasazení)

-- 2. Žádná z funkcí není volatelná bez přihlášení
select p.proname,
       has_function_privilege('anon', p.oid, 'execute') as anon,
       has_function_privilege('authenticated', p.oid, 'execute') as prihlaseny,
       has_function_privilege('service_role', p.oid, 'execute') as server
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('claim_systeme_tag_mutation','release_systeme_tag_mutation',
                    'set_systeme_welcome_email_status','resolve_systeme_welcome_email');
-- čekej: první tři f/f/t, resolve_... f/t/f

-- 3. Zámky mají RLS a jsou prázdné
select relrowsecurity from pg_class where relname = 'integration_tag_mutation_locks';
select count(*) from public.integration_tag_mutation_locks;
-- čekej: t, 0

-- 4. Žádný zámek nepřežívá déle než pár minut (spustit den po nasazení)
select systeme_contact_id, systeme_tag_id, locked_until, now() - locked_until as po_splatnosti
from public.integration_tag_mutation_locks
where locked_until < now() - interval '10 minutes';
-- čekej: prázdné
```

### 1.5 Výsledek ověření na skutečném Postgresu

Runner: `scripts/qa/migrace-doruceni-kontroly.sh` v `admin-fit-bez-casu`.
Postaví vlastní cluster **PostgreSQL 18.7** v adresáři na jedno použití,
nahraje do něj náhradní schéma Supabase a **všech 44 starších migrací**
(každou ve vlastní transakci, jako na Supabase), teprve pak tu novou.
Cluster poslouchá jen na unixovém socketu uvnitř svého adresáře, takže je
zvenčí nedosažitelný a produkční databáze se nedotkne.

**65 kontrol, 0 chyb** (běh 10 s, špička 94 MB):

| Oddíl | Co se ověřilo |
|---|---|
| 1. Aplikace | Migrace prošla na databázi s existujícími daty; **a prošla i podruhé a potřetí** (idempotence) |
| 2. Dopad na data | Existující řádky dostaly `legacy`, nový řádek `pending`, částečný index vznikl |
| 3. Integrita | Neznámý stav, prázdná i příliš dlouhá poznámka, ručně vyřešeno bez správce a nečíselný kontakt — vše odmítnuto |
| 4. Oprávnění | Tři funkce nevolatelné pro `public`/`anon`/`authenticated`, volatelné pro `service_role`; `resolve_…` naopak; RLS zapnuté; `anon` z tabulky zámků nečte |
| 5. Zámek | Cizí zábor zámek nedostane ani neuvolní; vlastník si ho prodlouží i uvolní; jiný štítek téhož kontaktu je nezávislý |
| 6. **Vypršení lhůty** | Po vypršení zámek převezme jiný zábor a vlastník se opravdu vymění; lhůta pod 30 s i nad 900 s odmítnuta; 300 s dá zámek na pět minut |
| 7. **Skutečný souběh** | 15 soubojů dvou nezávislých spojení o stejnou dvojici kontakt+štítek: **15× právě jeden vítěz, nikdy dva, nikdy žádný**. Druhé spojení proti otevřené transakci počká na commit prvního, pak dostane `false` — neuvázne a vlastníka nepřepíše |
| 8. Zápis stavu | Jen živý zábor smí zapsat; cizí ne; `resolved_manually` tudy neprojde |
| 9. Ruční dořešení | Bez přihlášení odmítnuto; neaktivní správce odmítnut; zapsal se správce, čas i oříznutá poznámka; **zpracování dořešení nepřepíše** a podruhé dořešit nejde |
| 10. Úklid | Smazání události smaže i její zámek |

**Dvě negativní kontroly**, aby bylo jisté, že ty testy umí spadnout:

* Stejný souboj proti **záměrně rozbité** dvojnici funkce (bez hlídky
  vlastníka) vyrobil dva vítěze v **5 z 5** soubojů. Test to pozná.
* Nová funkce **bez** `revoke` opravdu JE volatelná pro `anon`. Oddíl 4
  tedy neměří samozřejmost.

---

## 2. Systeme.io

### 2.1 Tabulka pro všechny tři produkty

#### Osobní rozbor jídelníčku

| Položka | Hodnota |
|---|---|
| Zákaznický štítek | `zakaznik-osobni-rozbor` |
| Automatizační pravidlo | **2355450** — spouštěč „Štítek přidán", dnes jediná akce „Přihlásit k odběru kampaně: Osobní rozbor jídelníčku" |
| Kampaň | **1169498** |
| **Posílat při KAŽDÉM nákupu** (přímou akcí v pravidle) | „Teď se podíváme na tvůj jídelníček opravdu do hloubky 💙" — obsah z kroku **5933997** |
| **Zůstane v kampani** | krok **6093250** „Jak ti jde zapisování do Fit Talíře? 💙" |
| Doporučený rozestup | **3 dny od přihlášení** (dnešní hodnota 259 200 s, neměnit) |
| **Deaktivovat** | krok **5933997** (prodleva 0 s, 0 kontaktů) |

#### 4týdenní podpora

| Položka | Hodnota |
|---|---|
| Zákaznický štítek | `zakaznik-4-tydny-podpory` |
| Automatizační pravidlo | **2355451** |
| Kampaň | **1169499** |
| **Posílat při KAŽDÉM nákupu** | „💙 Tvoje 4 týdny osobní podpory začínají" — obsah z kroku **5933995** |
| **Zůstane v kampani** | krok **6093822** „💙 Přidej se k nám na WhatsApp" |
| Doporučený rozestup | **5 minut od přihlášení** (dnešní hodnota 300 s, neměnit) |
| **Deaktivovat** | krok **5933995** (prodleva 0 s, 0 kontaktů) |

#### Obnova 4týdenní podpory

| Položka | Hodnota |
|---|---|
| Zákaznický štítek | `zakaznik-obnova-4-tydny-podpory` |
| Automatizační pravidlo | **2356528** |
| Kampaň | **1169939** |
| **Posílat při KAŽDÉM nákupu** | „💙 Pokračujeme další 4 týdny" — obsah z kroku **5936354** |
| **Zůstane v kampani** | nic — je to jednokroková kampaň |
| Doporučený rozestup | — |
| **Deaktivovat** | krok **5936354** (prodleva 0 s, **3 kontakty**, viz 2.3) |

U tohohle produktu navíc **z pravidla 2356528 odeber akci „Přihlásit
k odběru kampaně"**. Po deaktivaci jediného kroku by přihlašovala do
prázdné kampaně.

### 2.2 Původní versus nové verze zpráv

Každá ze tří kampaní má vedle aktivních kroků i **připravenou neaktivní
sekvenci** — tvoje nové návrhy:

| Kampaň | Neaktivní kroky | První z nich |
|---|---|---|
| 1169498 | 6438075–6438079 („NOVÝ NÁVRH 01 · Den 0" až „05 · Den 25") | „Teď se společně podíváme na tvůj jídelníček do hloubky 💙" |
| 1169499 | 6438222–6438227 („01 · Den 0" až „06 · Den 28") | „💙 Tvoje 4 týdny osobní podpory začínají" |
| 1169939 | 6438232 („01 · Den 0") | „💙 Pokračujeme další 4 týdny" |

**Každá nová sekvence začíná vlastní kopií uvítací zprávy.** Pravidlo je
proto jednoduché a platí napořád:

> **První krok aktivní kampaně nikdy nesmí být uvítací zpráva.**

Až budeš novou sekvenci zapínat, nech její „NOVÝ NÁVRH 01" neaktivní —
nebo jím nejdřív přepiš obsah e-mailu akce a teprve pak zapni zbytek.
Jinak se dvojí uvítací e-mail při prvním nákupu vrátí.

Pro samotný e-mail akce doporučuju vzít **obsah dnešního aktivního kroku**,
ne nového návrhu: je to text, který zákaznicím chodí teď, a nemění tedy
dvě věci najednou.

### 2.3 Izolované měření časování (TEST-T8)

Testovací kampaň se třemi kroky, jen na náš testovací kontakt. Kampaň i její
kroky jsem po měření smazal; produkčních kampaní jsem se nedotkl.

Sestava: krok 1 (prodleva 0), krok 2 (5 minut), krok 3 (5 minut).

| Čas | Co se stalo | Co to dokazuje |
|---|---|---|
| 09:27 | kampaň a tři kroky vytvořeny | — |
| ~09:32 | **krok 1 deaktivován ještě před přihlášením** | — |
| 09:33 | kontakt přihlášen do kampaně | — |
| **09:38** | **přišel krok 2** — a krok 1 nepřišel vůbec | **Prodleva prvního aktivního kroku se počítá od přihlášení.** Přesně 5 minut. Tohle je případ nového nákupu po nasazení. |
| 09:40:40 | **krok 2 deaktivován, zatímco kontakt na něm seděl** | — |
| **09:41** | **přišel krok 3** — tedy ~3 minuty po kroku 2, ne po pěti | Naplánovaná zpráva **nezanikla**, ale odešla **dřív**. Deaktivace kroku, na kterém kontakt právě stojí, ho posune na další krok okamžitě. |

**Závěr pro nasazení:**

1. **Nový nákup po nasazení** dostane druhou zprávu kampaně přesně za
   původní prodlevu od přihlášení. Časování se nemění — tohle je ověřené,
   ne odhadnuté.
2. **Deaktivace kroku, na kterém někdo stojí, ho popostrčí dál.** V našich
   třech kampaních to nevadí ani jednou, protože:
   * 1169498 a 1169499 — na deaktivovaném kroku **nestojí nikdo** (0 kontaktů);
   * 1169939 — stojí tam **3 kontakty**, ale je to **poslední krok kampaně**,
     takže není kam je posunout a zprávu už dávno dostaly.

### 2.4 Co to udělá s běžícími kampaněmi skutečných zákaznic

Stav k 25. 12. 2026, 9:40:

| Kampaň | Krok | Prodleva | Kontaktů na kroku | Deaktivovat? |
|---|---|---|---|---|
| 1169498 | 5933997 | 0 s | **0** | ano |
| 1169498 | 6093250 | 3 dny | 2 | ne |
| 1169499 | 5933995 | 0 s | **0** | ano |
| 1169499 | 6093822 | 5 minut | 4 | ne |
| 1169939 | 5936354 | 0 s | **3** | ano |

* U 1169498 a 1169499 je deaktivovaný krok **prázdný**. Dvě a čtyři
  zákaznice stojí na **posledním** kroku své kampaně — tedy za
  deaktivovaným krokem a bez čehokoli naplánovaného. Nemá je co posunout.
* U 1169939 stojí tři zákaznice na jediném kroku kampaně. Ten už dostaly
  (prodleva 0 s) a **žádný další krok za ním není**, takže ani ony o nic
  nepřijdou.

**Žádná běžící kampaň skutečné zákaznice o zprávu nepřijde a žádná
nedostane zprávu navíc.**

### 2.5 E-mail, který slibuje přístup do Fit Talíře

Uvítací zpráva rozboru obsahuje: *„K rozboru od nás navíc dostáváš 30 dní
přístupu do Fit Talíře"* a návod zaregistrovat se stejným e-mailem jako
u objednávky. Ptal ses, jestli to nebude v rozporu se skutečností, když
integrace selže. Prověřeno:

* Přístup a uvítací e-mail jsou **nezávislé**. Grant do Fit Talíře běží
  jako první, cyklus se štítkem po něm, ale selhání jednoho druhé
  nezastaví — to byla schválená změna z 24. 12.
* Fit Talíř **neváže grant na existující účet**: nákup se uloží
  k e-mailu a vyzvedne se, až se zákaznice zaregistruje nebo přihlásí
  (`correct_pending_purchase_email` a navazující logika ve webhooku).
  Pořadí „e-mail dřív, registrace potom, grant mezitím" je tedy normální
  průběh, ne rozpor.
* **Rozpor nastane jedině u trvale selhaného grantu.** Pak zákaznice má
  v ruce e-mail a nemá přístup. Opakování běží 5 min → 15 → 30 → 1 h → 3 h,
  takže okno je nejvýš necelých pět hodin; pak se objednávka objeví
  v administraci mezi „Vyčerpaný rozpočet pokusů" a čeká na člověka.

Nedoporučuju kvůli tomu vázat e-mail na úspěšný grant — Fit Talíř by pak
svým výpadkem umlčel i uvítací zprávu, což je horší. Pokud chceš riziko
snížit úplně, stačí v e-mailu jedna formulační změna (například „přístup ti
během pár minut připravíme"). To je tvoje rozhodnutí a na nasazení nemá vliv.

### 2.6 Čeho se nedotýkáme

* **Nová pravidla se nezakládají** — do tří existujících se jen přidá akce.
  Tarif má strop 10 pravidel a 9 jich je využitých, takže na nová není místo.
* **Nové štítky se nezakládají** — strop 10, využito 9.
* **Kampaně se nezakládají** — strop 10, využito 9. (Ověřeno: desátá
  kampaň šla založit, jedenáctou tarif odmítl.)
* E-mail akce „TEST-T7 primy e-mail" (ID 23791916) po testu T7 zůstal;
  Systeme.io pro něj nemá mazání. Nevisí na žádném pravidle, takže nic
  neodešle — a lze ho přepsat na jeden ze tří nových.

---

## 3. Evidence e-mailů — jaký důkaz skutečně máme

Prošel jsem, co se o odeslání dá zjistit a odkud:

| Zdroj | Co obsahuje | Umí to přečíst administrace? |
|---|---|---|
| Náš cyklus se štítkem | Potvrzený přechod štítku z nepřítomného na přítomný | **Ano** — tohle je jediný podklad pro `triggered` |
| Kontakt v Systeme.io → „Úlohy automatizace" | Řádek „Poslat e-mail — <název>" s datem a časem | Ne |
| Kontakt v Systeme.io → „E-maily" | Předmět a čas skutečně odeslané zprávy | Ne |
| Veřejné API Systeme.io | Kontakty, štítky, vlastní pole (dle nápovědy a dostupných přehledů konektorů) — **žádné e-maily ani automatizace** | — |

**Závěr: prokazatelné odeslání existuje, ale jen jako záznam u kontaktu
v Systeme.io, kam se člověk podívá očima.** Náš server ho přečíst nemůže,
protože veřejné API žádný takový zdroj nenabízí. (Vnitřní rozhraní
dashboardu to zná, ale je vázané na přihlašovací cookie v prohlížeči —
pro serverovou integraci je nepoužitelné a opírat se o nezdokumentované
rozhraní by bylo křehké.)

Proto administrace:

* **nikde nepíše „odesláno"** — nejlepší popisek je *Automatizace spuštěna*;
* u stavu `triggered` výslovně uvádí, že jistotu dá jedině pohled na
  kontakt v Systeme.io;
* rozlišuje `triggered` / `unverified` / `not_triggered` a první z nich
  znamená doslova „přechod štítku, který pravidlo spouští, byl potvrzen".

Ruční dořešení zůstává: `resolve_systeme_welcome_email` zapíše **správce,
čas i povinnou poznámku**, zpracování to už nikdy nepřepíše a podruhé
dořešit nejde. Ověřeno na skutečném Postgresu (oddíl 1.5, část 9).

---

## 4. Plánovač na VPS

### 4.1 Instalace (provádí majitel, ne vývojový nástroj)

```bash
sudo mkdir -p /etc/fit-bez-casu
sudo install -m 0600 /dev/null /etc/fit-bez-casu/integrace-sweep.env
```

Do souboru vlož dva řádky (hodnotu `SWEEP_SECRET` nikam jinam nekopíruj):

```
SWEEP_URL=https://admin.fitbezcasu.cz/api/cron/integrations/sweep
SWEEP_SECRET=<stejná hodnota jako CRON_SECRET ve Vercelu>
```

Pak jednotky:

```bash
sudo cp deploy/vps/fit-bez-casu-integrace-sweep.service /etc/systemd/system/
sudo cp deploy/vps/fit-bez-casu-integrace-sweep.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl start fit-bez-casu-integrace-sweep.service   # jedno kolo ručně
sudo systemctl enable --now fit-bez-casu-integrace-sweep.timer
```

### 4.2 Zabezpečení

* Tajemství je v souboru s právy `0600` vlastněném rootem, **mimo
  repozitář**, a do curlu jde **hlavičkou z proměnné prostředí** — nikdy ne
  na příkazové řádce, kde by ho `ps` ukázal každému uživateli serveru.
* `--output /dev/null` a `--no-progress-meter`: do journalu neteče tělo
  odpovědi.
* Jednotka má `NoNewPrivileges`, `ProtectSystem=strict`, `PrivateTmp`,
  `MemoryMax=128M` a `CPUQuota=25%`. Produkční ani vývojové služby ohrozit
  nemůže.
* Endpoint sám porovnává tajemství v konstantním čase a **bez nastaveného
  tajemství se chová jako zavřený**, ne jako otevřený.

### 4.3 Kontrola sedmi bodů, které jsi vyjmenoval

| Co ověřit | Jak | Co má vyjít |
|---|---|---|
| **Spouštění každých 5 minut** | `systemctl list-timers fit-bez-casu-integrace-sweep.timer` | `NEXT` nejvýš 5 minut daleko; po dvou kolech `journalctl -u fit-bez-casu-integrace-sweep.service --since '-15min'` ukáže ~3 běhy |
| **Start po restartu** | `systemctl is-enabled fit-bez-casu-integrace-sweep.timer` | `enabled`. Jednotka má `WantedBy=timers.target`, `OnBootSec=1min` a `Persistent=true`, takže doběhne i kolo zmeškané během výpadku |
| **Žádná tajemství v logu** | `sudo journalctl -u fit-bez-casu-integrace-sweep.service \| grep -i -c -e bearer -e "$(grep SWEEP_SECRET /etc/fit-bez-casu/integrace-sweep.env \| cut -d= -f2)"` | `0` |
| **Žádná tajemství v Gitu** | `git -C ~/projects/admin-fit-bez-casu grep -n "SWEEP_SECRET" -- deploy/` | jen `integrace-sweep.env.priklad` se zástupnou hodnotou a zmínky v README |
| **Ochrana proti souběhu** | `systemctl show -p Type,NRestarts fit-bez-casu-integrace-sweep.service` | `Type=oneshot` — systemd druhé kolo nespustí, dokud první běží. Nad tím jsou ještě dvě pojistky v databázi: zábor události (120 s) a zámek na dvojici kontakt+štítek (300 s) |
| **Nejvýš 6 pokusů** | V administraci karta „Rozpracované objednávky" → řádek *Vyčerpaný rozpočet pokusů* | Událost s `attempt_count >= 6` se automaticky **nebere**; zůstane ve stavu „čeká na opakování" a tlačítko „Zopakovat zpracování" u ní dál funguje |
| **Upozornění při vyčerpání** | tamtéž | Řádek *Vyčerpaný rozpočet pokusů* je zvýrazněný a odkazuje na předfiltrovaný seznam |
| **Detekce výpadku plánovače** | tamtéž | Viz 4.4 |

### 4.4 Detekce výpadku plánovače

Tohle jako jediné z tvého seznamu v administraci **chybělo**, a je to
důležité: zaseklá fronta vypadá v počtech úplně stejně jako fronta, která se
právě plní. Doplnil jsem proto jeden údaj do dotazu, který karta stejně
dělá — **stáří nejdéle čekajícího splatného opakování**.

Když je splatné opakování starší než **20 minut** (čtyři zmeškaná kola),
karta napíše, kolik minut se nic nespustilo, a pošle tě na
`systemctl status fit-bez-casu-integrace-sweep.timer`. Při kratším zpoždění
nehlásí nic, aby jedno pomalejší kolo nedělalo poplach.

Je to jediná věc, kterou jsem k rozsahu přidal, a je to přímo odpověď na
tvůj bod. Pokryta je čtyřmi testy, včetně toho, že se při čerstvém
opakování **neozve**.

---

## 5. Pořadí nasazení a návrat

Pořadí je odvozené ze skutečných závislostí a z jediného pravidla: **mezi
kroky nesmí vzniknout okno, kdy zákaznici nepřijde nic. Kde se tomu
vyhnout nedá, ať je horší možností e-mail navíc, ne chybějící e-mail.**

| # | Krok | Proč právě tady | Co hrozí mezi tímhle a dalším krokem |
|---|---|---|---|
| **1** | **Migrace databáze** | Nový kód o nových sloupcích ví, starý o nich vědět nemusí. Opačné pořadí by nešlo. | Nic. Starý kód běží dál beze změny. |
| **2** | **Proměnná `CRON_SECRET` ve Vercelu** | Musí existovat **před** sestavením, které ji zapéká. Změna proměnné se projeví až novým nasazením. | Nic. |
| **3** | **Nasazení administrace** | Potřebuje krok 1 i 2. | Cyklus odebrat→přidat začne běžet, ale pravidla ještě posílají přes kampaň. Opakovaný nákup podle testu T6 **nedoručí nic a nic nerozbije** — stejný stav jako dnes, jen bez chyby, která dřív blokovala zbytek objednávky. |
| **4** | **Tři e-maily akce v Systeme.io** (vytvořit, zkontrolovat odkazy, nikam nepřipojovat) | Samotný e-mail bez pravidla nic neodešle. | Nic. |
| **5** | **Pro každý produkt zvlášť:** nejdřív přidat do pravidla akci „Poslat e-mail", **hned potom** deaktivovat uvítací krok kampaně | Tohle je jediné místo s oknem. | Desítky vteřin, kdy by nový nákup dostal uvítací zprávu **dvakrát**. Opačné pořadí by znamenalo žádnou. |
| **6** | **Instalace časovače na VPS** | Až když administrace běží a endpoint odpovídá. | Nic nehoří: objednávky zůstanou „čeká na opakování" a jdou spustit ručně. |
| **7** | **Závěrečné ověření** | — | — |

**Pořadí uvnitř kroku 5:** začni **Obnovou 4týdenní podpory** (nejméně
objednávek, jednokroková kampaň, navíc se z pravidla odebírá přihlášení do
kampaně), pak **4týdenní podporu**, nakonec **Osobní rozbor**. Mezi produkty
si pokaždé ověř výsledek.

### Závěrečné ověření (krok 7)

1. SQL dotazy z oddílu 1.4.
2. `systemctl list-timers` a dvě kola v journalu (oddíl 4.3).
3. V administraci: karta „Rozpracované objednávky" hlásí, že nic nečeká.
4. **Jedna testovací objednávka v TEST režimu SimpleShopu** na testovací
   kontakt: musí přijít **právě jedna** uvítací zpráva, událost musí
   skončit jako `completed` se stavem *Automatizace spuštěna*, a u kontaktu
   v Systeme.io musí přibýt řádek „Poslat e-mail". **Pozor:** testovací
   objednávka se v GA4 ani Meta Ads neprojeví (zahodí se jako `skipped_test`),
   zatímco e-maily, štítky i přístup do Fit Talíře se spustí doopravdy.
   **TEST režim po ní nezapomeň vypnout.**
5. Počty kontaktů na krocích kampaní porovnat s tabulkou v oddílu 2.4.

### Návrat při neúspěchu

Návrat je rychlý a **nepotřebuje nasazení ani migraci**:

| Co se pokazilo | Co udělat |
|---|---|
| Uvítací zprávy nechodí / chodí dvakrát | V Systeme.io **aktivovat zpátky uvítací krok kampaně a odebrat z pravidla akci „Poslat e-mail"**. Chování se vrátí na dnešní stav. Kód v administraci může zůstat — cyklus odebrat→přidat sám o sobě nic nerozbije. |
| Časovač dělá potíže | `sudo systemctl disable --now fit-bez-casu-integrace-sweep.timer`. Opakování se vrátí k ručnímu tlačítku. |
| Administrace se chová nečekaně | Rollback nasazení ve Vercelu na předchozí **build**. Nové sloupce starému kódu nevadí. |
| Migrace | Vracet ji **není potřeba a nedoporučuju to**: nic nemaže, nic nepřepisuje a starý kód o nových sloupcích neví. |

**Jediné, co návrat neumí vzít zpět, jsou už odeslané e-maily.** Proto je
v kroku 5 pořadí nastavené tak, aby nejhorší výsledek byl e-mail navíc.

---

## 5b. Stav kontrol po doplnění detekce výpadku

Celá sada znovu, přes `narocna-uloha` (špička 925 MB, 2 min 33 s):

| Kontrola | Výsledek |
|---|---|
| `npx vitest run` | **189 souborů, 2955 testů, 0 pádů** |
| `npx tsc --noEmit` | bez chyb |
| `npx eslint .` | bez nálezů |
| `npm run build` | prošlo |
| `scripts/qa/migrace-doruceni-kontroly.sh` | **65 kontrol, 0 chyb** na PostgreSQL 18.7 |

Oproti dokumentu 12 přibyly čtyři testy karty upozornění — včetně toho, že
při **čerstvém** opakování detekce výpadku mlčí.

Při doplňování detekce spadl lint na pravidle čistoty vykreslování:
`Date.now()` uvnitř komponenty dává nestabilní výsledek při každém
překreslení. Minuty se proto počítají na serveru a komponenta dostává
hotové číslo.

---

## 6. Co čeká na tvoje rozhodnutí

1. Schválit tenhle postup a říct, kdy do toho jdeme.
2. Rozhodnout o soukromém odkazu na WhatsApp (dokument 12, oddíl 3.3).
3. Rozhodnout, jestli chceš upravit formulaci o přístupu do Fit Talíře
   (oddíl 2.5). Na nasazení to nemá vliv.

Nic z toho není nasazené, nic necommitnuté, migrace nespuštěná a
v Systeme.io po testu T8 nezůstal žádný testovací objekt.
