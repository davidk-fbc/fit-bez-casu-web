-- =====================================================================
--  ETAPA 1, KROK 1 — Ověření, že jsme ve správné databázi
-- =====================================================================
--
--  Kam:  Supabase → projekt "Admin Fit bez času" → SQL Editor
--  Mění něco?  NE. Jen čte.
--
--  NEŽ TOHLE SPUSTÍŠ, zkontroluj adresní řádek prohlížeče. Musí v něm být:
--
--      usuhuricohbyqpnwtmkq     ← Admin Fit bez času (sem patříme)
--
--  Když tam uvidíš tohle, jsi ve ŠPATNÉM projektu a hned ho zavři:
--
--      qaghqbcdnjnegsflzbhl     ← Fit Talíř (do toho nesaháme)
--
--  Dotaz níž je druhá, nezávislá kontrola: pozná projekt podle toho,
--  jaké tabulky v něm jsou. Kdyby se adresní řádek a výsledek dotazu
--  neshodly, nikam dál nepokračuj.
-- =====================================================================

select
  current_database()                                          as databaze,
  current_user                                                as prihlasen_jako,
  substring(version() from 'PostgreSQL [0-9.]+')              as verze,
  current_setting('TimeZone')                                 as casova_zona,

  -- Tyhle tři musí být TRUE: to je administrace Fit bez času.
  to_regclass('public.integration_webhook_events') is not null as ma_integracni_udalosti,
  to_regclass('public.admin_users')                is not null as ma_spravce,
  to_regclass('public.service_purchases')          is not null as ma_zakazky,

  -- Tyhle dvě musí být FALSE. Kdyby byla kterákoli TRUE, jsme
  -- omylem v databázi Fit Talíře a NESMÍ SE POKRAČOVAT.
  to_regclass('public.qa_test_accounts')           is not null as pozor_tabulka_fit_talire,
  to_regclass('public.user_entitlements')          is not null as pozor_opravneni_fit_talire,

  -- Tohle už existovat NESMÍ: migrace z etapy 2 ještě neproběhla.
  to_regclass('public.integration_sweep_heartbeat') is not null as migrace_uz_probehla,

  -- Výchozí počty. Podle nich poznáme, jak velká bude záloha.
  (select count(*) from public.integration_webhook_events)     as udalosti_celkem,
  (select count(*) from public.service_purchases)              as zakazky_celkem,
  (select min(received_at) from public.integration_webhook_events) as nejstarsi_udalost,
  (select max(received_at) from public.integration_webhook_events) as nejnovejsi_udalost;
