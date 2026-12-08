-- Diagnostika doručování kuchařek zdarma.
--
-- PROČ TOHLE EXISTUJE
-- -------------------
-- Do 8. 12. 2026 se o neúspěšném doručení nikde nic nezapsalo: skončilo
-- jako `console.error` ve Vercelu a Hobby plán drží běhové logy krátce.
-- Když pak Brevo kvůli kontrole IP adres požadavky odmítalo, nešlo
-- zpětně zjistit, kolika ženám kuchařka nedošla. Tahle tabulka odpovídá
-- právě na tu jednu otázku: kolik požadavků prošlo a kolik ne.
--
-- CO SE SEM NESMÍ DOSTAT
-- ----------------------
-- Žádná adresa, jméno, IP ani marketingový identifikátor. Hlídají to dvě
-- nezávislé zámky: v kódu seznam povolených kódů chyb
-- (`lib/lead-magnets/diagnostics.ts`), tady omezení sloupců. Ani jeden
-- sloupec nemá tvar, do kterého by se osobní údaj vešel.
--
-- PŘIJETÍ NENÍ DORUČENÍ
-- ---------------------
-- `accepted_by_brevo` znamená, že zprávu převzalo Brevo - ne že dorazila
-- k příjemci. Skutečné doručení je asynchronní událost a čte se ve
-- statistikách Brevo. Proto se ten stav jmenuje takhle dlouze: aby ho
-- nešlo přečíst jako "doručeno".

create table if not exists lead_magnet_deliveries (
  id bigint generated always as identity primary key,
  received_at timestamptz not null default now(),
  magnet_id text not null
    check (magnet_id in ('quick-meals', 'evening-cravings', 'shopping-guide', 'diet-mistakes')),
  outcome text not null
    check (outcome in ('accepted_by_brevo', 'failed')),
  -- Fáze případného selhání. U `accepted_by_brevo` smí být vyplněná jen
  -- 'systeme': kuchařka odešla, selhalo až označení pro marketing.
  phase text
    check (phase is null or phase in ('brevo_contact', 'brevo_email', 'systeme')),
  code text
    check (code is null or code ~ '^[a-z][a-z0-9_]{0,63}$'),
  constraint lead_magnet_deliveries_phase_matches_outcome
    check (outcome = 'failed' or phase is null or phase = 'systeme')
);

create index if not exists lead_magnet_deliveries_received_at_idx
  on lead_magnet_deliveries (received_at desc);

-- Stejně jako tabulky měření: RLS zapnuté a nula politik, takže se k ní
-- dostane jen service-role klíč. Úklid starších než 90 dní dělá zápis
-- sám, aby nevznikal další cron.
alter table lead_magnet_deliveries enable row level security;
