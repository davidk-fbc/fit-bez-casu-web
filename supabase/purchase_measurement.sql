-- Měření skutečně zaplacených objednávek digitálních produktů Fit bez času.
-- Standalone migrace, spustitelná samostatně v Supabase SQL Editoru
-- (projekt usuhuricohbyqpnwtmkq, tedy projekt tohoto webu - NIKOLIV projekt
-- aplikace Fit talíř).
--
-- WHAT THIS IS FOR
-- ----------------
-- Dvě věci, které musí přežít restart serveru, deploy i opakované doručení
-- webhooku, a které proto nemohou žít v paměti procesu:
--
-- 1. `checkout_attribution` - co o návštěvě víme v okamžiku, kdy před ní
--    stojí objednávkový formulář: GA4 client_id/session_id, Meta _fbp/_fbc,
--    UTM parametry a - zásadní - stav souhlasu z doby nákupního procesu.
--    Nic z toho se nedá zjistit později ze serveru: SimpleShop nám o
--    prohlížeči kupující neřekne nic a vymýšlet si identifikátory je
--    zakázané.
-- 2. `conversion_events` - jedna řádka na jednu ověřeně zaplacenou
--    objednávku, se samostatným stavem doručení pro každý kanál (GA4, Meta).
--    Primární klíč je ID dokladu v SimpleShopu, takže opakované ani
--    paralelní doručení téhož webhooku nemůže vytvořit druhou konverzi, a
--    kanál, který už uspěl, se při retry znovu neodesílá.
--
-- Vědomě to NENÍ rozšíření tabulek Fit talíře: ten má vlastní Supabase
-- projekt, vlastní platební transakci a vlastní RPC, a jeho měření purchase
-- jde přes prohlížeč přihlášené zákaznice (viz supabase/
-- conversion_events_ga4_delivery.sql v aplikace-fit-talir). Kuchařku kupuje
-- člověk, který žádný účet nemá a nikam se nepřihlašuje, takže ta cesta tu
-- nepůjde použít a odeslání musí udělat server. Žádná tabulka, funkce ani
-- politika Fit talíře se tímto souborem nedotýká.
--
-- PŘÍSTUP
-- -------
-- Obě tabulky mají RLS zapnuté a NULOVÝ počet politik, takže se k nim
-- dostane jen service-role klíč (ten RLS obchází). Z prohlížeče do nich
-- nevede žádná cesta - ani čtení. Stejný vzorec jako purchase_access_grants
-- u Fit talíře.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1. Atribuce nákupního procesu
--
-- Řádka vzniká ve chvíli, kdy se na našem webu skutečně vykreslí
-- objednávkový formulář (stejný okamžik jako begin_checkout), a doplní se,
-- když se kupující po objednání/zaplacení vrátí na naši stránku a my se
-- dozvíme ID dokladu v SimpleShopu.
--
-- `checkout_id` je neprůstřelně náhodný, server ho generuje a posílá
-- prohlížeči jen jako HttpOnly cookie. Není to identifikátor návštěvníka:
-- váže se k jednomu otevření objednávkového formuláře, nic se z něj nedá
-- odvodit a nikam jinam než do této tabulky se neposílá.
--
-- OSOBNÍ ÚDAJE: `client_ip` a `client_user_agent` tu jsou výhradně jako
-- párovací parametry Meta Conversions API a ukládají se POUZE když je dán
-- marketingový souhlas (viz app/api/checkout-attribution/route.ts). E-mail,
-- jméno ani telefon kupující se do této tabulky nikdy nedostanou - ty zná
-- jen SimpleShop a server si je z API bere až v okamžiku odesílání
-- konverze, kde je hashuje a neukládá.
create table if not exists checkout_attribution (
  checkout_id text primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- Který produkt se objednával. Klíč z lib/payments/simpleshop/products.ts,
  -- ne ID ze SimpleShopu: tahle tabulka vzniká dřív, než jakýkoli doklad
  -- existuje.
  product_key text not null,

  -- GA4. client_id je povinný parametr Measurement Protocolu; bez něj
  -- nelze purchase odeslat a my si ho nevyrobíme.
  ga_client_id text null,
  ga_session_id text null,

  -- Meta. _fbp je first-party cookie pixelu, _fbc se skládá z fbclid v URL.
  -- Obojí smí vzniknout jen s marketingovým souhlasem, takže když souhlas
  -- není, zůstávají prázdné - a to je správně, nikoliv chyba.
  fbp text null,
  fbc text null,

  utm_source text null,
  utm_medium text null,
  utm_campaign text null,
  utm_content text null,
  utm_term text null,
  referrer text null,
  landing_path text null,

  -- Souhlas z DOBY nákupního procesu. To je ta hodnota, podle které se
  -- později rozhoduje, co se smí odeslat - nikdy ne stav souhlasu "teď".
  consent_analytics boolean not null default false,
  consent_marketing boolean not null default false,
  consent_recorded_at timestamptz null,

  client_user_agent text null,
  client_ip text null,

  -- Co o objednávce řekl prohlížeči samotný SimpleShop (zpráva
  -- SimpleShop-purchase v okamžiku VYTVOŘENÍ objednávky - tedy ještě ne
  -- platba). Ukládá se jako kontrolní údaj a kvůli dohledávání, nikoliv
  -- jako důkaz o platbě.
  simpleshop_order_uuid text null,
  reported_value numeric null,
  reported_currency text null,

  -- ID dokladu v SimpleShopu, jakmile se ho dozvíme z návratové stránky.
  -- Tohle je jediný spoj mezi prohlížečem a webhookem.
  document_id bigint null,
  document_linked_at timestamptz null,

  constraint checkout_attribution_checkout_id_shape check (checkout_id ~ '^[0-9a-f]{32}$'),
  constraint checkout_attribution_document_id_positive check (document_id is null or document_id > 0),
  constraint checkout_attribution_reported_currency_shape check (reported_currency is null or reported_currency ~ '^[A-Z]{3}$')
);

-- Jeden doklad může patřit nejvýš jednomu nákupnímu procesu. Kdyby se dvě
-- cookies pokusily přihlásit ke stejnému dokladu, druhá dostane konflikt a
-- atribuce zůstane u té první - nikdy se nepřepíše.
create unique index if not exists checkout_attribution_document_id_key
  on checkout_attribution(document_id)
  where document_id is not null;

-- Jedna objednávka SimpleShopu může patřit nejvýš jednomu nákupnímu
-- procesu. UUID objednávky si proces nárokuje už při objednání a právě
-- podle něj se pak doklad z webhooku spojí s atribucí - bez návratu
-- kupující na děkovací stránku. Kdyby totéž UUID poslaly dvě cookies,
-- druhá dostane konflikt a platí ta první.
create unique index if not exists checkout_attribution_order_uuid_key
  on checkout_attribution(simpleshop_order_uuid)
  where simpleshop_order_uuid is not null;

create index if not exists checkout_attribution_created_at_idx
  on checkout_attribution(created_at);

-- ---------------------------------------------------------------------
-- 2. Konverzní outbox
--
-- Vzniká výhradně z webhooku "po uhrazení", a to až po úspěšném ověření
-- platby proti API SimpleShopu. Primární klíč je ID dokladu, takže:
--   * opakované doručení téhož webhooku skončí konfliktem a nic neodešle,
--   * dvě paralelní doručení si nemohou vytvořit dvě konverze,
--   * a přežije to restart i deploy, protože je to řádka v Postgresu.
--
-- `is_test` se bere z pole `test_mode` dokladu v API SimpleShopu. Testovací
-- doklady se ukládají (kvůli důkazu, že test proběhl), ale do ostrých
-- statistik se nikdy neodesílají: stav kanálu dostanou 'skipped_test', a
-- pokud je zapnuté testovací odesílání, 'test_validated' (GA4 jen validace
-- payloadu na /debug/mp/collect, Meta jen s test_event_code, tedy do záložky
-- Testovací události, nikoliv do reportů).
-- STAV 'deferred' - ZAPLACENO, ALE JEŠTĚ NEVÍME ODKUD
-- ----------------------------------------------------
-- Webhook o úhradě dorazí ze serveru SimpleShopu a návratová stránka z
-- prohlížeče kupující. Při platbě kartou jdou obě zprávy na cestu v tutéž
-- sekundu a jejich pořadí nikdo neřídí - webhook tedy běžně přijde PRVNÍ,
-- kdy ještě žádná atribuce k dokladu neexistuje. Kdyby se v tu chvíli
-- zapsalo 'skipped_no_attribution', byla by to lež: atribuce nechybí, jen
-- ještě nedorazila. Proto 'deferred' - čeká se na ni, a jakmile návratová
-- stránka doklad přihlásí, kanál se znovu zabere a odešle se právě jednou
-- (viz lib/purchases/dispatch.ts). Teprve po uplynutí lhůty se z
-- 'deferred' stane 'skipped_no_attribution', a to už je pravda: kupující
-- se nevrátila a identifikátory měření se vymýšlet nebudou.

create table if not exists conversion_events (
  document_id bigint primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  provider text not null default 'simpleshop',
  event_name text not null default 'purchase',

  -- Co uvidí GA4 jako transaction_id a Meta jako součást event_id: číslo
  -- dokladu, jak ho vidí i kupující na faktuře. Ne UUID, které si do své
  -- vlastní konverze dává SimpleShop (to vzniká už při objednání, ne při
  -- platbě, a my ho vědomě nepoužíváme).
  transaction_id text not null,

  product_key text not null,
  external_product_id text not null,
  order_number text null,

  value numeric not null,
  currency text not null,
  paid_at timestamptz not null,
  is_test boolean not null default false,

  attribution_checkout_id text null references checkout_attribution(checkout_id) on delete set null,

  ga4_status text not null default 'pending',
  ga4_attempts integer not null default 0,
  ga4_claimed_at timestamptz null,
  ga4_sent_at timestamptz null,
  ga4_error text null,

  meta_status text not null default 'pending',
  meta_attempts integer not null default 0,
  meta_claimed_at timestamptz null,
  meta_sent_at timestamptz null,
  meta_error text null,

  constraint conversion_events_transaction_id_key unique (transaction_id),
  constraint conversion_events_provider_check check (provider = 'simpleshop'),
  constraint conversion_events_event_name_check check (event_name = 'purchase'),
  constraint conversion_events_value_check check (value >= 0),
  constraint conversion_events_currency_shape check (currency ~ '^[A-Z]{3}$'),
  constraint conversion_events_ga4_status_check check (ga4_status in ('pending', 'sending', 'deferred', 'sent', 'skipped_no_consent', 'skipped_no_attribution', 'skipped_test', 'test_validated', 'failed')),
  constraint conversion_events_meta_status_check check (meta_status in ('pending', 'sending', 'deferred', 'sent', 'skipped_no_consent', 'skipped_no_attribution', 'skipped_test', 'test_validated', 'failed')),
  constraint conversion_events_ga4_attempts_check check (ga4_attempts >= 0),
  constraint conversion_events_meta_attempts_check check (meta_attempts >= 0)
);

create index if not exists conversion_events_ga4_pending_idx
  on conversion_events(created_at)
  where ga4_status in ('pending', 'sending', 'deferred', 'failed');

create index if not exists conversion_events_meta_pending_idx
  on conversion_events(created_at)
  where meta_status in ('pending', 'sending', 'deferred', 'failed');

-- ---------------------------------------------------------------------
-- 3. Log doručení webhooku
--
-- Jen pro dohledávání a pro důkaz v testech (opakované a paralelní
-- doručení). Idempotenci nedělá tahle tabulka, tu dělá primární klíč
-- conversion_events - tohle je záznam, ne zámek.
--
-- Vědomě tu není ani e-mail, ani token, ani celé query stringy: jen ID
-- dokladu, výsledek a hash celého dotazu, aby se dvě doručení dala
-- porovnat, aniž by se cokoli citlivého ukládalo.
create table if not exists webhook_deliveries (
  id uuid primary key default gen_random_uuid(),
  received_at timestamptz not null default now(),
  provider text not null default 'simpleshop',
  event text not null,
  document_id bigint null,
  outcome text not null,
  detail text null,
  correlation_id text not null,
  query_digest text null,

  constraint webhook_deliveries_provider_check check (provider = 'simpleshop')
);

create index if not exists webhook_deliveries_document_id_idx on webhook_deliveries(document_id);
create index if not exists webhook_deliveries_received_at_idx on webhook_deliveries(received_at);

-- ---------------------------------------------------------------------
-- updated_at
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
-- Prázdný search_path: funkce běží u každého UPDATE, takže nesmí záležet
-- na tom, co má v cestě ten, kdo UPDATE poslal. `now()` se najde i tak,
-- pg_catalog Postgres prohledává vždycky.
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists checkout_attribution_touch_updated_at on checkout_attribution;
create trigger checkout_attribution_touch_updated_at
before update on checkout_attribution
for each row execute function public.touch_updated_at();

drop trigger if exists conversion_events_touch_updated_at on conversion_events;
create trigger conversion_events_touch_updated_at
before update on conversion_events
for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- RLS: zapnuto, bez jediné politiky. Dostane se tam jen service-role klíč.
alter table checkout_attribution enable row level security;
alter table conversion_events enable row level security;
alter table webhook_deliveries enable row level security;

revoke all on checkout_attribution from anon, authenticated;
revoke all on conversion_events from anon, authenticated;
revoke all on webhook_deliveries from anon, authenticated;

-- Pomocná funkce triggeru: volat ji zvenčí nemá smysl, ať to tedy nejde.
revoke all on function public.touch_updated_at() from anon, authenticated;

-- A naopak explicitně to, co server potřebovat BUDE. Supabase to novým
-- tabulkám ve schématu public dává i přes "default privileges", ale
-- spoléhat u tabulky, na které stojí měření tržeb, na nastavení projektu
-- je zbytečné riziko.
grant all on checkout_attribution to service_role;
grant all on conversion_events to service_role;
grant all on webhook_deliveries to service_role;

-- ---------------------------------------------------------------------
-- Úklid
--
-- `checkout_attribution` drží IP adresu a user agent kupující (jen se
-- marketingovým souhlasem, a jen kvůli párování v Meta CAPI). Po odeslání
-- konverze už k ničemu nejsou. Tohle spouštějte ručně nebo přes pg_cron;
-- schválně to tu není jako automatický job, aby se nic nemazalo bez vědomí
-- vlastníka účtu:
--
--   update checkout_attribution
--      set client_ip = null, client_user_agent = null
--    where created_at < now() - interval '30 days'
--      and (client_ip is not null or client_user_agent is not null);
--
--   delete from checkout_attribution where created_at < now() - interval '180 days';
--   delete from webhook_deliveries where received_at < now() - interval '180 days';
