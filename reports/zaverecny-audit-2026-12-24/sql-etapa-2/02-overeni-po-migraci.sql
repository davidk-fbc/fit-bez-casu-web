-- Etapa 2 — ověření po migraci. Jen čte, nic nemění.
-- Spustit celé najednou. Sloupec verdikt musí být u všech řádků "SEDÍ".
-- Řádky s očekáváním "info" nic nehodnotí, jen vypisují zjištěný stav.
-- UTC je nutné: otisk C1 se počítá z textové podoby řádku a časy se v ní
-- vykreslují podle časové zóny spojení.

set time zone 'UTC';

with kontroly (poradi, kontrola, ocekavano, skutecnost) as (

  -- A. Struktura
  select 1, 'A1 nových sloupců welcome_email_*', '5',
    (select count(*)::text from information_schema.columns
      where table_schema = 'public' and table_name = 'integration_webhook_events'
        and column_name like 'welcome\_email\_%')
  union all
  select 2, 'A2 nových CHECK omezení', '3',
    (select count(*)::text from pg_constraint
      where conrelid = 'public.integration_webhook_events'::regclass
        and conname in ('integration_webhook_events_welcome_email_status_check',
                        'integration_webhook_events_welcome_email_note_check',
                        'integration_webhook_events_welcome_email_resolution_check'))
  union all
  select 3, 'A3 částečný index pro otevřené případy', '1',
    (select count(*)::text from pg_class
      where relname = 'integration_webhook_events_welcome_email_open_idx' and relkind = 'i')
  union all
  select 4, 'A4 nové tabulky (zámky, tep plánovače)', '2',
    (select count(*)::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r'
        and c.relname in ('integration_tag_mutation_locks', 'integration_sweep_heartbeat'))
  union all
  select 5, 'A5 obě nové tabulky mají zapnuté RLS', '2',
    (select count(*)::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relrowsecurity
        and c.relname in ('integration_tag_mutation_locks', 'integration_sweep_heartbeat'))
  union all
  select 6, 'A6 nových funkcí', '5',
    (select count(*)::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname in
        ('claim_systeme_tag_mutation', 'release_systeme_tag_mutation',
         'set_systeme_welcome_email_status', 'resolve_systeme_welcome_email',
         'record_systeme_sweep_success'))
  union all
  select 7, 'A7 všech 5 funkcí je security definer s pevným search_path', '5',
    (select count(*)::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prosecdef
        and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) x where x like 'search\_path=%')
        and p.proname in
        ('claim_systeme_tag_mutation', 'release_systeme_tag_mutation',
         'set_systeme_welcome_email_status', 'resolve_systeme_welcome_email',
         'record_systeme_sweep_success'))

  -- B. Oprávnění
  union all
  select 8, 'B1 serverové funkce NEJSOU volatelné pro anon/authenticated', '0',
    (select count(*)::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname in
        ('claim_systeme_tag_mutation', 'release_systeme_tag_mutation',
         'set_systeme_welcome_email_status', 'record_systeme_sweep_success')
        and (has_function_privilege('anon', p.oid, 'execute')
          or has_function_privilege('authenticated', p.oid, 'execute')))
  union all
  select 9, 'B2 serverové funkce jsou volatelné pro service_role', '4',
    (select count(*)::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname in
        ('claim_systeme_tag_mutation', 'release_systeme_tag_mutation',
         'set_systeme_welcome_email_status', 'record_systeme_sweep_success')
        and has_function_privilege('service_role', p.oid, 'execute'))
  union all
  select 10, 'B3 ruční dořešení smí volat přihlášená správkyně', 'true',
    (select has_function_privilege('authenticated', p.oid, 'execute')::text
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = 'resolve_systeme_welcome_email')
  union all
  select 11, 'B4 ruční dořešení NESMÍ volat nepřihlášený anon', 'false',
    (select has_function_privilege('anon', p.oid, 'execute')::text
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = 'resolve_systeme_welcome_email')

  -- C. Data: nic se nesmělo ztratit ani změnit
  union all
  select 12, 'C1 souhrnný otisk všech řádků bez updated_at a nových sloupců',
    '918a0accd5d88170d93b65ed095f631a',
    (select md5(string_agg(
        md5(((to_jsonb(t)
              - 'welcome_email_status' - 'welcome_email_decided_at'
              - 'welcome_email_resolved_at' - 'welcome_email_resolved_by'
              - 'welcome_email_resolution_note') - 'updated_at')::text),
        '|' order by t.received_at, t.id))
      from public.integration_webhook_events t)
  union all
  select 13, 'C2 počet řádků', '12',
    (select count(*)::text from public.integration_webhook_events)
  union all
  select 14, 'C3 welcome_email_status = legacy', '12',
    (select count(*)::text from public.integration_webhook_events where welcome_email_status = 'legacy')
  union all
  select 15, 'C4 welcome_email_status = not_triggered', '0',
    (select count(*)::text from public.integration_webhook_events where welcome_email_status = 'not_triggered')
  union all
  select 16, 'C5 welcome_email_status = pending', '0',
    (select count(*)::text from public.integration_webhook_events where welcome_email_status = 'pending')
  union all
  select 17, 'C6 ostatní nové sloupce jsou prázdné', '12',
    (select count(*)::text from public.integration_webhook_events
      where welcome_email_decided_at is null and welcome_email_resolved_at is null
        and welcome_email_resolved_by is null and welcome_email_resolution_note is null)
  union all
  select 18, 'C7 nová výchozí hodnota pro další objednávky', 'pending',
    (select btrim(replace(column_default, '::text', ''), '''') from information_schema.columns
      where table_schema = 'public' and table_name = 'integration_webhook_events'
        and column_name = 'welcome_email_status')

  -- D. Stav, ve kterém má být těsně po migraci
  union all
  select 19, 'D1 tabulka zámků je prázdná', '0',
    (select count(*)::text from public.integration_tag_mutation_locks)
  union all
  select 20, 'D2 tep plánovače zatím nemá řádek (timer ještě neběží)', '0',
    (select count(*)::text from public.integration_sweep_heartbeat)

  -- E. Jen informace, nehodnotí se
  union all
  select 21, 'E1 projekt vede registr migrací', 'info',
    (select case when to_regclass('supabase_migrations.schema_migrations') is null
                 then 'ne' else 'ano' end)
)
select
  kontrola,
  ocekavano,
  skutecnost,
  case
    when ocekavano = 'info' then 'INFO'
    when skutecnost is null then 'NESEDÍ (prázdno)'
    when ocekavano = skutecnost then 'SEDÍ'
    else 'NESEDÍ'
  end as verdikt
from kontroly
order by poradi;
