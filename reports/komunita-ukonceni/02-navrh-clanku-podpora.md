# Návrh přepracovaného článku

Původní: `komunita-fit-bez-casu-jak-funguje` — „Komunita Fit bez času: podpora pro zdravější režim bez tlaku"

## Proč je přepis chirurgický, a ne od nuly

Článek má 20 bloků. **Patnáct z nich je už dnes nadčasových** — jsou o tom, proč
je pokračování těžší než začátek, proč nestačí jednorázová motivace a proč se
nemusí dělat všechno najednou. Produkt popisují jen **bloky 14, 17, 18 a 19**
(a CTA blok 20, který řeší `01-obsah-blogu.sql`).

Přepisovat i zbytek by zahodilo SEO hodnotu, kterou článek má. Mění se proto
jen ty čtyři bloky plus metadata.

## Metadata

| Pole | Původně | Nově |
|---|---|---|
| `title` | Komunita Fit bez času: podpora pro zdravější režim bez tlaku | **Proč je podpora při změně životního stylu důležitější než motivace** |
| `slug` | komunita-fit-bez-casu-jak-funguje | **podpora-pri-zmene-zivotniho-stylu** |
| `seo_title` | Komunita Fit bez času: jak funguje | **Podpora při změně životního stylu: proč rozhoduje víc než motivace** |
| `seo_description` | Zjisti, co nabízí Komunita Fit bez času: krátká cvičení… | **Začátek bývá snadný, těžší je pokračovat. Proč při změně jídla a pohybu rozhoduje podpora víc než motivace a co pomáhá vydržet i v náročném období.** |
| `excerpt` | Podívej se, jak Komunita Fit bez času spojuje… | **Začít je snadné, vydržet těžší. Proč při změně životního stylu rozhoduje podpora víc než jednorázová motivace — a co konkrétně pomáhá, když přijde náročnější období.** |

> **Pozor na pořadí.** Změna slugu a přesměrování musí jít **v jednom nasazení**.
> Přesměrování nasazené dřív rozbije živý článek; změna slugu bez přesměrování
> rozbije odkazy, které na článek vedou zvenčí.
>
> Do `next.config.ts` do pole `redirects()`:
> ```ts
> {
>   source: "/blog/komunita-fit-bez-casu-jak-funguje",
>   destination: "/blog/podpora-pri-zmene-zivotniho-stylu",
>   permanent: true,
> }
> ```
>
> Kdybys slug měnit nechtěl (třeba proto, že článek na stávající adresu dobře
> rankuje), stačí v SQL vynechat `update … set slug = …` a přesměrování
> nepřidávat. Zbytek přepisu funguje i tak.

## Beze změny zůstávají

Bloky 1–13, 15 a 16. Tedy: úvod, „Začátek bývá jednodušší než pokračování",
„Proč nestačí jednorázová motivace", „Nemusíš dělat všechno najednou",
„Proč je podpora tak důležitá" (nadpis i první odstavec), „Co ti může pomoci
vydržet" a odrážkový seznam pod ním.

## Měněné bloky

### Blok 14 — odstavec

**Původně:**
> Komunita ti připomene, že změna nemusí být perfektní. Vidíš ženy, které také hledají cestu mezi prací, rodinou a péčí o sebe. A každý výpadek nemusíš brát jako konec.

**Nově:**
> Pomáhá vidět, že změna nemusí být perfektní. Že i ostatní ženy hledají cestu mezi prací, rodinou a péčí o sebe. A že výpadek není konec, ale běžná součást cesty.

### Blok 17 — nadpis

**Původně:**
> Komunita Fit bez času je místo pro dlouhodobé pokračování

**Nově:**
> Dlouhodobé pokračování potřebuje oporu, ne další výzvu

### Blok 18 — odstavec

**Původně:**
> Komunita je určená ženám, které nechtějí další krátkodobý pokus, ale místo, kam se mohou pravidelně vracet. Najdeš v ní krátká domácí cvičení, protažení, recepty, ukázkové jídelníčky, návody, praktické materiály a podporu dalších žen.

**Nově:**
> Rozdíl mezi dalším krátkodobým pokusem a skutečnou změnou většinou nedělá tvrdší plán. Dělá ho to, jestli se máš kam vracet — k místu, kde najdeš krátká cvičení, jednoduché recepty a návody, a k někomu, kdo ti pomůže plán upravit ve chvíli, kdy přestane sedět.

### Blok 19 — odstavec

**Původně:**
> Obsah si vybíráš podle toho, co zrovna potřebuješ. Nemusíš plnit pevně stanovený plán ani dohánět vše, co jsi nestihla. Komunita ti nebude slibovat dokonalý režim. Pomůže ti ale neztratit směr pokaždé, když přijde náročnější období.

**Nově:**
> Obsah i tempo si vybíráš podle toho, co zrovna potřebuješ. Nemusíš plnit pevně stanovený plán ani dohánět, co jsi nestihla. Dokonalý režim ti neslíbí nikdo. Dobrá opora ti ale pomůže neztratit směr pokaždé, když přijde náročnější období.

### Blok 20 — CTA

Řeší `01-obsah-blogu.sql`: míří na tříměsíční osobní program a uvádí, že se
zatím připravuje. Tématu článku to sedí — proto je v mapování právě tam.

## Co se nevymýšlelo

Žádná nová funkce ani benefit. Bloky 18 a 19 mluví o krátkých cvičeních,
receptech a návodech obecně, bez slibu konkrétního produktu. Jediné produktové
tvrzení v článku je CTA blok, který říká, že se program připravuje.
