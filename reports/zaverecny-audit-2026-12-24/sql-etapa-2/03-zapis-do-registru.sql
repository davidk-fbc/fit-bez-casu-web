-- Etapa 2, krok 3 — zápis této migrace do registru migrací.
-- Jediný zápis v souboru, idempotentní: druhé spuštění už nic nepřidá.
-- Nedotýká se žádné jiné migrace ani žádných dat v tabulkách aplikace.
-- Výsledek je vidět ve výpisu na konci: jeden řádek = zapsáno.

do $$
declare
  v_version   text := '20261225090000';
  v_name      text := 'simpleshop_welcome_email_delivery';
  v_ma_name   boolean;
  v_ma_stmt   boolean;
  v_uz_tam    boolean;
  v_sloupce   text;
  v_hodnoty   text;
begin
  if to_regclass('supabase_migrations.schema_migrations') is null then
    raise notice 'Registr migrací neexistuje — nezapisuji nic.';
    return;
  end if;

  execute format(
    'select exists (select 1 from supabase_migrations.schema_migrations where version = %L)',
    v_version
  ) into v_uz_tam;

  if v_uz_tam then
    raise notice 'Migrace % už v registru je — nezapisuji nic.', v_version;
    return;
  end if;

  select
    count(*) filter (where column_name = 'name') > 0,
    count(*) filter (where column_name = 'statements') > 0
  into v_ma_name, v_ma_stmt
  from information_schema.columns
  where table_schema = 'supabase_migrations' and table_name = 'schema_migrations';

  v_sloupce := 'version';
  v_hodnoty := quote_literal(v_version);

  if v_ma_name then
    v_sloupce := v_sloupce || ', name';
    v_hodnoty := v_hodnoty || ', ' || quote_literal(v_name);
  end if;

  if v_ma_stmt then
    v_sloupce := v_sloupce || ', statements';
    v_hodnoty := v_hodnoty || ', array[]::text[]';
  end if;

  execute format(
    'insert into supabase_migrations.schema_migrations (%s) values (%s)',
    v_sloupce, v_hodnoty
  );

  raise notice 'Zapsáno do registru: %', v_version;
end
$$;

select
  version                                                        as zapsana_verze,
  (select count(*) from supabase_migrations.schema_migrations)   as migraci_v_registru_celkem
from supabase_migrations.schema_migrations
where version = '20261225090000';
