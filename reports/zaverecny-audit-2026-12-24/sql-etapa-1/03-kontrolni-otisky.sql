-- Etapa 1, krok 3 — kontrolní otisky řádků integration_webhook_events. Jen čte.
-- UTC je nutné: otisk se počítá z textové podoby řádku a časy se v ní
-- vykreslují podle časové zóny spojení. Stejnou zónu nastavím i na obnovené kopii.

set time zone 'UTC';

select
  t.id::text                as id,
  md5(to_jsonb(t)::text)    as otisk_celeho_radku,
  length(to_jsonb(t)::text) as delka_radku
from public.integration_webhook_events t
order by t.received_at, t.id;
