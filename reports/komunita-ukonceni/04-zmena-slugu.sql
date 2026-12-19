-- Změna adresy přepsaného článku.
--
-- POŘADÍ JE TENTOKRÁT JEDNO. Přesměrování je už nasazené v kódu
-- (lib/blog/renamed-articles.ts) a je NEČINNÉ, dokud databáze drží starý
-- slug: článek se najde a na mapu se vůbec nedojde. Jakmile tenhle skript
-- proběhne, stará adresa propadne na přesměrování a odpoví 308 na novou.
--
-- Není tedy žádné okno, ve kterém by byla rozbitá jedna nebo druhá adresa,
-- a na nasazení kódu se čekat nemusí.
--
-- Záloha článku: zaloha-clanek-komunita-jak-funguje.json

begin;

-- Pojistka: nová adresa nesmí být obsazená jiným článkem.
-- Když tenhle select vrátí řádek, NEPOKRAČUJ a dej vědět.
select id, slug, title
  from public.blog_articles
 where slug = 'podpora-pri-zmene-zivotniho-stylu';

update public.blog_articles
   set slug = 'podpora-pri-zmene-zivotniho-stylu'
 where slug = 'komunita-fit-bez-casu-jak-funguje';

-- KONTROLA — musí vrátit právě jeden řádek s novým slugem.
select slug, title, seo_title
  from public.blog_articles
 where slug = 'podpora-pri-zmene-zivotniho-stylu';

commit;
