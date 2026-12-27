# Etapa 1 — záloha produkčních dat (čeká na tvoje potvrzení)

**Datum:** 26. 12. 2026
**Stav:** **nic nespuštěno.** Tenhle dokument je zadání pro etapu 1 a plné
znění migrace, která poběží až v etapě 2.

---

## 0. Co jsem před nasazením doplnil a prověřil

### 0.1 Tep plánovače (tvůj první bod)

Měl jsi pravdu, že detekce výpadku postavená jen na stáří splatného
opakování je slepá nad prázdnou frontou — a prázdná bude fronta většinu
času. Doplnil jsem **jeden řádek s časem posledního úspěšného kola**:

* `integration_sweep_heartbeat` — primární klíč je `boolean` s kontrolou,
  takže **druhý řádek v tabulce nemůže vzniknout** a zápis je obyčejný
  upsert bez zámku;
* `record_systeme_sweep_success()` — volatelná jen serverem, volá se na
  **samém konci** kola, takže se nezapíše, když kolo spadne;
* karta upozornění hlásí výpadek, když se plánovač neozval **20 minut**
  (čtyři zmeškaná kola) — a nově to hlásí **i tehdy, když fronta je
  prázdná**; místo zeleného „nic nečeká" svítí varování.

Žádná nová infrastruktura: stejná tabulka upozornění, stejný dotaz, stejná
karta. Tři testy navíc, včetně toho, že se při čerstvém tepu **neozve**,
a že se před prvním během plánovače nehlásí výpadek.

### 0.2 `legacy` nesmí zakrýt nedokončené objednávky (tvůj druhý bod)

Tohle byl **skutečný nález, ne formalita.** Původní migrace označovala za
`legacy` úplně všechny existující řádky. Tím by se ztratilo upozornění,
které administrace dosud u detailu události vypisovala: **dokončená
objednávka, u které štítek na kontaktu už byl** (`tag_was_present`).
Přidání už přítomného štítku v systeme.io nespustí nic, takže uvítací
zpráva neodešla — a právě tyhle řádky by `legacy` umlčelo.

Migrace teď existující řádky rozděluje:

| Stav objednávky | Nový stav doručení | Proč |
|---|---|---|
| `completed` + štítek už byl | **`not_triggered`** | zpráva neodešla, čeká na člověka |
| `completed` nebo `ignored` bez předchozího štítku | `legacy` | zprávu poslala kampaň, dořešovat není co |
| `received`, `processing`, `retryable_error`, `permanent_error` | **`pending`** | objednávka není hotová, doručení se teprve rozhodne |

Ověřeno na skutečném Postgresu nad šesti řádky, jeden pro každý případ.
Kolik jich je v produkci, zjistíš dotazem v oddílu 2.3 — **ještě před tím,
než migrace poběží**.

### 0.3 Diff proti `origin/main`

`origin/main` je na `55c99a1`. Proti němu je **11 změněných a 11 nových
souborů, +1077 / −94 řádků**, všechno v oblasti integrace SimpleShop →
systeme.io:

* `lib/integrations/` — processor, repository, sweep, products, display
* `lib/dal/integrations.ts`, `app/actions/integrations.ts`
* `components/integrations/` — karta upozornění, detail události, ruční dořešení
* `app/api/cron/integrations/sweep/route.ts`
* `deploy/vps/` (čtyři soubory), `scripts/qa/migrace-doruceni-kontroly.sh`
* `supabase/migrations/20261225090000_…sql`, `lib/supabase/database.types.ts`

Prošel jsem všechny hunky. **Nic nesouvisejícího tam není** — žádná změna
v marketingu, blogu, zakázkách ani přihlašování, žádné `console.log`,
`TODO`, `.only(`, zakomentovaný kód ani přeformátování cizích souborů.
Jediná změna, která nevypadá na první pohled jako součást tématu, je
popisek fáze `removed` („Štítek odebrán" → „Odebrání vyřízeno"); patří
tam, protože nový cyklus tou fází prochází i tehdy, když žádný štítek
odebírat nebylo potřeba.

### 0.4 Tajné údaje

Prohledal jsem všechny změněné i nové soubory na tvary tajemství (JWT,
`sk_live`/`sk_test`, dlouhé base64, přiřazení do `secret`/`token`/`key`/
`password`). **Nalezeno nic.** Dál:

* `deploy/vps/integrace-sweep.env.priklad` obsahuje jen zástupnou hodnotu
  `sem-patri-stejna-hodnota-jako-CRON_SECRET`;
* jednotka timeru bere tajemství z `EnvironmentFile`, do curlu ho předává
  hlavičkou z proměnné prostředí, **nikdy na příkazové řádce** (tam by ho
  `ps` ukázal každému uživateli serveru);
* `.gitignore` drží `.env` i `.env.*`, sledovaný je jen `.env.example`;
* v repozitáři není jediný sledovaný soubor s reálnými hodnotami.

### 0.5 Kontroly po těchhle změnách

| Kontrola | Výsledek |
|---|---|
| `npx vitest run` | **189 souborů, 2961 testů, 0 pádů** |
| `npx tsc --noEmit` | bez chyb |
| `npx eslint .` | bez nálezů |
| `npm run build` | prošlo |
| `scripts/qa/migrace-doruceni-kontroly.sh` | **80 kontrol, 0 chyb** (PostgreSQL 18.7) |

Oproti dokumentu 13 přibylo 6 testů a 15 kontrol na skutečném Postgresu —
8 na tep plánovače (včetně toho, že druhý řádek v tabulce nemůže vzniknout)
a 7 na rozdělení existujících řádků podle stavu objednávky.

---

## 1. Proč záloha, a čeho přesně

Administrace jede na Supabase projektu **„Admin Fit bez času"**
(`usuhuricohbyqpnwtmkq`) na **Free plánu, kde zálohy neexistují** —
dashboard hlásí „No backups" a Point in Time je placený doplněk. `pg_dump`
ani Supabase CLI nepomůžou, protože potřebují heslo k databázi, které se
v dashboardu nezobrazuje a jde jen resetovat. Platí to pro každou změnu
schématu.

Migrace se dotýká **jediné existující tabulky: `integration_webhook_events`**.
Ostatní objekty jsou nové a prázdné, zálohovat na nich není co. Tahle
tabulka ale nese doklady skutečných objednávek, takže ji zálohujeme celou.

## 2. SQL ke spuštění v SQL editoru Supabase

Spusť postupně a výstupy ulož. **Žádný z dotazů nic nemění.**

### 2.1 Obsah tabulky

```sql
select jsonb_pretty(jsonb_agg(to_jsonb(t) order by t.received_at))
from public.integration_webhook_events t;
```

Výstup ulož jako `~/prace/zaloha-admin-2026-12-26/integration_webhook_events.csv`.
**Mimo repozitář.**

> **Oprava:** napsal jsem dřív, že jsou v něm e-maily zákaznic. Nejsou.
> Tabulka nese e-mail **jen jako otisk** (`customer_email_hash`) — žádnou
> adresu ani jméno. Jsou v ní čísla dokladů, čísla objednávek a ID kontaktů
> v systeme.io, takže soubor pořád nepatří do repozitáře ani do chatu, ale
> otevřené osobní údaje v něm nejsou. Mění to, jak se s ním dá zacházet,
> tak to říkám natvrdo.

### 2.2 Otisk pro pozdější důkaz, že migrace nic nezměnila

```sql
select t.id, md5(to_jsonb(t)::text) as otisk
from public.integration_webhook_events t
order by t.received_at;
```

Ulož jako `otisky-pred.csv`. Po migraci spustíme tentýž dotaz s odečtením
nových sloupců; shoda otisků je důkaz, že se **nezměnila jediná existující
hodnota**.

### 2.3 Náhled, co migrace komu přiřadí

```sql
select
  status,
  tag_was_present,
  count(*) as radku,
  case
    when status = 'completed' and tag_was_present is true then 'not_triggered'
    when status in ('completed', 'ignored') then 'legacy'
    else 'pending'
  end as dostane_stav
from public.integration_webhook_events
group by status, tag_was_present
order by status, tag_was_present;
```

Tohle je ta kontrola, o kterou ti šlo. **Zajímá nás hlavně řádek
`completed` + `tag_was_present = true`** — kolik objednávek dostane
`not_triggered`, tedy kolik jich bude v administraci čekat na ruční
dořešení hned po migraci. Ať je to číslo jakékoli, je správné: u těch
objednávek uvítací zpráva opravdu neodešla.

### 2.4 Kolik toho vůbec je

```sql
select count(*) as celkem,
       min(received_at) as nejstarsi,
       max(received_at) as nejnovejsi
from public.integration_webhook_events;
```

## 3. Co udělám já, než pustíme etapu 2

Až mi pošleš výstupy:

1. Obnovím zálohu do **čerstvého lokálního Postgresu** (`initdb`, role
   `anon`/`authenticated`/`service_role` jako na Supabase) a porovnám
   `md5(to_jsonb(radek))` řádek po řádku. Shoda = záloha je úplná
   a obnovitelná. Neověřená záloha není záloha.
2. Nad obnovenou kopií **nanečisto pustím migraci** a doložím ti skutečné
   počty z oddílu 2.3 — tedy přesně to, co se stane v produkci.
3. Teprve pak ti předložím etapu 2 k potvrzení.

## 4. Co potřebuju od tebe

Spustit čtyři dotazy z oddílu 2 v SQL editoru Supabase a poslat mi výstupy
2.2, 2.3 a 2.4. Soubor z 2.1 si **ulož u sebe mimo repozitář** a neposílej
mi ho — jsou v něm e-maily zákaznic a pro ověření obnovy mi stačí otisky.

---

## 5. Plné znění migrace (poběží až v etapě 2)

Soubor `supabase/migrations/20261225090000_simpleshop_welcome_email_delivery.sql`
v repozitáři `admin-fit-bez-casu`:

```sql
-- Doručení uvítacího e-mailu při každém zaplaceném nákupu (varianta B).
--
-- Co se mění v chování: uvítací zprávu nově neposílá kampaň, ale přímá akce
-- „Poslat e-mail" v pravidle automatizace systeme.io. Ta se spustí při
-- **každém přidání** štítku, takže opakovaný nákup musí štítek nejdřív
-- odebrat a znovu přidat. Testy T6 a T7
-- (reports/zaverecny-audit-2026-12-24/ v repozitáři fit-bez-casu-web)
-- ukázaly, že přihlášení do kampaně u už přihlášeného kontaktu nedoručí nic,
-- zatímco přímá akce doručila ve všech třech spuštěních.
--
-- Tahle migrace přináší tři věci:
--
--  1. Evidenci doručení (`welcome_email_*`). Externí odeslání **nelze
--     dokázat** - veřejné API systeme.io nemá žádný zdroj o odeslaných
--     e-mailech, jen kontakty a štítky. Proto se nikde netvrdí „odesláno".
--     Rozlišují se tři měřitelné stavy: spuštění automatizace potvrzeno,
--     nespuštěno, a nejistý výsledek. Čtvrtý stav vzniká ručním dořešením.
--
--  2. Zámek na dvojici kontakt+štítek. Unikátní klíč dokladu zaručuje jedno
--     zpracování jednoho dokladu, **ne** jedno odeslání e-mailu: dvě různé
--     objednávky téže zákaznice na stejný produkt jsou dva doklady, dvě
--     události a dva souběžné zábory. Bez zámku by se jejich cykly
--     odebrat/přidat proložily a výsledkem mohl být jeden e-mail místo dvou,
--     tři místo dvou, nebo kontakt bez štítku.
--
--  3. Zápis obojího přes `security definer` funkce se zavřeným ACL.
--
-- Idempotentní schválně: migrace se může pustit víckrát a nic nerozbije.

-- ---------------------------------------------------------------------------
-- 1. Evidence doručení uvítacího e-mailu
-- ---------------------------------------------------------------------------

alter table public.integration_webhook_events
  add column if not exists welcome_email_status text not null default 'legacy',
  add column if not exists welcome_email_decided_at timestamptz null,
  add column if not exists welcome_email_resolved_at timestamptz null,
  -- `on delete restrict` podle zvyklosti ostatních tabulek v projektu.
  -- `set null` by tu bylo nebezpečné: smazání správce by přepsalo sloupec
  -- na NULL a porušilo kontrolu, že ručně vyřešený záznam musí vědět, kdo
  -- ho vyřešil - takže by smazání správce selhalo až na té kontrole.
  add column if not exists welcome_email_resolved_by uuid null references public.admin_users (id) on delete restrict,
  add column if not exists welcome_email_resolution_note text null;

-- Stejný postup jako u `measurement_status`: sloupec vznikne s hodnotou
-- `legacy` a teprve pak se výchozí hodnota změní na `pending`, aby nové
-- řádky začínaly správně a staré se nepřeznačily.
--
-- Oba kroky jsou idempotentní: `add column if not exists` se při opakování
-- přeskočí a `set default` jen přepíše stejnou hodnotu.
alter table public.integration_webhook_events
  alter column welcome_email_status set default 'pending';

-- Ale `legacy` pro úplně všechno by zakrylo objednávky, které doručené
-- nejsou. Proto se existující řádky rozdělí podle toho, co o nich víme:
--
--  * **dokončená objednávka, u které štítek na kontaktu UŽ BYL** →
--    `not_triggered`. Přidání už přítomného štítku v systeme.io nespustí
--    nic, takže uvítací zpráva neodešla. Přesně tyhle řádky dosud
--    vypisovala administrace u detailu události jako upozornění; kdyby
--    teď spadly do `legacy`, upozornění by tiše zmizelo.
--  * **dokončená nebo ignorovaná objednávka bez předchozího štítku** →
--    `legacy`. Uvítací zprávu poslala kampaň, dořešovat není co.
--  * **cokoli nedokončeného** (přijato, zpracovává se, čeká na opakování,
--    trvalá chyba) → `pending`. Doručení se teprve rozhodne; až se
--    objednávka dotáhne, zpracování stav přepíše samo.
--
-- Podmínka `where welcome_email_status = 'legacy'` je tu kvůli opakování
-- migrace: řádky, které už dostaly svůj stav, se podruhé nepřepočítávají.
update public.integration_webhook_events
set welcome_email_status = case
      when status = 'completed' and tag_was_present is true then 'not_triggered'
      when status in ('completed', 'ignored') then 'legacy'
      else 'pending'
    end
where welcome_email_status = 'legacy';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'integration_webhook_events_welcome_email_status_check'
  ) then
    alter table public.integration_webhook_events
      add constraint integration_webhook_events_welcome_email_status_check
      check (
        welcome_email_status in (
          'legacy',
          'pending',
          'triggered',
          'not_triggered',
          'unverified',
          'resolved_manually'
        )
      );
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'integration_webhook_events_welcome_email_note_check'
  ) then
    alter table public.integration_webhook_events
      add constraint integration_webhook_events_welcome_email_note_check
      check (
        welcome_email_resolution_note is null
        or char_length(welcome_email_resolution_note) between 1 and 300
      );
  end if;

  -- Ručně dořešený stav bez času a bez toho, kdo ho vyřešil, by byl
  -- nedohledatelný. Zápis takového řádku je proto zakázaný už v databázi.
  if not exists (
    select 1 from pg_constraint
    where conname = 'integration_webhook_events_welcome_email_resolution_check'
  ) then
    alter table public.integration_webhook_events
      add constraint integration_webhook_events_welcome_email_resolution_check
      check (
        welcome_email_status <> 'resolved_manually'
        or (welcome_email_resolved_at is not null and welcome_email_resolved_by is not null)
      );
  end if;
end $$;

-- Co čeká na ruční dořešení. Částečný index, protože drtivá většina řádků
-- skončí v `triggered` nebo `legacy` a hledá se vždycky jen ve zbytku.
create index if not exists integration_webhook_events_welcome_email_open_idx
  on public.integration_webhook_events (welcome_email_status, received_at desc)
  where welcome_email_status in ('not_triggered', 'unverified');

comment on column public.integration_webhook_events.welcome_email_status is
  'Stav uvítacího e-mailu. triggered = přechod štítku z nepřítomného na přítomný byl potvrzen, takže se pravidlo automatizace spustilo. Prokazatelné odeslání API systeme.io neposkytuje a tenhle sloupec ho netvrdí.';

-- ---------------------------------------------------------------------------
-- 2. Zámek na dvojici kontakt + štítek
-- ---------------------------------------------------------------------------

create table if not exists public.integration_tag_mutation_locks (
  systeme_contact_id text not null check (systeme_contact_id ~ '^[0-9]+$'),
  systeme_tag_id text not null check (systeme_tag_id ~ '^[0-9]+$'),
  owner_token uuid not null,
  event_id uuid not null references public.integration_webhook_events (id) on delete cascade,
  locked_until timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (systeme_contact_id, systeme_tag_id)
);

do $$
begin
  if not exists (
    select 1 from pg_trigger where tgname = 'integration_tag_mutation_locks_set_updated_at'
  ) then
    create trigger integration_tag_mutation_locks_set_updated_at
    before update on public.integration_tag_mutation_locks
    for each row execute function public.set_updated_at();
  end if;
end $$;

alter table public.integration_tag_mutation_locks enable row level security;

revoke all on table public.integration_tag_mutation_locks from public;
revoke all on table public.integration_tag_mutation_locks from anon;
revoke all on table public.integration_tag_mutation_locks from authenticated;
grant select on table public.integration_tag_mutation_locks to authenticated;

create policy integration_tag_mutation_locks_active_admin_select
on public.integration_tag_mutation_locks
for select
to authenticated
using ((select public.is_active_admin()));

/*
 * Převezme výhradní právo měnit jeden štítek na jednom kontaktu.
 *
 * Vlastníkem je `p_owner_token`, což je **zábor události**, ne její id.
 * Je to podstatný rozdíl: když záboru události vyprší lhůta a událost
 * převezme jiný běh, dostane nový token - a tenhle zámek ho nepustí dřív,
 * než vyprší i on. Kdyby byl vlastníkem event_id, oba běhy téže události
 * by si navzájem zámek uznaly a běžely by souběžně. Právě to by vyrobilo
 * dvojí přidání štítku, tedy dvojí e-mail.
 *
 * Lhůta je schválně delší než zábor události (300 s proti 120 s), aby
 * mezi vypršením záboru a vypršením zámku nikdy nevznikla mezera.
 */
create or replace function public.claim_systeme_tag_mutation(
  p_contact_id text,
  p_tag_id text,
  p_owner_token uuid,
  p_event_id uuid,
  p_lease_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_locked integer;
begin
  if p_lease_seconds is null or p_lease_seconds < 30 or p_lease_seconds > 900 then
    raise exception 'invalid tag mutation lease';
  end if;

  insert into public.integration_tag_mutation_locks as locks (
    systeme_contact_id,
    systeme_tag_id,
    owner_token,
    event_id,
    locked_until
  ) values (
    p_contact_id,
    p_tag_id,
    p_owner_token,
    p_event_id,
    now() + make_interval(secs => p_lease_seconds)
  )
  on conflict (systeme_contact_id, systeme_tag_id) do update
  set
    owner_token = excluded.owner_token,
    event_id = excluded.event_id,
    locked_until = excluded.locked_until
  where locks.owner_token = p_owner_token
     or locks.locked_until < now();

  get diagnostics v_locked = row_count;
  return v_locked = 1;
end;
$$;

/*
 * Uvolní zámek, pokud ho opravdu drží tenhle zábor. Cizí zámek nikdy
 * neuvolní - jinak by stačil jeden opožděný běh a rozbil by souběh.
 */
create or replace function public.release_systeme_tag_mutation(
  p_contact_id text,
  p_tag_id text,
  p_owner_token uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deleted integer;
begin
  delete from public.integration_tag_mutation_locks
  where systeme_contact_id = p_contact_id
    and systeme_tag_id = p_tag_id
    and owner_token = p_owner_token;

  get diagnostics v_deleted = row_count;
  return v_deleted = 1;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Zápis stavu uvítacího e-mailu
-- ---------------------------------------------------------------------------

/*
 * Zapíše stav uvítacího e-mailu v průběhu zpracování. Vyžaduje živý zábor,
 * takže událost nemůže přeznačit běh, který o ni mezitím přišel.
 *
 * `resolved_manually` tudy projít nesmí: ruční dořešení má vlastní funkci,
 * která si pamatuje kdo a kdy.
 */
create or replace function public.set_systeme_welcome_email_status(
  p_event_id uuid,
  p_processing_token uuid,
  p_status text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_updated integer;
begin
  if p_status not in ('pending', 'triggered', 'not_triggered', 'unverified') then
    raise exception 'invalid welcome email status';
  end if;

  update public.integration_webhook_events
  set
    welcome_email_status = p_status,
    welcome_email_decided_at = now()
  where id = p_event_id
    and status = 'processing'
    and processing_token = p_processing_token
    -- Ruční dořešení je konečné. Opakované zpracování ho nepřepíše zpátky
    -- na „čeká na vyřešení", jinak by upozornění po vyřešení ožilo.
    and welcome_email_status <> 'resolved_manually';

  get diagnostics v_updated = row_count;
  return v_updated = 1;
end;
$$;

/*
 * Ruční dořešení: správce potvrdí, že uvítací zprávu poslal nebo ověřil.
 *
 * Volá ji přihlášený správce z administrace, ne service_role, takže si
 * **sama hlídá volajícího** přes `is_active_admin()` a `auth.uid()`.
 * Žádný parametr s identitou uživatele nebere - uživatele si bere z relace.
 */
create or replace function public.resolve_systeme_welcome_email(
  p_event_id uuid,
  p_note text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_updated integer;
  v_actor uuid;
  v_note text;
begin
  if not public.is_active_admin() then
    raise exception 'forbidden';
  end if;

  v_actor := auth.uid();
  if v_actor is null then
    raise exception 'forbidden';
  end if;

  v_note := nullif(left(trim(coalesce(p_note, '')), 300), '');

  update public.integration_webhook_events
  set
    welcome_email_status = 'resolved_manually',
    welcome_email_resolved_at = now(),
    welcome_email_resolved_by = v_actor,
    welcome_email_resolution_note = v_note
  where id = p_event_id
    and welcome_email_status in ('not_triggered', 'unverified', 'pending');

  get diagnostics v_updated = row_count;
  return v_updated = 1;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Oprávnění
-- ---------------------------------------------------------------------------
--
-- Nová funkce ve schématu `public` je ve výchozím stavu volatelná i bez
-- přihlášení: `EXECUTE` pro PUBLIC dává Postgres sám a pro `anon`
-- a `authenticated` ho přidají výchozí granty Supabase. Proto se u každé
-- funkce v téhle migraci nejdřív všechno odebere a teprve pak přidělí.

revoke all on function public.claim_systeme_tag_mutation(text, text, uuid, uuid, integer) from public, anon, authenticated;
revoke all on function public.release_systeme_tag_mutation(text, text, uuid) from public, anon, authenticated;
revoke all on function public.set_systeme_welcome_email_status(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.resolve_systeme_welcome_email(uuid, text) from public, anon, authenticated;

grant execute on function public.claim_systeme_tag_mutation(text, text, uuid, uuid, integer) to service_role;
grant execute on function public.release_systeme_tag_mutation(text, text, uuid) to service_role;
grant execute on function public.set_systeme_welcome_email_status(uuid, uuid, text) to service_role;

-- Jediná z nich, kterou volá přihlášený správce. Hlídá si volajícího sama.
grant execute on function public.resolve_systeme_welcome_email(uuid, text) to authenticated;

comment on table public.integration_tag_mutation_locks is
  'Krátkodobý zámek na dvojici kontakt+štítek v systeme.io. Brání proložení dvou cyklů odebrat/přidat, které by změnilo počet odeslaných uvítacích e-mailů.';

-- ---------------------------------------------------------------------------
-- 5. Tep plánovače
-- ---------------------------------------------------------------------------
--
-- Stáří nejstaršího splatného opakování pozná stojící časovač jedině tehdy,
-- když je fronta neprázdná. Při prázdné frontě vypadá vypnutý časovač úplně
-- stejně jako klid, a právě v tom stavu bude většinu času.
--
-- Proto jeden řádek s časem posledního ÚSPĚŠNÉHO kola. Zapisuje se na konci
-- každého kola, i když kolo nic nenašlo - to je celý smysl. Primární klíč je
-- `boolean` s kontrolou `id`, takže v tabulce nikdy nemůže vzniknout druhý
-- řádek a zápis je obyčejný upsert bez zámku.

create table if not exists public.integration_sweep_heartbeat (
  id boolean primary key default true check (id),
  last_success_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

do $$
begin
  if not exists (
    select 1 from pg_trigger where tgname = 'integration_sweep_heartbeat_set_updated_at'
  ) then
    create trigger integration_sweep_heartbeat_set_updated_at
    before update on public.integration_sweep_heartbeat
    for each row execute function public.set_updated_at();
  end if;
end $$;

alter table public.integration_sweep_heartbeat enable row level security;

revoke all on table public.integration_sweep_heartbeat from public;
revoke all on table public.integration_sweep_heartbeat from anon;
revoke all on table public.integration_sweep_heartbeat from authenticated;
grant select on table public.integration_sweep_heartbeat to authenticated;

create policy integration_sweep_heartbeat_active_admin_select
on public.integration_sweep_heartbeat
for select
to authenticated
using ((select public.is_active_admin()));

/*
 * Zapíše, že kolo doběhlo. Volá ji sweep na samém konci, takže řádek
 * nevznikne, když kolo spadne - a tím se stojící časovač pozná i tehdy,
 * když fronta zůstává prázdná.
 */
create or replace function public.record_systeme_sweep_success()
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
begin
  insert into public.integration_sweep_heartbeat as tep (id, last_success_at)
  values (true, v_now)
  on conflict (id) do update set last_success_at = v_now
  where tep.last_success_at < v_now;

  return v_now;
end;
$$;

revoke all on function public.record_systeme_sweep_success() from public, anon, authenticated;
grant execute on function public.record_systeme_sweep_success() to service_role;

comment on table public.integration_sweep_heartbeat is
  'Jeden řádek s časem posledního úspěšného kola sweepu. Bez něj by se vypnutý časovač nad prázdnou frontou nedal odlišit od klidu.';
```

---

## 6. Výsledek obnovy zálohy (26. 12. 2026, 17:20)

Export z kroku 2 je na serveru v `~/prace/zaloha-admin-2026-12-26/integration_webhook_events.csv`
(17 143 B). Obnovil jsem ho do čistého Postgresu 18.7 se schématem administrace
(44 migrací, ta nová vynechaná) a nad obnovenými daty nanečisto pustil migraci.
Skript: čistý cluster v adresáři na jedno použití pod `~/prace`, jen unixový socket,
po doběhnutí smazaný. **20 kontrol, 0 chyb.**

Obnova proběhla přes `jsonb_populate_record` z JSON záznamů zálohy, se
`session_replication_role = replica` — stejně jako to dělá `pg_restore`. Tím se
nespustily triggery ani kontroly cizích klíčů, takže se řádky obnovily přesně
v té podobě, v jaké byly vyexportované.

### 6.1 Záloha je obnovitelná

| Co | Výsledek |
|---|---|
| Obnovených řádků | **12** |
| Unikátních `id` | **12** |
| Sloupců v každém řádku | **34** (shoda se schématem před migrací) |
| Neplatný JSON | **0** |
| Otisky obnovené kopie | zapsané do `~/prace/zaloha-admin-2026-12-26/otisky-obnovene-kopie.csv` |

Zbývá jediné: porovnat tyhle otisky s otisky z produkce (krok 3). Pak je záloha
ověřená v plném smyslu — nejen že se dá načíst, ale že nese **tytéž hodnoty**.

### 6.2 Historické objednávky — odpověď na kontrolu „nezakryje to nedokončené objednávky?"

Tohle se teď dá říct ze skutečných produkčních dat, ne z testovacího vzorku.
**Všech 12 řádků je `completed` a má `tag_was_present = false`.** Migrace jim tedy
přiřadí:

| Status po migraci | Řádků |
|---|---|
| `legacy` | **12** |
| `not_triggered` | **0** |
| `pending` | **0** |

Žádná historická objednávka není nedokončená a žádná nemá štítek, který už na
kontaktu byl. **Označení `legacy` tedy nemá co zakrýt.** Trojcestné mapování, které
jsem do migrace kvůli téhle kontrole doplnil, nad produkčními daty nic nepřepíná —
ale zůstává správně pro případ, že by mezi zálohou a migrací přišla nová objednávka.

Důsledek pro krok 4: **dotaz 04 vrátí prázdný výsledek.** To je správná odpověď, ne chyba.

### 6.3 Co migrace na existujících řádcích změní — jedna věc, kterou jsem nečekal

Migrace na historických řádcích přepíše **`updated_at`**. Není to chyba v migraci:
na tabulce je od 1. 8. 2026 trigger `integration_webhook_events_set_updated_at`,
který při každém `UPDATE` nastaví `updated_at = now()`. `UPDATE`, kterým migrace
přiřazuje `welcome_email_status`, ten trigger spustí.

Změřeno nad obnovenými produkčními daty:

| Kontrola | Výsledek |
|---|---|
| Řádků se změněným `updated_at` | **12 ze 12** |
| Řádků, kde se po odečtení pěti nových sloupců **a `updated_at`** nezměnilo vůbec nic | **12 ze 12** |
| Nové sloupce mimo `welcome_email_status` | u všech 12 prázdné |
| `received_at`, `processed_at` a ostatní hodnoty | beze změny |
| Uklizené řádky (`admin_cleanup_completed_at` není prázdné) | **4**, ochranný trigger `protect_integration_admin_cleanup_checkpoint` je neodmítl |
| Druhý běh migrace | prošel, `legacy` zůstává 12 (idempotence nad produkčními daty) |

**Viditelný dopad v administraci: žádný.** Detail události zobrazuje
`processed_at ?? updated_at` (`components/integrations/integration-event-detail.tsx:18`) —
a `processed_at` je vyplněné u všech 12 řádků, takže se `updated_at` u žádného
z nich nezobrazuje. Nikde jinde se `updated_at` téhle tabulky nečte.

**Dvě praktické konsekvence:**

1. **Ověření po migraci (etapa 2) musí odečíst i `updated_at`**, jinak ohlásí
   neshodu u všech řádků. Správný tvar:
   `md5(((to_jsonb(t) - 'welcome_email_status' - 'welcome_email_decided_at' - 'welcome_email_resolved_at' - 'welcome_email_resolved_by' - 'welcome_email_resolution_note') - 'updated_at')::text)`
   Nad obnovenou kopií tahle podoba sedí u **12 z 12** řádků.
2. **Dalo by se tomu zabránit** — `alter table … disable trigger …` kolem toho
   jediného `UPDATE`. **Nedoporučuju to.** Vypnutý trigger uvnitř migrace je větší
   riziko (kdyby zůstal vypnutý, přestane se tiše udržovat `updated_at` u celé
   tabulky) než ztráta technického razítka, které u těchhle 12 řádků nic nečte.
   Rozhodnutí je na majiteli.

---

## 7. Uzavření etapy 1 (27. 12. 2026)

Porovnání otisků se nakonec udělalo jinak, než bylo v plánu, a průkazněji:
očekávaná hodnota C1 v ověřovacím dotazu etapy 2 byla spočítaná **z obnovené
zálohy** a produkce po migraci vrátila tutéž hodnotu. Všech 12 řádků je tedy
po odečtení `updated_at` a nových sloupců bajt po bajtu shodných se zálohou.

**Etapa 1 je uzavřená.** Podrobnosti a jedna výhrada k `updated_at`:
[17-etapa-2-migrace.md](17-etapa-2-migrace.md), oddíl 2.
