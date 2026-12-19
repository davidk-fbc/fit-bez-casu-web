-- Přepis článku `komunita-fit-bez-casu-jak-funguje`
-- na nadčasový článek o významu podpory při změně životního stylu.
--
-- Z 20 bloků se mění ČTYŘI (14, 17, 18, 19) — jen ty popisovaly komunitu
-- jako produkt. Zbytek je už dnes nadčasový a přepisovat ho by zahodilo
-- SEO hodnotu, kterou článek má. CTA blok 20 řeší 01-obsah-blogu.sql.
--
-- POŘADÍ: nejdřív 01-obsah-blogu.sql, pak tenhle skript, a SOUČASNĚ s ním
-- nasadit přesměrování v next.config.ts do pole redirects():
--
--   { source: "/blog/komunita-fit-bez-casu-jak-funguje",
--     destination: "/blog/podpora-pri-zmene-zivotniho-stylu",
--     permanent: true }
--
-- Přesměrování nasazené DŘÍV rozbije živý článek. Změna slugu BEZ
-- přesměrování rozbije odkazy, které na článek vedou zvenčí.
--
-- Nechceš-li měnit URL, vynech ČÁST 2 a přesměrování nepřidávej; zbytek
-- přepisu funguje i tak.
--
-- Záloha celého článku: zaloha-clanek-komunita-jak-funguje.json

begin;

-- ČÁST 1 — čtyři bloky, které popisovaly komunitu jako produkt.

-- blok 14 (paragraph)
-- původně: Komunita ti připomene, že změna nemusí být perfektní. Vidíš ženy, které také hledají cestu mezi prac
update public.blog_article_blocks
   set content = jsonb_set(content, '{text}', '"Pomáhá vidět, že změna nemusí být perfektní. Že i ostatní ženy hledají cestu mezi prací, rodinou a péčí o sebe. A že výpadek není konec, ale běžná součást cesty."'::jsonb)
 where id = 'c63a879f-b494-4c5d-88b3-31cb292e67dc' and content->>'text' = 'Komunita ti připomene, že změna nemusí být perfektní. Vidíš ženy, které také hledají cestu mezi prací, rodinou a péčí o sebe. A každý výpadek nemusíš brát jako konec.';

-- blok 17 (heading)
-- původně: Komunita Fit bez času je místo pro dlouhodobé pokračování
update public.blog_article_blocks
   set content = jsonb_set(content, '{text}', '"Dlouhodobé pokračování potřebuje oporu, ne další výzvu"'::jsonb)
 where id = '18999d76-8f75-4f68-b7dd-7ca5bae85d89' and content->>'text' = 'Komunita Fit bez času je místo pro dlouhodobé pokračování';

-- blok 18 (paragraph)
-- původně: Komunita je určená ženám, které nechtějí další krátkodobý pokus, ale místo, kam se mohou pravidelně 
update public.blog_article_blocks
   set content = jsonb_set(content, '{text}', '"Rozdíl mezi dalším krátkodobým pokusem a skutečnou změnou většinou nedělá tvrdší plán. Dělá ho to, jestli se máš kam vracet — k místu, kde najdeš krátká cvičení, jednoduché recepty a návody, a k někomu, kdo ti pomůže plán upravit ve chvíli, kdy přestane sedět."'::jsonb)
 where id = '26a7227c-9035-4352-8093-ffe2cc12eb8c' and content->>'text' = 'Komunita je určená ženám, které nechtějí další krátkodobý pokus, ale místo, kam se mohou pravidelně vracet. Najdeš v ní krátká domácí cvičení, protažení, recepty, ukázkové jídelníčky, návody, praktické materiály a podporu dalších žen.';

-- blok 19 (paragraph)
-- původně: Obsah si vybíráš podle toho, co zrovna potřebuješ. Nemusíš plnit pevně stanovený plán ani dohánět vš
update public.blog_article_blocks
   set content = jsonb_set(content, '{text}', '"Obsah i tempo si vybíráš podle toho, co zrovna potřebuješ. Nemusíš plnit pevně stanovený plán ani dohánět, co jsi nestihla. Dokonalý režim ti neslíbí nikdo. Dobrá opora ti ale pomůže neztratit směr pokaždé, když přijde náročnější období."'::jsonb)
 where id = '3f7ea2b5-ea1e-4084-834b-0dddc87e626f' and content->>'text' = 'Obsah si vybíráš podle toho, co zrovna potřebuješ. Nemusíš plnit pevně stanovený plán ani dohánět vše, co jsi nestihla. Komunita ti nebude slibovat dokonalý režim. Pomůže ti ale neztratit směr pokaždé, když přijde náročnější období.';


-- ČÁST 2 — metadata článku (včetně slugu; viz poznámka o přesměrování nahoře).
update public.blog_articles
   set title           = 'Proč je podpora při změně životního stylu důležitější než motivace',
       excerpt         = 'Začít je snadné, vydržet těžší. Proč při změně životního stylu rozhoduje podpora víc než jednorázová motivace — a co konkrétně pomáhá, když přijde náročnější období.',
       seo_title       = 'Podpora při změně životního stylu: proč rozhoduje víc než motivace',
       seo_description = 'Začátek bývá snadný, těžší je pokračovat. Proč při změně jídla a pohybu rozhoduje podpora víc než motivace a co pomáhá vydržet i v náročném období.',
       slug            = 'podpora-pri-zmene-zivotniho-stylu'
 where slug = 'komunita-fit-bez-casu-jak-funguje';

-- KONTROLA — po doběhnutí musí vrátit 0 řádků.
select b.position, b.block_type, b.content
  from public.blog_article_blocks b
  join public.blog_articles a on a.id = b.article_id
 where a.slug = 'podpora-pri-zmene-zivotniho-stylu'
   and b.content::text ilike '%komunit%';

commit;
