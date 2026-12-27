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
