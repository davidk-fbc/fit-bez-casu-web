-- Všechny objednávky Fit bez času od 7. 12. 2026 v jedné tabulce.
--
-- K ČEMU TO JE
-- Srovnávací podklad proti seznamu objednávek ve SimpleShopu. Spojuje obě
-- nezávislé evidence, které o nákupu vznikají:
--   * `conversion_events` — měření konverzí (web, všechny čtyři produkty),
--   * `integration_webhook_events` — doručení služby (administrace, jen
--     tři produkty služeb; kuchařka sem z principu nepatří).
-- Obě tabulky leží v tomtéž projektu Supabase, takže stačí jeden dotaz.
--
-- JAK ČÍST VERDIKT
--   OK                     — nákup je tam, kde být má.
--   OK (mimo administraci) — kuchařka nebo jiný produkt, který se do
--                            administrace vědomě neposílá; měření stačí.
--   POZOR: chybí v evidenci webhooků — služba, která se změřila, ale
--                            nedorazila do administrace. Zákaznice by
--                            neměla zakázku ani uvítací e-mail.
--   POZOR: chybí v měření  — služba doručená zákaznici, o které neví
--                            měření. Konverze chybí v GA4 i Metě.
--
-- Objednávky Hravária se v žádné z tabulek neobjeví — jsou to jiné
-- produkty a webhooky Fit bez času se jich netýkají. Jejich nepřítomnost
-- tady tedy není nález.
--
-- Pouze čtení. Nic nemění.

with mereni as (
  select
    document_id::text              as doklad,
    paid_at                        as kdy,
    external_product_id            as produkt,
    product_key                    as nazev,
    value, currency, is_test,
    ga4_status, meta_status,
    order_number
  from public.conversion_events
  where paid_at >= timestamptz '2026-12-07 00:00:00+01'
),
doruceni as (
  select
    external_document_id           as doklad,
    received_at                    as kdy,
    external_product_id            as produkt,
    service_key                    as sluzba,
    status, attempt_count, welcome_email_status
  from public.integration_webhook_events
  where received_at >= timestamptz '2026-12-07 00:00:00+01'
)
select
  coalesce(m.doklad, d.doklad)                                as doklad,
  to_char(coalesce(m.kdy, d.kdy) at time zone 'Europe/Prague',
          'DD.MM.YYYY HH24:MI')                               as kdy,
  coalesce(m.produkt, d.produkt)                              as produkt,
  coalesce(m.nazev, d.sluzba)                                 as co_to_je,
  case when m.doklad is null then 'není v měření'
       else m.value || ' ' || m.currency end                  as castka,
  case when m.doklad is null then '—'
       when m.is_test then 'TESTOVACÍ'
       else 'ostrá' end                                       as rezim,
  case when m.doklad is null then '—'
       else 'GA4: ' || m.ga4_status || ' / Meta: ' || m.meta_status end
                                                              as mereni,
  case when d.doklad is null then 'není v evidenci'
       else d.status || ', pokusů ' || d.attempt_count
            || ', e-mail ' || d.welcome_email_status end      as administrace,
  coalesce(m.order_number, '—')                               as cislo_objednavky,
  case
    when m.doklad is not null and d.doklad is not null then 'OK'
    when d.doklad is null
         and coalesce(m.produkt, '') not in ('153110', '153111', '153112')
      then 'OK (mimo administraci)'
    when d.doklad is null then 'POZOR: chybí v evidenci webhooků'
    else 'POZOR: chybí v měření'
  end                                                         as verdikt
from mereni m
full outer join doruceni d on d.doklad = m.doklad
order by coalesce(m.kdy, d.kdy);
