-- Ukončení propagace placené komunity Fit bez času — obsah blogu v Supabase
--
-- POŘADÍ: nejdřív záloha (už je pořízená: zaloha-bloku-komunita.json
-- a zaloha-clanek-komunita-jak-funguje.json v téhle složce), teprve potom
-- tenhle skript. Po něm volitelně 03-clanek-podpora.sql.
--
-- Každý UPDATE je podmíněný tím, že blok pořád nese starý obsah. Skript je
-- proto idempotentní (druhé spuštění neudělá nic) a nepřepíše blok, který
-- už někdo upravil ručně.
--
-- Spouštět v Supabase SQL Editoru projektu blogu. Z nasazovacího prostředí
-- to nejde: `BLOG_SUPABASE_PUBLISHABLE_KEY` nemá UPDATE (42501).

begin;

-- ČÁST 1 — 12 CTA bloků: cíl podle tématu článku, ne jeden produkt pro všechny.

-- jak-prestat-odkladat-sebe  ->  Osobní program
update public.blog_article_blocks set content = '{"eyebrow": "Osobní program", "title": "Nemusíš na to být sama", "text": "Chystáme tříměsíční program v malé skupině žen, kde budeme tvoje jídlo a pohyb pravidelně probírat a upravovat podle toho, co zrovna řešíš. Zatím ho připravujeme – na stránce najdeš, co bude obsahovat a kdy začíná.", "button_label": "Zjistit, jak program probíhá", "url": "/nabidka-podpory", "new_window": false}'::jsonb
 where id = '3677ea2c-9394-4ee2-a9b7-d846a3e4427e' and content->>'url' in ('https://www.fitbezcasu.cz/p/komunita-fit-bez-casu', 'https://www.fitbezcasu.cz/komunita-fit-bez-casu');

-- jak-se-motivovat-k-hubnuti  ->  Fit Talíř
update public.blog_article_blocks set content = '{"eyebrow": "Fit Talíř", "title": "Zjednoduš si každodenní stravování", "text": "Získávej inspiraci na jídlo, objevuj nové recepty a měj přehled o svém stravování. Jednoduše, i když máš nabitý den.", "button_label": "Vyzkoušet Fit Talíř na 5 dní zdarma", "url": "https://fittalir.fitbezcasu.cz/", "new_window": false}'::jsonb
 where id = '42f91558-b5e6-418b-ad8f-2decf01decd5' and content->>'url' in ('https://www.fitbezcasu.cz/p/komunita-fit-bez-casu', 'https://www.fitbezcasu.cz/komunita-fit-bez-casu');

-- jak-si-nastavit-hranice  ->  Osobní program
update public.blog_article_blocks set content = '{"eyebrow": "Osobní program", "title": "Nemusíš na to být sama", "text": "Chystáme tříměsíční program v malé skupině žen, kde budeme tvoje jídlo a pohyb pravidelně probírat a upravovat podle toho, co zrovna řešíš. Zatím ho připravujeme – na stránce najdeš, co bude obsahovat a kdy začíná.", "button_label": "Zjistit, jak program probíhá", "url": "/nabidka-podpory", "new_window": false}'::jsonb
 where id = 'd8644665-3eff-4887-8680-1ab8828167f7' and content->>'url' in ('https://www.fitbezcasu.cz/p/komunita-fit-bez-casu', 'https://www.fitbezcasu.cz/komunita-fit-bez-casu');

-- jak-ziskat-podporu-doma  ->  Osobní program
update public.blog_article_blocks set content = '{"eyebrow": "Osobní program", "title": "Nemusíš na to být sama", "text": "Chystáme tříměsíční program v malé skupině žen, kde budeme tvoje jídlo a pohyb pravidelně probírat a upravovat podle toho, co zrovna řešíš. Zatím ho připravujeme – na stránce najdeš, co bude obsahovat a kdy začíná.", "button_label": "Zjistit, jak program probíhá", "url": "/nabidka-podpory", "new_window": false}'::jsonb
 where id = '49d04d87-7f58-48b8-b871-d342e049adce' and content->>'url' in ('https://www.fitbezcasu.cz/p/komunita-fit-bez-casu', 'https://www.fitbezcasu.cz/komunita-fit-bez-casu');

-- jak-zvladat-stres-a-byt-mene-unavena  ->  Osobní program
update public.blog_article_blocks set content = '{"eyebrow": "Osobní program", "title": "Nemusíš na to být sama", "text": "Chystáme tříměsíční program v malé skupině žen, kde budeme tvoje jídlo a pohyb pravidelně probírat a upravovat podle toho, co zrovna řešíš. Zatím ho připravujeme – na stránce najdeš, co bude obsahovat a kdy začíná.", "button_label": "Zjistit, jak program probíhá", "url": "/nabidka-podpory", "new_window": false}'::jsonb
 where id = '1f5e3dcd-ed23-4cb5-b6d1-934825078860' and content->>'url' in ('https://www.fitbezcasu.cz/p/komunita-fit-bez-casu', 'https://www.fitbezcasu.cz/komunita-fit-bez-casu');

-- jsem-porad-unavena  ->  Fit Talíř
update public.blog_article_blocks set content = '{"eyebrow": "Fit Talíř", "title": "Zjednoduš si každodenní stravování", "text": "Získávej inspiraci na jídlo, objevuj nové recepty a měj přehled o svém stravování. Jednoduše, i když máš nabitý den.", "button_label": "Vyzkoušet Fit Talíř na 5 dní zdarma", "url": "https://fittalir.fitbezcasu.cz/", "new_window": false}'::jsonb
 where id = '41eac3e4-6f08-40dd-885b-5aed7727f0ad' and content->>'url' in ('https://www.fitbezcasu.cz/p/komunita-fit-bez-casu', 'https://www.fitbezcasu.cz/komunita-fit-bez-casu');

-- komunita-fit-bez-casu-jak-funguje  ->  Osobní program
update public.blog_article_blocks set content = '{"eyebrow": "Osobní program", "title": "Nemusíš na to být sama", "text": "Chystáme tříměsíční program v malé skupině žen, kde budeme tvoje jídlo a pohyb pravidelně probírat a upravovat podle toho, co zrovna řešíš. Zatím ho připravujeme – na stránce najdeš, co bude obsahovat a kdy začíná.", "button_label": "Zjistit, jak program probíhá", "url": "/nabidka-podpory", "new_window": false}'::jsonb
 where id = '42d12ec7-a292-40d8-849e-fcdea301bffe' and content->>'url' in ('https://www.fitbezcasu.cz/p/komunita-fit-bez-casu', 'https://www.fitbezcasu.cz/komunita-fit-bez-casu');

-- perfekcionismus-jak-se-ho-zbavit  ->  Osobní program
update public.blog_article_blocks set content = '{"eyebrow": "Osobní program", "title": "Nemusíš na to být sama", "text": "Chystáme tříměsíční program v malé skupině žen, kde budeme tvoje jídlo a pohyb pravidelně probírat a upravovat podle toho, co zrovna řešíš. Zatím ho připravujeme – na stránce najdeš, co bude obsahovat a kdy začíná.", "button_label": "Zjistit, jak program probíhá", "url": "/nabidka-podpory", "new_window": false}'::jsonb
 where id = '5be9dbf8-2cda-4c19-9a11-8954d079e6a7' and content->>'url' in ('https://www.fitbezcasu.cz/p/komunita-fit-bez-casu', 'https://www.fitbezcasu.cz/komunita-fit-bez-casu');

-- proc-nevydrzis  ->  Osobní program
update public.blog_article_blocks set content = '{"eyebrow": "Osobní program", "title": "Nemusíš na to být sama", "text": "Chystáme tříměsíční program v malé skupině žen, kde budeme tvoje jídlo a pohyb pravidelně probírat a upravovat podle toho, co zrovna řešíš. Zatím ho připravujeme – na stránce najdeš, co bude obsahovat a kdy začíná.", "button_label": "Zjistit, jak program probíhá", "url": "/nabidka-podpory", "new_window": false}'::jsonb
 where id = '405e5510-2ff8-47c3-8e4d-063666a460fc' and content->>'url' in ('https://www.fitbezcasu.cz/p/komunita-fit-bez-casu', 'https://www.fitbezcasu.cz/komunita-fit-bez-casu');

-- proc-se-mi-nechce-cvicit  ->  21denní výzva
update public.blog_article_blocks set content = '{"eyebrow": "21denní výzva", "title": "Chceš se rozhýbat po svém?", "text": "Jednadvacet dní krátkých cvičení, která se vejdou i do nabitého dne. Žádná posilovna, žádné dohánění ztracených dní.", "button_label": "Prohlédnout 21denní výzvu", "url": "https://www.fitbezcasu.cz/21dennivyzva", "new_window": false}'::jsonb
 where id = '98217400-4445-447c-98ed-ad084f29a8d4' and content->>'url' in ('https://www.fitbezcasu.cz/p/komunita-fit-bez-casu', 'https://www.fitbezcasu.cz/komunita-fit-bez-casu');

-- stres-a-prejidani  ->  Fit Talíř
update public.blog_article_blocks set content = '{"eyebrow": "Fit Talíř", "title": "Zjednoduš si každodenní stravování", "text": "Získávej inspiraci na jídlo, objevuj nové recepty a měj přehled o svém stravování. Jednoduše, i když máš nabitý den.", "button_label": "Vyzkoušet Fit Talíř na 5 dní zdarma", "url": "https://fittalir.fitbezcasu.cz/", "new_window": false}'::jsonb
 where id = 'b52fb1b5-cc7d-4396-b30e-1fa581bac496' and content->>'url' in ('https://www.fitbezcasu.cz/p/komunita-fit-bez-casu', 'https://www.fitbezcasu.cz/komunita-fit-bez-casu');

-- vycitky-z-jidla  ->  Fit Talíř
update public.blog_article_blocks set content = '{"eyebrow": "Fit Talíř", "title": "Zjednoduš si každodenní stravování", "text": "Získávej inspiraci na jídlo, objevuj nové recepty a měj přehled o svém stravování. Jednoduše, i když máš nabitý den.", "button_label": "Vyzkoušet Fit Talíř na 5 dní zdarma", "url": "https://fittalir.fitbezcasu.cz/", "new_window": false}'::jsonb
 where id = '782186f1-2bcc-4fa5-9c7a-90df3e981622' and content->>'url' in ('https://www.fitbezcasu.cz/p/komunita-fit-bez-casu', 'https://www.fitbezcasu.cz/komunita-fit-bez-casu');

-- celkem CTA bloků: 12


-- ČÁST 2 — textové bloky (nadpisy a odstavce), které komunitu zmiňují ve
-- vlastním textu článku. Nadpis i odstavec nesou text v klíči `text`.

-- jak-se-motivovat-k-hubnuti [heading@23]  (klíč `text`)
-- původně: Co ti komunita může dát navíc oproti sociálním sítím
update public.blog_article_blocks
   set content = jsonb_set(content, '{text}', '"Co ti dá pravidelné místo navíc oproti sociálním sítím"'::jsonb)
 where id = '70a0be6a-8471-4b35-9e30-90a011115efe' and content->>'text' = 'Co ti komunita může dát navíc oproti sociálním sítím';

-- jak-se-motivovat-k-hubnuti [paragraph@25]  (klíč `text`)
-- původně: Komunita má výhodu v kontinuitě. Vracíš se na jedno místo, kde obsah dává dohromady pohyb, jídl
update public.blog_article_blocks
   set content = jsonb_set(content, '{text}', '"Výhodou je kontinuita. Vracíš se na jedno místo, kde obsah dává dohromady pohyb, jídlo a praktické návyky. Nemusíš z každého příspěvku vytvářet nový plán."'::jsonb)
 where id = 'fd9224d0-ed00-4566-a630-9a12814110a9' and content->>'text' = 'Komunita má výhodu v kontinuitě. Vracíš se na jedno místo, kde obsah dává dohromady pohyb, jídlo a praktické návyky. Nemusíš z každého příspěvku vytvářet nový plán.';

-- jak-se-motivovat-k-hubnuti [heading@26]  (klíč `text`)
-- původně: Komunita Fit bez času není další úkol navíc
update public.blog_article_blocks
   set content = jsonb_set(content, '{text}', '"Podpora nemá být další úkol navíc"'::jsonb)
 where id = 'e60205cc-94cd-471d-a900-0d9a865a4935' and content->>'text' = 'Komunita Fit bez času není další úkol navíc';

-- jak-se-motivovat-k-hubnuti [paragraph@28]  (klíč `text`)
-- původně: Pravidelně doplňovaný obsah ti pomůže neztratit zdravý životní styl z očí. Komunita zároveň vyt
update public.blog_article_blocks
   set content = jsonb_set(content, '{text}', '"Pravidelně doplňovaný obsah ti pomůže neztratit zdravý životní styl z očí. Zároveň pomáhá vidět, že i ostatní ženy mají práci, rodinu, výpadky a dny bez motivace."'::jsonb)
 where id = '8abb4043-24b8-4e12-80ef-03734f53cd37' and content->>'text' = 'Pravidelně doplňovaný obsah ti pomůže neztratit zdravý životní styl z očí. Komunita zároveň vytváří prostor, kde vidíš, že i ostatní ženy mají práci, rodinu, výpadky a dny bez motivace.';

-- jak-si-vytvorit-navyk-cviceni [paragraph@41]  (klíč `text`)
-- původně: Jestli chceš, přidej se do naší komunity — najdeš tam podporu, tipy a další ženy, které řeší úp
update public.blog_article_blocks
   set content = jsonb_set(content, '{text}', '"Jestli chceš mít jídlo a pohyb pohromadě na jednom místě, mrkni na aplikaci Fit Talíř — prvních pět dní je zdarma a bez platební karty."'::jsonb)
 where id = 'da9faabb-1b85-402e-80da-c7a82a816e35' and content->>'text' = 'Jestli chceš, přidej se do naší komunity — najdeš tam podporu, tipy a další ženy, které řeší úplně to samé a drží se navzájem na cestě.';

-- jak-zacit-cvicit-kdyz-nemas-cas [heading@39]  (klíč `text`)
-- původně: Jemná zmínka komunity (bez tlačení)
update public.blog_article_blocks
   set content = jsonb_set(content, '{text}', '"Kde hledat podporu, když ti dojde motivace"'::jsonb)
 where id = '2bc52543-fb5e-45ad-8d23-7515f885aabf' and content->>'text' = 'Jemná zmínka komunity (bez tlačení)';

-- celkem textových bloků: 6


-- KONTROLA — po doběhnutí má vrátit jen bloky článku
-- `komunita-fit-bez-casu-jak-funguje`, který řeší 03-clanek-podpora.sql.
select a.slug, b.position, b.block_type
  from public.blog_article_blocks b
  join public.blog_articles a on a.id = b.article_id
 where b.content::text ilike '%komunit%'
 order by a.slug, b.position;

commit;
