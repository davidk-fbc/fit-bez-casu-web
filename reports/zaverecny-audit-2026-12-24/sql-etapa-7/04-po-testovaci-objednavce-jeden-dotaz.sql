-- Kontrola po testovací objednávce — všechny čtyři kontroly v jednom dotazu
-- a jedné výsledkové tabulce.
--
-- POUZE ČTENÍ. Dotaz nic nezapisuje, nemaže ani nezakládá.
--
-- Spusť celý soubor najednou a výsledek stáhni jako jedno CSV. Vrátí osm
-- řádků se sloupci:
--
--   kontrola | ocekavany_vysledek | skutecnost | verdikt
--
-- Verdikt: OK = prošlo, POZOR = je co řešit, ÚDAJ = přehled bez hodnocení,
--          K OVĚŘENÍ = není to chyba, ale stojí za odečet.
--
-- DVĚ UPOZORNĚNÍ:
--
-- 1. Dotaz bere **poslední přijatou událost**, ne událost hledanou podle
--    čísla. Ve SimpleShopu vidíš číslo objednávky `TEST000xx`, v databázi je
--    klíčem číselné ID dokladu — sloupec povoluje jen číslice, takže podle
--    `TEST…` se hledat nedá. Spusť dotaz krátce po testu; kdyby mezitím
--    přišla skutečná objednávka, poslední událost už bude její.
--
-- 2. `measurement_status = 'sent'` znamená jen „web nákup převzal".
--    O zahození testovacího dokladu rozhoduje web až za touhle odpovědí,
--    takže v GA4 ani v Metě se neobjeví nic.
--
-- Časy ve výsledku jsou v pražském čase.

with
-- Poslední přijatá událost.
posledni as (
  select *
  from public.integration_webhook_events
  order by received_at desc
  limit 1
),

-- Nákup zapsaný k té události. Vazba je `integration_event_id`, které je
-- v tabulce unikátní — na jednu událost připadá nejvýš jeden nákup.
nakup as (
  select
    p.id as event_id,
    sp.is_test,
    sp.service_type,
    sp.amount,
    sp.currency,
    sp.paid_on
  from posledni p
  left join public.service_purchases sp on sp.integration_event_id = p.id
),

-- Cokoli nedotaženého, napříč celou tabulkou.
rozpracovane as (
  select
    count(*)::int as pocet,
    array_to_string(
      (array_agg(external_document_id order by received_at desc))[1:5], ', '
    ) as seznam
  from public.integration_webhook_events
  where status in ('received', 'processing', 'retryable_error', 'permanent_error')
     or welcome_email_status in ('pending', 'not_triggered', 'unverified')
),

tep as (
  select
    count(*)::int        as radku,
    max(last_success_at) as posledni_beh
  from public.integration_sweep_heartbeat
)

select kontrola, ocekavany_vysledek, skutecnost, verdikt
from (
  select
    1 as poradi,
    '1a. Poslední událost — o jakou objednávku jde'::text as kontrola,
    'doklad testovací objednávky, produkt 153112, služba email_consultation_renewal'::text as ocekavany_vysledek,
    ('doklad ' || external_document_id
      || ', objednávka ' || coalesce(external_order_number, '—')
      || ', produkt ' || coalesce(external_product_id, '—')
      || ', služba ' || coalesce(service_key, '—')
      || ', přijato ' || to_char(received_at at time zone 'Europe/Prague', 'DD.MM.YYYY HH24:MI:SS'))::text as skutecnost,
    'ÚDAJ (podle něj poznáš, že dotaz kouká na správnou objednávku)'::text as verdikt
  from posledni

  union all
  select
    2,
    '1b. Poslední událost — stav zpracování',
    'Dokončeno (completed) na první pokus',
    'stav ' || status || ', pokusů ' || attempt_count
      || ', chyba: ' || coalesce(last_error_code, '—')
      || ', zpracováno ' || coalesce(to_char(processed_at at time zone 'Europe/Prague', 'DD.MM.YYYY HH24:MI:SS'), '—'),
    case
      when status = 'completed' and attempt_count = 1 then 'OK'
      when status = 'completed' then 'K OVĚŘENÍ — dokončeno až na opakování'
      else 'POZOR'
    end
  from posledni

  union all
  select
    3,
    '1c. Poslední událost — fáze štítku v Systeme.io',
    'added (Štítek přidán)',
    'fáze ' || mutation_phase
      || ', štítek už byl na kontaktu: ' || coalesce(tag_was_present::text, 'neví se'),
    case when mutation_phase = 'added' then 'OK' else 'POZOR' end
  from posledni

  union all
  select
    4,
    '1d. Poslední událost — uvítací e-mail',
    'triggered (Automatizace spuštěna)',
    'stav ' || welcome_email_status
      || ', rozhodnuto ' || coalesce(to_char(welcome_email_decided_at at time zone 'Europe/Prague', 'DD.MM.YYYY HH24:MI:SS'), '—'),
    case
      when welcome_email_status = 'triggered' then 'OK'
      when welcome_email_status = 'unverified' then 'POZOR — přidání štítku se nepotvrdilo, neopakovat bez rozmyslu'
      else 'POZOR'
    end
  from posledni

  union all
  select
    5,
    '1e. Předání nákupu webu (měření)',
    'sent — web nákup převzal; do GA4 ani Mety se testovací doklad nedostane',
    'stav ' || coalesce(measurement_status, '—')
      || ', chyba: ' || coalesce(measurement_last_error_code, '—'),
    case
      when measurement_status = 'sent'
        then 'ÚDAJ — web nákup převzal; naměřeno tím není nic'
      else 'K OVĚŘENÍ — web nákup nepřevzal (týká se měření, ne doručení e-mailu)'
    end
  from posledni

  union all
  select
    6,
    '2. Nákup je zapsaný jako testovací',
    'is_test = true',
    case
      when is_test is null then 'k události není zapsaný žádný nákup'
      else 'is_test = ' || is_test::text
           || ', služba ' || coalesce(service_type, '—')
           || ', ' || coalesce(amount::text, '—') || ' ' || coalesce(currency, '')
           || ', uhrazeno ' || coalesce(to_char(paid_on, 'DD.MM.YYYY'), '—')
    end,
    case
      when is_test is true then 'OK'
      when is_test is false then 'POZOR — testovací objednávka je vedená jako ostrá'
      else 'POZOR — nákup k události chybí'
    end
  from nakup

  union all
  select
    7,
    '3. Nic nezůstalo rozpracované',
    'žádná taková událost (0)',
    'událostí: ' || pocet
      || case when pocet = 0 then '' else ', doklady: ' || seznam end
      || case when pocet > 5 then ' a další' else '' end,
    case when pocet = 0 then 'OK' else 'POZOR' end
  from rozpracovane

  union all
  select
    8,
    '4. Tep plánovače pořád tluče',
    'jeden řádek, stáří pod 6 minut',
    case
      when posledni_beh is null then 'řádků: ' || radku || ', tep nebyl nikdy zapsán'
      else 'řádků: ' || radku || ', '
           || to_char(posledni_beh at time zone 'Europe/Prague', 'DD.MM.YYYY HH24:MI:SS')
           || ' (před ' || round(extract(epoch from (now() - posledni_beh)) / 60.0)::int || ' min)'
    end,
    case
      when radku <> 1 or posledni_beh is null then 'POZOR'
      when now() - posledni_beh < interval '6 minutes'  then 'OK'
      when now() - posledni_beh < interval '20 minutes' then 'K OVĚŘENÍ — vynechané kolo'
      else 'POZOR — hlídka v administraci už hlásí výpadek'
    end
  from tep
) vysledek
order by poradi;
