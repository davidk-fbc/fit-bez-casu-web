-- Etapa 1, krok 4 — historické nedokončené objednávky. Jen čte.
-- Vypisuje jen řádky, které nejsou dokončené, nebo u kterých štítek na
-- kontaktu už byl. Poslední sloupec ukazuje stav, který jim migrace přiřadí.
-- Podle zálohy má vyjít prázdný výsledek. Žádné osobní údaje nevypisuje.

set time zone 'UTC';

select
  t.id::text            as id,
  t.received_at         as prijato,
  t.status              as stav_objednavky,
  t.service_key         as produkt,
  t.external_product_id as produkt_simpleshop,
  t.mutation_phase      as faze_stitku,
  t.tag_was_present     as stitek_uz_byl,
  t.attempt_count       as pokusu,
  t.next_retry_at       as dalsi_pokus,
  t.last_error_code     as posledni_chyba,
  t.processed_at        as dokonceno,
  case
    when t.status = 'completed' and t.tag_was_present is true then 'not_triggered'
    when t.status in ('completed', 'ignored')                 then 'legacy'
    else 'pending'
  end                   as dostane_stav
from public.integration_webhook_events t
where t.status <> 'completed'
   or t.tag_was_present is true
order by t.received_at;
