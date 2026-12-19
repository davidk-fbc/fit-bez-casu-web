# Obnovení navigace, oprava rozložení a stránka Kontakt a podpora

**Nasazeno na produkci 19. 12. 2026**, commit `5eb95f7`, ověřeno přímo na
`https://web.fitbezcasu.cz`. Šest úprav schválených majitelem. Odstranění
propagace placené komunity za 197 Kč zůstává v platnosti — ověřeno níže.

## Proč to vzniklo

Při odstraňování placené komunity se přestavovala hlavní navigace. Tři věci
z té přestavby majitel neschválil nebo je chtěl vrátit, a jedna z nich
přinesla grafickou chybu, kterou předchozí audit nezachytil.

**Co předchozí audit neuviděl a proč.** Měřil jen `scrollWidth === clientWidth`
na 320, 390, 768 a 1280 px a na rendrovanou hlavičku se nepodíval. Přetékalo
to jedině mezi 1024 a 1140 px, a 1024 px v té sadě nebylo. Kontrola, která
neumí spadnout na tom, co se má kontrolovat, není kontrola.

## Co se změnilo

| # | Úprava | Soubor |
| --- | --- | --- |
| 1 | Hlavní CTA zpět na „Chci jídelníček" → jídelníček, měření `header_meal_plan` / `meal_plan` | `lib/navigation.ts` |
| 2 | Kuchařky zpět do horního menu, na původní místo vedle Jídelníčku | `lib/navigation.ts` |
| 3 | `gap-x-8` v řádku hlavičky + breakpoint `lg` → `xl` | `components/Header.tsx`, `components/MobileNavigation.tsx` |
| 4 | Nová stránka Kontakt a podpora | `app/kontakt/page.tsx` |
| 5 | V patičce Kuchařky → Kontakt a podpora | `components/Footer.tsx` |
| 6 | Samostatný klikací e-mail do patičky **nepřidán** | — |

Navíc: `/kontakt` do sitemapy (`app/sitemap.ts`) a typ `ContactPage`
(`lib/structured-data.ts`).

### Původní stav dohledaný z historie

CTA i pořadí menu se obnovovaly podle skutečné historie webu, ne podle
dohadu. Stav před přestavbou (commit `da092fc`):

```
label: "Chci jídelníček"
href:  EXTERNAL_LINKS.mealPlan
cta:   { id: "header_meal_plan", target: "meal_plan" }
```

Obnoveno včetně `id` a `target`. Kdyby se měnil jen popisek, historie
jednoho tlačítka by se v GA4 rozpadla na dvě jména.

### Jádro grafické chyby

Dvě nezávislé příčiny, obě opravené:

1. **`justify-between` rozděluje jen *zbylé* místo.** Jakmile řádek
   zaplnila další položka, nezbylo nic: logo se dotklo první položky
   („Fit bez časuFit Talíř" se četlo jako jedno slovo) a poslední položka
   tlačítka. `gap-x-8` je podlaha, kterou `justify-between` nemůže sníst.
2. **Desktopová varianta se zapínala na `lg` (1024 px), ale řádek potřebuje
   ~1140 px.** Mezi 1024 a 1140 px viselo tlačítko mimo obrazovku, na
   1024 px přesně o 75 px. Teď se zapíná na `xl` (1280 px) a pod ní přebírá
   mobilní menu.

Změřeno záměnou popisků v DOM (layoutové CSS bylo mezi oběma commity
prokazatelně shodné, takže se starý stav dal měřit věrně):

| Šířka | Původní `da092fc` | Rozbité `e7030e8` | Nyní na produkci |
| --- | --- | --- | --- |
| 1024 px | 2 / 2 px, bez přetékání | **0 / 0 px, CTA 75 px mimo** | mobilní menu |
| 1280 px | 30 / 30 px | **0 / 0 px** | 102 / 102 px |
| 1440 px | 30 / 30 px | **0 / 0 px** | 102 / 102 px |

Hlavička jako jediný řádek na webu nepoužívá `Container`: má `max-w-7xl`
místo `max-w-6xl`, se shodným paddingem, takže logo pořád lícuje s obsahem
pod sebou. Proto se **žádná položka kvůli místu neodebírá** — přidání další
znamená přeměřit, ne mazat.

## Ověření na produkci

Vše níže bylo odečteno z `https://web.fitbezcasu.cz` po nasazení,
v Chromiu přes CDP. Snímky jsou ve složce `snimky/`.

### Navigace na devíti šířkách

| Šířka | Režim | logo–menu | menu–CTA | Přetékání | Dvojí menu |
| --- | --- | --- | --- | --- | --- |
| 1920 px | desktop | 66 px | 66 px | ne | ne |
| 1536 px | desktop | 66 px | 66 px | ne | ne |
| 1440 px | desktop | 102 px | 102 px | ne | ne |
| 1280 px | desktop | 102 px | 102 px | ne | ne |
| 1024 px | mobilní | — | — | ne | ne |
| 768 px | mobilní | — | — | ne | ne |
| 430 px | mobilní | — | — | ne | ne |
| 390 px | mobilní | — | — | ne | ne |
| 360 px | mobilní | — | — | ne | ne |

Položky na všech desktopových šířkách, 8 z 8:
`Fit Talíř · Jídelníček · Kuchařky · 21denní výzva · Osobní program · Zdarma · Blog · O nás`

### CTA a jeho měření

```
text:     Chci jídelníček
href:     https://www.fitbezcasu.cz/jidelnicek-pro-zdrave-hubnuti
atributy: data-cta-id=header_meal_plan
          data-cta-target=meal_plan
          data-cta-location=header_cta
```

Událost odchycená při skutečném kliknutí na produkci:

```json
{"event":"cta_click","cta_id":"header_meal_plan","cta_location":"header_cta",
 "cta_target":"meal_plan","cta_text":"Chci jídelníček"}
```

`dataLayer.push` byl po dobu měření nahrazen zapisovačem, takže **do GTM,
GA4 ani Meta Pixelu neodešlo nic** a v přehledech po tomhle testu nezůstala
stopa.

### Mobilní menu (390 px)

Otevře se i zavře (`aria-expanded` false → true → false), 10 viditelných
odkazů: logo, všech 8 položek a CTA, všechny se správnými cíli. Nic nepřetéká.

### Patička

`Kontakt a podpora` → `/kontakt`. Kuchařky z patičky zmizely (jsou v menu).
**`mailto:` v patičce: 0**, `tel:`: 0 — na 1280 i 390 px. Produktová
propagace Fit Talíře v patičce zůstala nedotčená.

### Kontaktní stránka `/kontakt`

```
titulek:   Kontakt a podpora | Fit bez času
h1:        Napiš nám, co potřebuješ vyřešit
canonical: https://web.fitbezcasu.cz/kontakt
robots:    index, follow
schema:    ContactPage + BreadcrumbList
e-mail:    mailto:podpora@fitbezcasu.cz
telefon:   tel:+420601282785  (+420 601 282 785)
```

Kontaktní údaje jsou **převzaté ze stránky Fit Talíře**, aby byly
sjednocené. Nic vymyšleného, žádné garance ani doby odezvy nad rámec věty
„Podporu vyřizujeme zpravidla v pracovní dny.", která je na Fit Talíři taky.

**Formulář zatím není, záměrně.** Potřeboval by routu, která ho přijme, a
schránku nebo automatizaci, kam dorazí; do e-mailových automatizací se
v tomhle zadání zasahovat nemělo. Formulář, který se tváří, že odesílá, a
nikam nedoručí, ztratí dotaz potichu — zákaznice ho odešle a nikdo se
neozve. Doplní se, až bude domluvené, kam má chodit.

### Odstranění placené komunity trvá

| Kontrola | Výsledek |
| --- | --- |
| Zmínka „komunita" na 8 prověřených stránkách | **0** |
| Odkaz obsahující `komunit` | **0** |
| `/blog/komunita-fit-bez-casu-jak-funguje` | **308** → `/blog/podpora-pri-zmene-zivotniho-stylu` |
| Cílový článek | 200 |
| Cena Vánoční kuchařky | **197 Kč**, beze změny |

### Odkazy

**41 unikátních odkazů z 8 stránek**, všechny odpověděly pod 400 kromě
jediného:

- `https://www.facebook.com/profile.php?id=61569640431106` vrací robotům
  **400**. V reálném prohlížeči se načte a přesměruje na
  `facebook.com/people/Fit-bez-času/61569640431106/`, titulek
  „Fit bez času | Facebook". **Není to chyba webu**, je to blokace
  automatizovaných požadavků na straně Facebooku.

Produktové odkazy, všechny 200: Fit Talíř, Jídelníček, 21denní výzva,
Osobní program, Kuchařky, Zdarma.

### Testy a sestavení

| Kontrola | Výsledek |
| --- | --- |
| `npm run typecheck` | 0 |
| `npm run lint` | 0 chyb, 3 dlouhodobá varování |
| `npm test` | **394 prošlo, 0 spadlo** (předtím 393) |
| `npm run build` | 0, `/kontakt` sestavena staticky |

Přibyla hlídka `KUCHARKA 25`, která pohlídá rozestup i breakpoint, aby se
tahle chyba nevrátila. `KUCHARKA 2` a `ECOSYSTEM 9` odpovídají obnovenému
menu a patičce.

## Co ověřené není

- **Skutečné doručení `cta_click` do GA4 a Meta.** Měřil jsem payload
  v prohlížeči a cestu do GTM jsem záměrně přerušil, aby test nezanesl
  produkční přehledy. Že GTM událost dál zpracuje, se musí potvrdit
  v Tag Assistantu nebo v přehledech GA4.
- **Doručitelnost `podpora@fitbezcasu.cz` a telefonní linky.** Odkazy jsou
  syntakticky správné a shodné s Fit Talířem; že schránku někdo čte a linka
  zvedá, z webu ověřit nejde.
- **Zobrazení na skutečných zařízeních.** Všechno je měřeno emulací
  viewportu v Chromiu, ne na fyzickém telefonu.
- **Jiné prohlížeče než Chromium.** Safari ani Firefox testované nebyly.

## Zjištění mimo zadání, neopravováno

Na mobilu při první návštěvě překrývá lišta se souhlasem spodek otevřeného
menu včetně tlačítka. Menu jde doscrollovat a po rozhodnutí lišta zmizí.
Chování je starší než tahle změna a nijak s ní nesouvisí — hlášeno, nic se
s ním nedělalo.

## Snímky

| Soubor | Co ukazuje |
| --- | --- |
| `snimky/nav-1920.png` … `nav-0360.png` | Hlavička na všech devíti šířkách |
| `snimky/mobilni-menu-390.png` | Otevřené mobilní menu, 8 položek + CTA |
| `snimky/paticka-1280.png`, `paticka-390.png` | Patička s odkazem Kontakt a podpora |
| `snimky/kontakt-1280.png`, `kontakt-390.png` | Celá kontaktní stránka |

Všechny jsou pořízené z produkce po nasazení, ne z lokálního sestavení.
