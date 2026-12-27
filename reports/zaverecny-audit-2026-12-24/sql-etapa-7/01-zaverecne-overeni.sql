-- Závěrečné ověření po nasazení. Jen čte, nic nemění.
-- Spustit najednou; výsledky vrací postupně.

-- 1. Stavy uvítacích e-mailů u událostí
--    čekej: 'legacy' u historických, 'triggered' u objednávek po nasazení
select welcome_email_status, count(*)
from public.integration_webhook_events
group by 1 order by 1;

-- 2. Tep plánovače
--    čekej: jeden řádek, jak_davno pod 5 minut
select
  last_success_at                                   as posledni_uspesny_beh,
  now() - last_success_at                           as jak_davno,
  (now() - last_success_at) < interval '20 minutes' as pod_prahem_hlidky
from public.integration_sweep_heartbeat;

-- 3. Žádný zámek nepřežívá déle než pár minut
--    čekej: prázdné
select systeme_contact_id, systeme_tag_id, locked_until,
       now() - locked_until as po_splatnosti
from public.integration_tag_mutation_locks
where locked_until < now() - interval '10 minutes';

-- 4. Nic nečeká na opakování po splatnosti
--    čekej: prázdné
select id, status, attempt_count, next_retry_at, now() - next_retry_at as po_splatnosti
from public.integration_webhook_events
where next_retry_at is not null
  and next_retry_at < now() - interval '15 minutes'
order by next_retry_at;
