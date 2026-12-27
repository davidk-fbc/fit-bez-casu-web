-- Bezpečné označení neúspěšné testovací události jako `ignored`.
--
-- Schváleno majitelem 27. 12. 2026. Spouští se v SQL editoru Supabase.
-- Úklid testovacích zakázek se téhle události nijak nedotkl: nevznikla
-- z ní žádná služba ani nákup, takže ji mazání testovacích dat minulo.
--
-- CO TO ŘEŠÍ
-- Testovací objednávka obnovy (27. 12. 2026, doklad 13676624, ve SimpleShopu
-- TEST00009) skončila správně jako trvalá chyba
-- `renewal_without_previous_consultation`. Administrace ale počítá do karty
-- „Rozpracované objednávky" každý řádek ve stavu `permanent_error`, takže by
-- tahle událost držela upozornění otevřené napořád a otupila signál, podle
-- kterého se pozná skutečná chyba. V rozhraní pro ni žádná akce není:
-- formulář „dořešit ručně" se u stavu `pending` nezobrazuje
-- (`integration-event-detail.tsx`, funkce `WelcomeEmailSection`).
--
-- CO SE ZACHOVÁ
-- Všechno kromě stavu. `last_error_code` zůstává
-- `renewal_without_previous_consultation`, zůstávají časy přijetí
-- i zpracování, počet pokusů, produkt, služba i číslo dokladu. Událost tedy
-- dál dokládá, že pojistka zafungovala — jen přestane volat o pozornost.
--
-- CO SE ZMĚNÍ
--   * `status`: `permanent_error` → `ignored` (hodnota je povolená stejnou
--     kontrolou jako dosud, používá ji webhook u nezaplacených dokladů),
--   * `welcome_email_status`: `pending` → `resolved_manually` spolu s časem,
--     autorem a poznámkou. Díky tomu se důvod ukáže i v administraci
--     v detailu události, ne jen v databázi.
--
-- PROČ JEDINÝ PŘÍKAZ
-- Jeden `update ... returning` je sám o sobě atomický a vrátí přesně ten
-- řádek, který změnil. Vrátí-li nula řádků, nesouhlasila některá z podmínek
-- v `where` a v databázi se nezměnilo nic. Opakované spuštění taky nic
-- neudělá — podruhé už stav `permanent_error` nenajde.
--
-- POJISTKA NA AUTORA
-- `welcome_email_resolved_by` se bere jako jediný aktivní správce. Kdyby
-- aktivních správců bylo víc, poddotaz skončí chybou „more than one row"
-- a nezapíše se nic; kdyby nebyl žádný, vyjde NULL a zápis odmítne
-- databázová kontrola `..._welcome_email_resolution_check`. Obojí je
-- bezpečné selhání, ne polovičatý zápis.

update public.integration_webhook_events
set
  status = 'ignored',
  welcome_email_status = 'resolved_manually',
  welcome_email_resolved_at = now(),
  welcome_email_resolved_by = (
    select id from public.admin_users where status = 'active'
  ),
  welcome_email_resolution_note =
    'Testovaci objednavka 27. 12. 2026 (doklad 13676624, TEST00009). '
    || 'Pojistka renewal_without_previous_consultation zafungovala spravne: '
    || 'obnova bez predchozi konzultace. Stitek ani e-mail se neodesilal. '
    || 'Ponechano jako doklad, stav zmenen na ignored kvuli karte upozorneni.'
where id = '96a0d4c0-ca64-4409-803b-26ff77319c73'
  and external_document_id = '13676624'
  and status = 'permanent_error'
  and last_error_code = 'renewal_without_previous_consultation'
returning
  id,
  status                        as novy_stav,
  last_error_code               as puvodni_chyba,
  attempt_count                 as pokusu,
  welcome_email_status          as uvitaci_email,
  welcome_email_resolved_at     as vyreseno,
  welcome_email_resolution_note as duvod,
  received_at                   as prijato,
  processed_at                  as zpracovano;
