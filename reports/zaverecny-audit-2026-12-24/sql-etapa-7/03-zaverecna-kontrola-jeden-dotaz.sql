-- Závěrečná kontrola po nasazení (etapa 7) — všechny čtyři kontroly v jednom
-- dotazu a jedné výsledkové tabulce.
--
-- POUZE ČTENÍ. Dotaz nic nezapisuje, nemaže ani nezakládá: jsou to jen
-- selecty a county nad třemi tabulkami.
--
-- Spusť celý soubor najednou (Supabase → SQL Editor → Run) a výsledek
-- stáhni jako jedno CSV. Vrátí šest řádků — čtyři kontroly, z nichž dvě
-- jsou rozdělené na samostatný údaj a samostatný verdikt — se sloupci:
--
--   kontrola | ocekavany_vysledek | skutecnost | verdikt
--
-- Verdikt:
--   OK         = kontrola prošla
--   POZOR      = je co řešit
--   ÚDAJ       = přehled, který se automaticky nehodnotí
--   K OVĚŘENÍ  = není to chyba, ale stojí za odečet
--
-- Časy ve výsledku jsou v pražském čase.

with
-- 1a. Rozpis stavů uvítacího e-mailu u všech evidovaných událostí.
stavy as (
  select coalesce(
           string_agg(
             welcome_email_status || ' = ' || pocet,
             ', ' order by welcome_email_status
           ),
           'tabulka je prázdná'
         ) as rozpis
  from (
    select welcome_email_status, count(*)::int as pocet
    from public.integration_webhook_events
    group by 1
  ) s
),

-- 1b. Dokončená objednávka, u které se o uvítacím e-mailu dosud nerozhodlo.
--     Po dokončení zpracování musí být stav triggered, not_triggered
--     nebo unverified — nikdy pending.
nerozhodnute as (
  select
    count(*)::int as pocet,
    array_to_string(
      (array_agg(external_document_id order by received_at desc))[1:5], ', '
    ) as seznam
  from public.integration_webhook_events
  where status = 'completed'
    and welcome_email_status = 'pending'
),

-- 2. Tep plánovače na VPS.
tep as (
  select
    count(*)::int        as radku,
    max(last_success_at) as posledni
  from public.integration_sweep_heartbeat
),

-- 3. Zámek mutace štítků, který přežil svoji splatnost o víc než 10 minut.
zamky as (
  select
    count(*)::int as pocet,
    array_to_string(
      (array_agg(systeme_contact_id || '/' || systeme_tag_id order by locked_until))[1:5], ', '
    ) as seznam
  from public.integration_tag_mutation_locks
  where locked_until < now() - interval '10 minutes'
),

-- 4. Událost, které vypršel čas naplánovaného opakování o víc než 15 minut.
opakovani as (
  select
    count(*)::int as pocet,
    array_to_string(
      (array_agg(external_document_id order by next_retry_at))[1:5], ', '
    ) as seznam
  from public.integration_webhook_events
  where next_retry_at is not null
    and next_retry_at < now() - interval '15 minutes'
)

select kontrola, ocekavany_vysledek, skutecnost, verdikt
from (
  select
    1 as poradi,
    '1a. Rozpis stavů uvítacího e-mailu'::text as kontrola,
    'historické řádky legacy nebo not_triggered, objednávky po nasazení triggered'::text as ocekavany_vysledek,
    stavy.rozpis::text as skutecnost,
    'ÚDAJ (nehodnotí se automaticky)'::text as verdikt
  from stavy

  union all
  select
    2,
    '1b. Dokončená objednávka s nerozhodnutým uvítacím e-mailem',
    'žádná taková událost (0)',
    'událostí: ' || pocet
      || case when pocet = 0 then '' else ', doklady: ' || seznam end
      || case when pocet > 5 then ' a další' else '' end,
    case when pocet = 0 then 'OK' else 'POZOR' end
  from nerozhodnute

  union all
  select
    3,
    '2a. Tep plánovače — existuje záznam o posledním běhu',
    'právě jeden řádek',
    'řádků: ' || radku,
    case when radku = 1 then 'OK' else 'POZOR' end
  from tep

  union all
  select
    4,
    '2b. Tep plánovače — stáří posledního úspěšného běhu',
    'pod 6 minut (plánovač běží každých 5 minut)',
    case
      when posledni is null then 'tep nebyl nikdy zapsán'
      else to_char(posledni at time zone 'Europe/Prague', 'DD.MM.YYYY HH24:MI:SS')
           || ' (před ' || round(extract(epoch from (now() - posledni)) / 60.0)::int || ' min)'
    end,
    case
      when posledni is null then 'POZOR'
      when now() - posledni < interval '6 minutes'  then 'OK'
      when now() - posledni < interval '20 minutes' then 'K OVĚŘENÍ — vynechané kolo'
      else 'POZOR — hlídka v administraci už hlásí výpadek'
    end
  from tep

  union all
  select
    5,
    '3. Zámky mutace štítků po splatnosti (nad 10 minut)',
    'žádný takový zámek (0)',
    'zámků: ' || pocet
      || case when pocet = 0 then '' else ', kontakt/štítek: ' || seznam end
      || case when pocet > 5 then ' a další' else '' end,
    case when pocet = 0 then 'OK' else 'POZOR' end
  from zamky

  union all
  select
    6,
    '4. Události čekající na opakování po splatnosti (nad 15 minut)',
    'žádná taková událost (0)',
    'událostí: ' || pocet
      || case when pocet = 0 then '' else ', doklady: ' || seznam end
      || case when pocet > 5 then ' a další' else '' end,
    case when pocet = 0 then 'OK' else 'POZOR' end
  from opakovani
) vysledek
order by poradi;
