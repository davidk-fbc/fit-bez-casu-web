-- Kontrola po testovací objednávce. Jen čte, nic nemění.
--
-- Pozor na dvě různá čísla: ve SimpleShopu uvidíš číslo objednávky
-- (`TEST000xx`), v databázi je klíčem číselné ID dokladu. Proto se tu
-- nehledá podle `TEST…`, ale bere se poslední událost.

-- 1. Jak dopadla poslední událost
--    čekej: status 'completed', attempt_count 1,
--           mutation_phase 'added', welcome_email_status 'triggered'
select external_document_id, external_order_number, external_product_id,
       service_key, status, attempt_count, mutation_phase, tag_was_present,
       welcome_email_status, welcome_email_decided_at,
       measurement_status, measurement_last_error_code,
       received_at, processed_at, last_error_code
from public.integration_webhook_events
order by received_at desc
limit 3;

-- POZOR: measurement_status 'sent' znamená jen to, že web nákup převzal.
-- Testovací doklad zahazuje až web (skipped_test), takže v GA4 ani v Metě
-- se neobjeví nic.

-- 2. Je nákup zapsaný jako testovací?
--    čekej: u nového řádku is_test = true
select external_document_id, external_product_id, service_type,
       amount, currency, paid_on, is_test, created_at
from public.service_purchases
order by created_at desc
limit 5;

-- 3. Nezůstalo něco rozpracovaného
--    čekej: prázdné
select external_document_id, status, attempt_count, next_retry_at,
       welcome_email_status
from public.integration_webhook_events
where status in ('received', 'processing', 'retryable_error', 'permanent_error')
   or welcome_email_status in ('pending', 'not_triggered', 'unverified')
order by received_at desc;

-- 4. Tep plánovače pořád tluče
--    čekej: jak_davno pod 5 minut
select last_success_at, now() - last_success_at as jak_davno
from public.integration_sweep_heartbeat;
