-- Etapa 1, krok 2 — záloha tabulky integration_webhook_events. Jen čte.
-- UTC je nutné: to_jsonb vykresluje timestamptz podle časové zóny sezení,
-- bez něj by otisky z kroku 3 nesouhlasily.

set time zone 'UTC';

select
  t.id::text        as id,
  t.received_at     as prijato,
  to_jsonb(t)::text as radek_json
from public.integration_webhook_events t
order by t.received_at, t.id;
