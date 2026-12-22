# Jednotný objednávkový systém Fit bez času

**Nasazeno na produkci 19. 12. 2026.** Schváleno majitelem; obě proměnné
s interními ID produktů byly ve Vercelu nastavené před nasazením.

Objednávka osobní podpory se dosud odehrávala na `form.simpleshop.cz` a
neměřila se vůbec. Teď má každá služba vlastní objednávkovou i děkovací
stránku na `web.fitbezcasu.cz`, postavenou na jedné sdílené šabloně —
a na té samé šabloně běží i Vánoční kuchařka.

## Co vzniklo

| Soubor | K čemu |
| --- | --- |
| `lib/orders/catalog.ts` | **Jediný seznam objednatelných produktů.** Nový produkt = jedna položka, obě adresy vzniknou samy. |
| `app/objednavka/[sluzba]/page.tsx` | Objednávková stránka pro všechny produkty |
| `app/dekujeme/[sluzba]/page.tsx` | Děkovací stránka pro všechny produkty |
| `components/orders/OrderShell.tsx` | Společné rozložení: logo, nadpis, název služby, poznámka, obsah, patička |
| `components/orders/OrderFooter.tsx` | Minimalistická patička: podmínky, ochrana údajů, nastavení cookies, Kontakt a podpora |
| `components/orders/SimpleShopForm.tsx` | Vložení jejich formuláře + **záchranný odkaz** (přesunuto z `cookbooks/`) |
| `components/orders/OrderReturn.tsx` | Stav platby podle API SimpleShopu (přesunuto z `cookbooks/`) |

Zrušeny: `app/objednavka/vanocni-kucharka/page.tsx` a
`app/dekujeme/vanocni-kucharka/page.tsx`. **Adresy zůstaly tytéž**, jen je
obsluhuje sdílená routa — objednávkový proces kuchařky, cena, formulář ani
měření se nezměnily.

## Finální adresy

| Služba | Cena | Objednávka | Poděkování |
| --- | --- | --- | --- |
| Vánoční kuchařka Fit bez času | 197 Kč | `/objednavka/vanocni-kucharka` | `/dekujeme/vanocni-kucharka` |
| Osobní rozbor jídelníčku | 490 Kč | `/objednavka/osobni-rozbor-jidelnicku` | `/dekujeme/osobni-rozbor-jidelnicku` |
| 4týdenní podpora | 990 Kč | `/objednavka/4tydenni-podpora` | `/dekujeme/4tydenni-podpora` |

Prodejní stránka 4týdenní podpory zůstává na `/nabidka-podpory/emailova-konzultace`
— ten slug jsem nesahal.

Neznámý slug vrací **404**, ne prázdnou stránku (`dynamicParams = false`).

## Jak se tlačítka přesměrovala, aniž se sáhlo do databáze

Adresy objednávkových tlačítek osobní podpory **nejsou v repozitáři** — jsou
v Supabase v poli `salesLinks` té které stránky a tenhle web má k blogu
i privátním stránkám jen čtecí klíč. Přepis proto dělá kód: `resolveOrderUrl()`
v katalogu zná klíče formulářů a co se v datech tváří jako formulář produktu,
který umíme objednat u sebe, vykreslí jako odkaz na naši stránku.

Důsledky, všechny záměrné:

- **Žádný zásah do produkční databáze.** Tvoje data zůstala, jak jsou.
- **Neznámý formulář projde beze změny.** Nový produkt bez položky v katalogu
  bude dál mířit do SimpleShopu — mířit nikam by bylo horší.
- **Stejná záložka.** Komponenty počítají `external` z toho, jestli adresa
  začíná `https://`. Po přepisu je to naše cesta, takže `target="_blank"`
  odpadne samo. Ověřeno v testu.

Všech **6 tlačítek** (3 na každou službu) prochází přepisem. Hlídka
`OBJEDNAVKA 11` porovnává počet čtení `salesLinks` s počtem volání
`resolveOrderUrl` — kdyby někdo přidal sedmé a zapomněl ho přepsat, test spadne.

## Měření

Doplněno `cta_click` na všech šest tlačítek, která ho dosud neměla:

| Plocha | `cta_location` | `cta_target` |
| --- | --- | --- |
| Tlačítko v úvodu stránky | `support_hero` | `personal_diet_review` / `four_week_support` |
| Tlačítko u ceny | `support_purchase` | totéž |
| Závěrečné tlačítko | `support_final` | totéž |

Tři plochy schválně odděleně: na dlouhé prodejní stránce je právě tohle ta
informace — kolik toho musela přečíst, než se rozhodla.

`begin_checkout` se pošle, **až se formulář opravdu vykreslí** (jejich zpráva
`SimpleShop-setHeight`), ne při otevření stránky. Formulář, který se nenačetl,
není začatá objednávka.

`purchase` **nevzniká otevřením ani obnovením děkovací stránky**. Vykazuje ho
výhradně webhook „po uhrazení", který si stav dokladu ověří v API SimpleShopu.
Ochrana proti duplicitám, odložená atribuce i respektování souhlasu zůstaly
beze změny — jen přibyly dva produkty do `lib/purchases/products.ts`.

### Stav odesílání purchase

**Není pozastavené.** Dřívější poznámka byla zastaralá. Podle
[docs/mereni-nakupu-simpleshop.md](../../docs/mereni-nakupu-simpleshop.md)
je od 4. 12. 2026 v ostrém provozu GA4 Purchase přes Measurement Protocol
i Meta Purchase přes Conversions API, TEST režim je vypnutý. Globální
nastavení měření jsem nesahal.

## Bezpečnost děkovací stránky

Požadavek „nesmí jít zobrazit cizí objednávku změnou ID v adrese" je splněný
a byl splněný už předtím. Server stav platby prozradí jedině prohlížeči, který
doklad prokazatelně vlastní — musí nést HttpOnly cookie nákupního procesu, ke
kterému je doklad přihlášený. Kdo přijde s cizím číslem, dostane `state: null`
a nedozví se ani, že takový doklad existuje.

Přihlásit doklad k procesu navíc vyžaduje všechny čtyři podmínky naráz: důkaz
o objednání ze `sessionStorage`, doklad vzniklý až po založení procesu,
ověření v API SimpleShopu (produkt, čerstvost, nestornováno, dosud
nepřihlášeno) a strop na počet pokusů. Detaily v
`lib/purchases/attribution-handler.ts`.

## Co musíš nastavit ve SimpleShopu

**Do administrace jsem nezasahoval.** U **každé ze dvou nových služeb**,
v detailu produktu, záložka **Ostatní**:

**Osobní rozbor jídelníčku** (formulář `yXnNB`)

```
URL po objednání:
https://web.fitbezcasu.cz/dekujeme/osobni-rozbor-jidelnicku?doklad={id}

Webhook po uhrazení:
https://web.fitbezcasu.cz/api/webhooks/simpleshop/osobni-rozbor-jidelnicku?token=TOKEN&id={id}&id_product={id_product}
```

**4týdenní podpora** (formulář `KbKeK`)

```
URL po objednání:
https://web.fitbezcasu.cz/dekujeme/4tydenni-podpora?doklad={id}

Webhook po uhrazení:
https://web.fitbezcasu.cz/api/webhooks/simpleshop/4tydenni-podpora?token=TOKEN&id={id}&id_product={id_product}
```

Za `token=` patří hodnota `SIMPLESHOP_WEBHOOK_TOKEN` — tatáž, kterou už má
kuchařka. Složené závorky `{id}` a `{id_product}` se píšou doslova, SimpleShop
si je dosadí sám.

⚠️ Musí to být webhook **u produktu**, ne globální v Nastavení → API a webhook.
Globálního se nedotýkej.

Nastavení kuchařky neměň — zůstává, jak je.

## Interní ID produktů ✅ ZJIŠTĚNO 19. 12. 2026

Do administrace nebylo potřeba. Stejně jako u kuchařky (krok 2
v `docs/mereni-nakupu-simpleshop.md`) nese ID veřejné HTML prodejního
formuláře v atributu `data-productids`.

| Produkt | Formulář | **Interní ID** | `data-price-CZK` | TEST režim |
| --- | --- | --- | --- | --- |
| Vánoční kuchařka *(kontrola)* | `LrpNl` | `164538` | 197.00 | ne |
| Osobní rozbor jídelníčku | `yXnNB` | **`153110`** | 490.00 | ne |
| 4týdenní podpora | `KbKeK` | **`153111`** | 990.00 | ne |

Kuchařka je kontrolní vzorek: vrátila `164538`, což se shoduje s hodnotou
ověřenou 4. 12. 2026 proti skutečnému dokladu. Metoda tedy dává správná
čísla. Ceny ve formulářích sedí s katalogem (490 / 990 Kč) a ani jeden
formulář není v TEST režimu ani vyprodaný.

ID se přesto doporučuje potvrdit z druhé strany po první ostré objednávce —
export „Kdo koupil" pro daný produkt, jak se to dělalo u kuchařky.

### Nesrovnalost v názvu 4týdenní podpory ✅ VYŘEŠENO

Produkt se ve SimpleShopu jmenoval **„4 týdenní e-mailová konzultace"**,
zatímco web mu všude říká **„4týdenní podpora"** — na objednávkové stránce
tak nad sebou stály dva různé názvy téže služby.

Majitel produkt 19. 12. 2026 ve SimpleShopu přejmenoval. Ověřeno ve veřejném
HTML formuláře `KbKeK`: titulek je nově `4týdenní podpora`, interní ID
(`153111`) ani cena (990,00 Kč) se změnou nepohnuly.

Kuchařky a osobního rozboru se to netýkalo, tam se názvy shodovaly.

## Co ještě potřebuju od tebe

1. **Nastavit dvě proměnné ve Vercelu** (hodnoty výš) — viz níž.
2. **Rozhodnout o názvu 4týdenní podpory.**
3. **Schválení grafické podoby** podle přiložených snímků.

Bez bodu 1 webhook pro tyto dvě služby odpoví `503 not_configured` a konverze
se nevykáže. Objednávka ani platba tím ale nijak netrpí — ty jedou přes
SimpleShop bez ohledu na naše měření.

## Konfigurace Vercelu

Projekt **`fit-bez-casu-web`** → Settings → Environment Variables → Add New.
Obě jsou **Config/Plain**, ne Secret — nejsou tajné, stejně jako
`SIMPLESHOP_PRODUCT_VANOCNI_KUCHARKA_ID`.

| Name | Value | Environments |
| --- | --- | --- |
| `SIMPLESHOP_PRODUCT_OSOBNI_ROZBOR_ID` | `153110` | Production *(klidně i Preview)* |
| `SIMPLESHOP_PRODUCT_4TYDENNI_PODPORA_ID` | `153111` | Production |

⚠️ **Proměnná se projeví až při dalším sestavení.** Běžící nasazení je
neměnné, takže je nutné je přidat **před** nasazením — jinak se po nasazení
musí sestavení spustit znovu.

Vercel CLI na tomhle serveru nainstalované není a tvoje uložené přihlášení
k zápisu produkčních proměnných používat nebudu. Tenhle krok je na tobě.

## Bezpečný postup nasazení

Pořadí je zvolené tak, aby v žádném okamžiku nebyla objednávka rozbitá.

1. **Doplnit do Vercelu obě proměnné s ID produktů.** Samy o sobě nic nemění
   — jen připraví webhook. Proměnné se projeví až při dalším nasazení.
2. **Nasadit web** (push na `main`). Od té chvíle vedou tlačítka osobní
   podpory na vlastní stránky a objednávat jde. Děkovací stránky zatím nikdo
   nevidí, protože SimpleShop na ně ještě neposílá — kupující skončí na
   výchozí stránce SimpleShopu jako dosud. **Nic se nerozbije.**
3. **Teprve pak nastavit ve SimpleShopu „URL po objednání" a webhook.**
   Tenhle krok je poslední schválně: kdyby se nastavil dřív, posílal by
   kupující na adresu, která ještě neexistuje.
4. **Ověřit** jednou objednávkou na každou službu (viz níž).

**Zpětný krok:** stačí vrátit nasazení ve Vercelu. Tlačítka se vrátí na
`form.simpleshop.cz`, protože přepis žije v kódu, ne v datech — v databázi
nezůstane nic, co by se muselo uklízet.

Kuchařka přechodem neprojde vůbec: její adresy, formulář, cena i nastavení ve
SimpleShopu zůstávají beze změny.

## Výsledky kontrol

| Kontrola | Výsledek |
| --- | --- |
| `npm run typecheck` | 0 |
| `npm run lint` | 0 chyb, 3 dlouhodobá varování |
| `npm test` | **398 prošlo, 0 spadlo** (předtím 394) |
| `npm run build` | 0, všech **6** stránek staticky vygenerovaných |

Přibyla hlídka `app/objednavka/objednavky.test.ts` — **12 testů**, které
kontrolují **každý produkt v katalogu**, ne jen kuchařku. Nový produkt tím
pádem nejde přidat tak, aby se na něj zapomnělo: katalog musí sedět
s `PRODUCT_RULES` v ceně, měně, formuláři i názvu, jinak sada spadne.

### Změřeno v prohlížeči na lokálním produkčním sestavení

Všech šest stránek: žádné menu webu, žádná patička webu, žádné druhé
objednávkové tlačítko, nastavení cookies i Kontakt a podpora přítomné, **nic
nikde nepřetéká** na 1280 ani 390 px.

Objednávkové stránky — vložený formulář se vykreslil u všech tří a ukazuje
správnou službu i cenu (197 / 490 / 990 Kč):

| Služba | iframe @1280 | iframe @390 |
| --- | --- | --- |
| Vánoční kuchařka | 1152 px | 1253 px |
| Osobní rozbor | 946 px | 1015 px |
| 4týdenní podpora | 946 px | 1015 px |

Děkovací stránky ve všech třech stavech (stav platby je v prohlížeči
podvržená odpověď serveru — **žádná skutečná objednávka ani platba
neproběhla**): „Platba je potvrzená", „Platbu ještě čekáme" a stav bez čísla
dokladu, kdy se o platbě netvrdí nic.

Záchranný odkaz ověřen tím, že se `form.simpleshop.cz` na síti skutečně
zablokoval: po 10 vteřinách se objevil, a když formulář dorazí, nezobrazí
se vůbec.

## Chyba, kterou jsem při tom našel a opravil

Rámeček se stavem platby měl **natvrdo napsanou kuchařku** („Kuchařku ti
pošleme e-mailem"). Dokud byla kuchařka jediný produkt, bylo to v pořádku.
Jakmile šablonu převzaly obě služby, slibovala ta věta kuchařku i tomu, kdo
si koupil rozbor jídelníčku. Rámeček teď mluví **jen o platbě**; co se komu
doručuje, říká sekce „Co bude dál", a ta to bere z katalogu. Hlídka
`OBJEDNAVKA 9` to pohlídá do budoucna.

## Co ověřené není

- **Skutečná objednávka ani platba.** Žádnou jsem nevytvářel. Že webhook
  u nových služeb opravdu dorazí, se pozná až na první ostré objednávce.
- **Doručení `cta_click`, `begin_checkout` a `purchase` do GA4 a Mety** pro
  nové služby. Payload je ověřený v kódu a testech; cesta kontejnerem se musí
  potvrdit v Tag Assistantu.
- **Nastavení SimpleShopu** — do administrace nemám přístup a nezasahoval jsem
  do ní. Cesty k polím vycházejí z dokumentace k nastavení kuchařky.
- **Chování na fyzických zařízeních a v jiném prohlížeči než Chromium.**

## Snímky

Ve složce `snimky/`. Objednávkové stránky `objednavka-<služba>-1280/390.png`,
děkovací `dekujeme-<služba>-<stav>.png`, záchranný odkaz
`objednavka-zachranny-odkaz.png`. Pořízené z lokálního produkčního sestavení,
ne z produkce — na produkci zatím nic nasazeno není.

---

# Ověření na produkci (19. 12. 2026, po nasazení `4a3d5fc`)

Nasazení trvalo ~30 s. Snímky z produkce jsou v `snimky-produkce/`.

## Adresy

Všech šest vrací `200`, `/objednavka/neexistuje` i `/dekujeme/neexistuje`
vracejí `404`.

## Objednávkové stránky

| Služba | iframe @1280 | @390 | formulář v iframe | přetékání |
| --- | --- | --- | --- | --- |
| Vánoční kuchařka | 1152 px | 1253 px | `LrpNl` | ne |
| Osobní rozbor | 946 px | 1015 px | `yXnNB` | ne |
| 4týdenní podpora | 946 px | 995 px | `KbKeK` | ne |

U všech: `noindex, nofollow`, **žádné menu ani patička webu**, nastavení
cookies i Kontakt a podpora přítomné, záchranný odkaz skrytý (formulář se
načetl). Název služby v nadpisu sedí s katalogem, u podpory nově
„4týdenní podpora" i uvnitř formuláře.

## Objednávková tlačítka

Na obou prodejních stránkách **3 tlačítka**, všechna vedou na vlastní
stránku, **ve stejné záložce**, a v HTML nezůstal **žádný** přímý odkaz na
`form.simpleshop.cz`:

| Stránka | `data-cta-id` |
| --- | --- |
| `/nabidka-podpory/osobni-rozbor-jidelnicku` | `support_hero_diet_review`, `support_purchase_diet_review`, `support_final_diet_review` |
| `/nabidka-podpory/emailova-konzultace` | `support_hero_four_week`, `support_purchase_four_week`, `support_final_four_week` |

## begin_checkout

Měřeno se **zablokovaným GTM**, takže do GA4 ani Meta Pixelu nic neodešlo;
události čtené z vlastního zapisovače:

| Stránka | value | item_id | item_name | item_category |
| --- | --- | --- | --- | --- |
| kuchařka | 197 CZK | `vanocni-kucharka` | Vánoční kuchařka Fit bez času | `kucharky` |
| rozbor | 490 CZK | `osobni-rozbor-jidelnicku` | Osobní rozbor jídelníčku | `osobni-podpora` |
| podpora | 990 CZK | `4tydenni-podpora` | 4týdenní podpora | `osobni-podpora` |

Právě jedna událost na stránku, až po vykreslení formuláře.

## Děkovací stránky

Všechny tři, s dokladem i bez něj: správný název služby, `noindex, nofollow`,
e-mail podpory, tlačítko zpět, cookies, kontakt, bez menu a patičky webu,
bez přetékání. Kroků „Co bude dál": 3 u rozboru, 2 u podpory i kuchařky.

**`purchase` nevznikl ani jednou** (0 událostí na všech šesti odečtech).

### Cizí doklad nic neprozradí — ověřeno na produkci

Otevření `/dekujeme/<služba>?doklad=13523743` (skutečné číslo testovacího
dokladu ze 4. 12.) u **všech tří** služeb skončilo stavem „nic netvrdí" —
žádné „Platba je potvrzená", žádný údaj o cizí objednávce. Prohlížeč bez
cookie nákupního procesu se nedozví nic.

## Vánoční kuchařka zůstala funkční

- prodejní stránka `/kucharky/vanocni-kucharka`: **6 odkazů** na
  `/objednavka/vanocni-kucharka`, **žádný** přímý odkaz do SimpleShopu,
  cena **197 Kč** beze změny;
- objednávková i děkovací adresa stejné jako dřív, formulář `LrpNl`
  se vykresluje, `begin_checkout` 197 CZK;
- ve SimpleShopu se u kuchařky nic neměnilo.

## SEO

V `sitemap.xml` je 56 adres a **ani jedna** objednávková či děkovací.
`robots.txt` beze změny.

## Čím si naopak jistý nejsem

**Webhooky nových služeb nejsou ověřené „nadoraz".** Volání bez tokenu
vrací `404` u všech tří produktů — podle dokumentace je to správná odpověď
a důkaz, že se globální konfigurace načetla. Jenže `404` vrací i
`neexistujici-produkt`, protože kontrola tokenu běží **dřív** než
rozpoznání produktu. Z venku tedy nejde odlišit „produkt je nastavený" od
„produkt neznám" a **nejde takhle potvrdit, že obě nové proměnné s ID
skutečně dorazily do běžícího nasazení**.

Potvrdí to až **první skutečná objednávka**: v logu Vercelu musí být
`outcome` jiný než `not_configured` a v `conversion_events` jeden řádek.
Kdyby proměnné chyběly, webhook odpoví `503 not_configured` — objednávka
ani platba tím netrpí, jen se nevykáže konverze a dá se doslat.

Dál neověřeno: doručení konverzí do GA4 a Mety pro nové služby (payload je
ověřený, cesta kontejnerem se musí potvrdit v Tag Assistantu) a chování na
fyzických zařízeních a v jiném prohlížeči než Chromium.

---

## Nové texty děkovacích stránek (20. 12. 2026) ✅ NASAZENO

Majitel nastavil ve SimpleShopu obě „URL po objednání" (webhooky zůstaly
beze změny) a upřesnil, co se po objednávce doopravdy děje. Sekce
„Co bude dál" proto u obou služeb dostala nové znění — jen texty, žádná
změna logiky plateb, měření, webhooků, administrace ani automatizací.

| Služba | Kroků | Změna oproti předchozímu znění |
| --- | --- | --- |
| Osobní rozbor jídelníčku | 3 → **2** | Začíná „Po uhrazení objednávky", výslovně jmenuje **aplikaci Fit Talíř** a 30 dní přístupu |
| 4týdenní podpora | 2 → **3** | Začíná „Po uhrazení objednávky", přibyla **skupina na WhatsAppu** |

Dřívější znění slibovalo odeslání už po *objednání*. Při platbě převodem to
neplatilo: objednávka existuje, ale nic se neodesílá, dokud nedorazí platba.

### Jedna věta, která by se řekla dvakrát

Odstavec pod oddělovací čárou se dřív skládal ze dvou kusů: text z katalogu
plus věta o hromadné poště napevno v šabloně. Obě nové služby si ale radu
s hromadnou poštou nesou **ve svém vlastním znění**, takže by na stránce
stála dvakrát. Šablona proto odstavec vypisuje doslova a celé znění je
v katalogu. **Kuchařce se tím nezměnilo nic** — tatáž věta je teď v její
položce katalogu a stránka vypadá stejně jako předtím (ověřeno na produkci,
viz níž).

Hlídá to nová kontrola v `OBJEDNAVKA 9`: šablona k odstavci nesmí nic
připojovat a slovo „spam" se v ní nesmí objevit vůbec. Ověřeno i negativně
— s vrácenou větou test spadne.

### Kontroly před nasazením

| Kontrola | Výsledek |
| --- | --- |
| `tsc --noEmit` | **0** chyb |
| `eslint .` | **0** chyb (3 varování, všechna starší a mimo tuhle změnu) |
| `npm test` | **398** testů, **0** selhání |
| `next build` | přeloženo, všechny tři děkovací stránky předgenerované |

### Ověření na produkci (20. 12. 2026, po nasazení `42f857f`)

Nové znění bylo na `web.fitbezcasu.cz` do 40 vteřin od pushe. Odečteno
přímo z HTML produkčních stránek:

- **Osobní rozbor** — 2 kroky v pořadí ze zadání, pod čarou právě jedna
  věta o hromadné poště;
- **4týdenní podpora** — 3 kroky, pod čarou věta o e-mailu + věta
  o hromadné poště, dohromady jednou;
- **Vánoční kuchařka** — odstavec pod čarou **doslova stejný** jako před
  nasazením;
- všech šest objednávkových i děkovacích stránek vrací **HTTP 200**,
  děkovací stránky mají `noindex, nofollow`, nadpis, kontakt na podporu
  i cestu zpět beze změny;
- jediný výskyt slova „purchase" ve zdroji děkovací stránky je **pojistka**
  blokující zprávu SimpleShopu — žádná konverze se odsud nevykazuje.

Neověřeno: vzhled na fyzických zařízeních (kontrolován zdroj HTML, ne
snímek obrazovky). Rozložení ani třídy se ale nezměnily — jediná úprava
v šabloně je odebrání jedné věty z existujícího odstavce.

### Co z toho plyne pro finální ověření

Návrh dvoufázového ověření celého řetězu je v
[FINALNI-OVERENI.md](FINALNI-OVERENI.md).

## Sjednocení grafiky šesti stránek (20. 12. 2026) ✅ NASAZENO

Objednávka a poděkování jsou jediná dvě místa, kde kupující přechází z Fit
bez času do Fit Talíře. Vypadaly ale jako něco třetího: krémové pozadí
`#fffaf4` (to patří prodejním stránkám kuchařek) a zelené potvrzení platby.
Zelená není barva ani jedné ze dvou značek.

### Co se změnilo v kódu — commit `4a5ad52`

| Prvek | Bylo | Je |
| --- | --- | --- |
| Pozadí šesti stránek (`OrderShell`) | `#fffaf4` | **`#f6f6fb`** |
| „Platba je potvrzená" (`OrderReturn`) | `green-50/200/600/900` | bílá karta, kolečko se značkovým přechodem |
| „Zpět na Fit bez času" | `--color-text` (téměř černá) | `--gradient-fittalir` |

**Odstíny nejsou zvolené, ale odečtené z produkce Fit Talíře** —
`fittalir.fitbezcasu.cz/objednavka/app-rocne`, 20. 12. 2026:
`<main>` má `rgb(246, 246, 251)`, objednávkové tlačítko
`linear-gradient(to right, rgb(47, 107, 255), rgb(155, 61, 219))`.
Prodejní stránky osobního rozboru a 4týdenní podpory týmiž odstíny svítí už
od začátku (`PrivatePageRenderer`), takže kupující projde celou cestou
v jedné paletě.

Rozsah: 4 soubory, 43 řádků přidaných, 6 odebraných. Webhooků, měření, cen,
ID produktů, automatizací ani schválených textů se to nedotklo.

### Obchodní podmínky patří do SimpleShopu, ne do CSS

Větu „Nákupem souhlasíte s obchodními podmínkami prodejce David Krulich."
nevykresluje náš kód — doplňuje si ji formulář SimpleShopu sám, **když
u produktu není nastavený žádný checkbox**
([nápověda Redbitu](https://podpora.redbit.cz/navod/checkboxy-nastaveni/)).
Schovat ji CSS by znamenalo, že zákaznice souhlasí s něčím, co nevidí; místo
toho ji nahradil nativní povinný checkbox typu *Obchodní podmínky*
(úprava produktu → záložka **Ostatní** → sekce **Obchodní podmínky a jiné
texty**). Majitel ho nastavil 20. 12. 2026.

### Ověřeno na produkci po nasazení

| Co | Výsledek |
| --- | --- |
| Pozadí všech šesti stránek | `rgb(246, 246, 251)` = `#F6F6FB` ✅ |
| Nativní checkbox, osobní rozbor + 4týdenní podpora | `Souhlasím s {obchodními podmínkami}.` povinný, nepředzaškrtnutý ✅ |
| Formuláře všech tří produktů | vykreslené, pole i tlačítko ✅ |
| TEST režim | vypnutý u všech tří ✅ |
| Desktop 1440 px i telefon 390 × 844 | snímky celých stránek ✅ |

Snímky: `/home/ubuntu/prace/snimky-produkce-2026-12-20/`.

### ⚠️ Vánoční kuchařka nemá ve formuláři obchodní podmínky vůbec

Zjištěno při ověřování, **není to následek téhle změny**. Produkt `164538`
má jediný checkbox — souhlas se zpřístupněním digitálního obsahu před
uplynutím 14denní lhůty. Protože checkbox existuje, SimpleShop výchozí větu
o obchodních podmínkách **nedoplňuje**, a vlastní odkaz na ně produkt nemá:
řetězec „obchodn" se v HTML formuláře `LrpNl` nevyskytuje ani jednou.
Formulář tak od zákaznice bere souhlas s jednou věcí a s podmínkami prodeje
s ničím.

Náprava je stejná jako u ostatních dvou: přidat produktu druhý checkbox typu
*Obchodní podmínky*. Je to nastavení SimpleShopu, do kterého nezasahuju.

### Co zůstalo záměrně

- **Zelené tlačítko a rámeček položky uvnitř formuláře.** Kreslí je
  SimpleShop (`primaryColor-background`), mění se v úpravě produktu,
  záložka **Formulář**. Majitel si je upraví sám.
- **Krémová na prodejní stránce Vánoční kuchařky.** Zadání mluví o šesti
  objednávkových a děkovacích stránkách; prodejní stránka je jiná věc.
- **Fialové odkazy** (podpora, záchranný odkaz). Fit Talíř má na jejich
  místě modrou, ale fialová je barva značky Fit bez času, ne odchylka.

---

## Testovací objednávka osobního rozboru (20. 12. 2026) ✅ PROŠLA

První průchod celým řetězem na ostrém provozu. Produkt 153110 byl na dobu
vytvoření dokladu přepnutý do TEST režimu a hned po něm zase zpátky; doklad
byl ručně označený za uhrazený, protože TEST režim ve SimpleShopu stejně
přesměrovává na ostrou bránu Comgate a jediná povolená metoda je karta.

Doklad **13642866 / TEST00001**, 490 Kč, `davidkrulisek+rozbor1220@gmail.com`.

### Časová osa (pražský čas)

| Čas | Co se stalo |
| --- | --- |
| 23:29:35 | vznikl nákupní proces na `/objednavka/osobni-rozbor-jidelnicku` |
| 23:37:15 | děkovací stránka spojila doklad s procesem (1. pokus ze 3) |
| 23:44:05 | administrace přijala webhook po uhrazení |
| 23:44:11 | Fit Talíř zapsal nárok na 30 dní |
| 23:44:13 | administrace uzavřela zpracování jako `completed` |
| 23:44:15 | web zapsal konverzní událost |

Celý řetěz tedy trvá **deset vteřin** od webhooku po zápis na webu.

### Co se ověřilo

| Oblast | Výsledek |
| --- | --- |
| Zpracování webhooku v administraci | `completed`, 1. pokus, bez chyby |
| Systeme.io: kontakt a štítek `zakaznik-osobni-rozbor` | proběhlo — stav `completed` se nastaví až po nich |
| Fit Talíř: nárok | `app_access` / `bonus_30_days`, zdroj `simpleshop`, produkt 153110 |
| Platnost nároku | 20. 12. 2026 00:00 → 19. 01. 2027 00:00 Praha = přesně 30 dní |
| Nárok ještě nepřevzatý | `claimed_by_user_id` je prázdné, stav `pending` — správně |
| Předání měřicího webhooku | `measurement_status = sent`, 1. pokus, bez chyby |
| Příznak `is_test` | **`true`** — načtený z API SimpleShopu, ne odvozený z čísla dokladu |
| Částka a měna | 490 CZK, souhlasí s katalogem i s hodnotou hlášenou z formuláře |
| Počet konverzních událostí | **1** — žádná duplicita |
| GA4 / Meta | `skipped_no_consent` — viz omezení níž |

První ostrý důkaz, že rozvětvení měření z 19. 12. (migrace
`20261219170000_purchase_measurement_fanout.sql`, commity `9799a4a` + `c814d05`)
funguje: administrace předala nákup webu a web ho přijal.

### Omezení tohoto testu

**Souhlas s cookies nebyl udělený.** V `checkout_attribution` je
`consent_analytics = false` i `consent_marketing = false`, a s nimi se
neuložilo ani GA4 `client_id`, ani `_fbp`, ani `_fbc`. Nejspíš proto, že
prohlížeč měl rozhodnutí o cookies uložené z dřívějška a lišta se vůbec
neukázala.

Důsledky:

1. **GA4 i Meta skončily na `skipped_no_consent`**, ne na `skipped_test`.
   Na výsledku to nemění nic — testovací doklad se do GA4 ani do Mety
   neodesílá tak jako tak. Mění to jen zaznamenaný důvod.
2. **Neověřil se sběr identifikátorů** (GA4 `client_id`, `_fbp`, `_fbc`)
   ani zápis souhlasu. To zůstává prokázané jen z 4. 12. 2026, kdy se
   `_fbp` ověřovalo proti skutečné cookie v prohlížeči.
3. **Zpětně to doplnit nejde.** Nákupní proces se dá doplnit o souhlas jen
   dokud nemá přihlášený doklad (`existing.document_id === null`
   v `lib/purchases/attribution-handler.ts`). Opětovné otevření
   objednávkové stránky by založilo nový, prázdný proces.

Skutečné odeslání do GA4 a do Mety tedy prokáže teprve fáze B — jedna ostrá
objednávka se skutečným souhlasem.

### Aktivace přístupu po registraci (ověřeno)

Majitel založil účet na `davidkrulisek+rozbor1220@gmail.com`, potvrdil
registraci a přihlásil se. Nárok se vyzvedl sám — při přihlášení běží
kontrola přístupu, která volá `claim_purchase_access_grants`.

| Co | Výsledek |
| --- | --- |
| `purchase_access_grants.status` | **`claimed`** |
| `claimed_by_user_id` | vyplněné |
| Řádek v `user_entitlements` | `app_access`, zdroj `webhook`, stav `active` |
| Platnost oprávnění | 20. 12. 2026 00:00 → 19. 01. 2027 00:00 Praha |
| `revoked_at` | prázdné |
| `origin_purchase_grant_id` | vyplněné — oprávnění ukazuje zpět na svůj grant |
| Duplicity | žádné: 1 grant, 1 oprávnění |
| V aplikaci | „Aktuální přístup: Aplikace", platnost do 19. 1. 2027, zbývá 29 dní |

„Zbývá 29 dní" není chyba o jedničku: účet vznikl 20. 12. večer a konec je
19. 01. v 00:00, takže do konce zbývá 29 celých dní a pár hodin.

**Trial se nezaložil vůbec.** Oprávnění je jediné. Účet, který má placený
`app_access`, trial nedostává.

### Skončení trialu bonusový přístup neohrozí

Ověřeno v `resolveEffectiveAccess()` v `lib/supabase/entitlements.ts`:

1. Každý řádek se posuzuje samostatně — `isEntitlementActive()` se ptá jen
   na jeho vlastní `status`, `revoked_at` a interval
   `[valid_from, valid_until)`. Vypršení jednoho řádku se nedotkne jiného.
2. Placená oprávnění mají přednost před trialem výslovně:
   `paidCandidates.length > 0 ? paidCandidates : candidates`. Trial se
   bere v potaz, teprve když žádné placené oprávnění není.

Konec trialu tedy může nanejvýš odebrat trialový řádek z výběru. Zkrátit,
odvolat ani zakrýt bonusový řádek nedokáže. U tohoto účtu je to stejně
bezpředmětné — trialový řádek neexistuje.

### Stopa v administraci

Zpracování nákupu není jen zápis do logu: administrace z něj udělá
skutečnou zakázku. Po testu v ní je:

| Tabulka | Řádků | Co to je |
| --- | --- | --- |
| `service_clients` | 1 | klient „David Test Ro…", zdroj SimpleShop |
| `service_cases` | 1 | zakázka `diet_review`, stav **`planned`** |
| `service_purchases` | 1 | 490,00 CZK, `paid` |
| `diet_review_workflows` | 1 | založený automaticky k zakázce |
| `integration_webhook_events` | 1 | záznam o zpracování |
| `client_links`, `client_notes`, `client_tasks`, `diet_review_assessments`, `email_consultation_workflows` | 0 | nic |

**Zakázka ve stavu `planned` sedí v pracovní frontě jako každá jiná.**
Úklid tedy není kosmetika.

---

## Test 4týdenní podpory — 21. 12. 2026

Produkt **153111**, 990 Kč, doklad **TEST00003 / 13649584**.

### Výchozí stav před objednávkou

Produkt 153111 má v administraci tři ostré události z 1. 8. a 23. 9. 2026,
všechny `completed` a všechny se štítkem 2114132. Webhook po úhradě tedy
existuje a doručuje už dávno.

Všechny tři přitom nesou `measurement_status = not_applicable`. To není
chyba: migrace `20261219170000` ten sloupec přidala právě s touto výchozí
hodnotou a teprve pak ji změnila na `pending`. **Naše testovací objednávka
je vůbec první měřená objednávka produktu 153111.**

Testovací adresa `davidkrulisek+podpora1221@gmail.com` se před testem
nevyskytovala v žádné ze 48 tabulek.

Po návštěvě prodejní a objednávkové stránky v anonymním okně se uložil
analytický i marketingový souhlas, GA4 `client_id`, `session_id` a Meta
`_fbp`. `_fbc` chybí — vzniká jedině z prokliku z reklamy Mety.

### TEST režim

Formulář `KbKeK` jsem stáhl přímo ze SimpleShopu, ne přes náš web, aby
kontrola sama nezaložila další nákupní proces. Po normalizaci tokenů se
snímek před zapnutím a po zapnutí TEST režimu lišil jediným skutečným
řádkem:

```diff
-<div class="header-main custom-h2Color">Objednávka</div>
+<div class="header-main custom-h2Color">Objednávka <span style="color: var(--c-warning, #ffd21e);">(TEST)</span>
```

Cena `990.00`, produkt `153111` i povinný checkbox obchodních podmínek
zůstaly beze změny. Po vypnutí TEST režimu je formulář zpátky v ostrém
stavu — nula výskytů řetězce „TEST".

### Kontrola dokladu před úhradou

Majitel spustil kontrolu z Terminálu na svém MacBooku, token tedy nikdy
neopustil jeho stroj:

```
HTTP 503  {"ok":false,"error":"not_paid"}
```

Dokazuje to čtyři věci najednou: token je platný, `id_product=153111`
souhlasí s proměnnou ve Vercelu, doklad existuje a není ani storno, ani
dobropis. Částku to neověřuje — měna i hodnota se v `verify-payment.ts`
kontrolují až za `not_paid`.

### Propojení dokladu

Děkovací stránka otevřená ve stejném anonymním okně navázala na existující
nákupní proces, místo aby založila nový:

```
ATRIBUCE vznik=19:44:04  doklad=13649584  spojeno=22:54:35  uuid=true
         hodnota=990 CZK  ANA=true  MKT=true  ga_client_id i _fbp zachovány
```

### Zpracování po úhradě

Přijato **23:05:06**, hotovo **23:05:11** — pět sekund, jeden pokus, bez
chyby.

| Co | Výsledek |
| --- | --- |
| Událost webhooku | `completed`, 1 pokus, `mutation_phase = added` |
| Systeme.io | kontakt vytvořen, štítek **2114132** přidán nově (`tag_was_present = false`) |
| Zakázka | **1** — `email_consultation` / `planned`, 990,00 CZK, `paid`, zdroj `simpleshop` |
| Začátek podpory | 21. 12. 2026 00:00 Europe/Prague — půlnoc dne úhrady, ne okamžik platby |
| Workflow | **1**, rozsah 2026-12-21 → 2027-01-17, tedy začátek + 27 dní |
| Týdny podpory | **4** |
| Nákup | 990,00 CZK, `paid`, **`is_test = true`** |
| Měření | `measurement_status = sent`, 1 pokus, 23:05:19 |

### Měření se zastavilo tam, kde mělo

Záznam o doručení na webu:

```
paid/accepted [ga4:skipped_test, meta:skipped_test]
```

A konverze samotná:

```
KONVERZE simpleshop/purchase  tx=TEST00003  990 CZK  is_test=true
  GA4   skipped_test  pokusů=0  odesláno=NIKDY
  META  skipped_test  pokusů=0  odesláno=NIKDY
```

Nula pokusů a prázdné `sent_at` u obou kanálů jsou tvrdý důkaz, že se
testovací konverze do GA4 ani do Mety ani nepokusila odejít. Stav
`skipped_test` sám o sobě by to neprokázal — ten říká jen, jak kanál
skončil.

### Žádná duplicita

Zakázka 1, konverze 1, událost webhooku 1. Ochrana proti duplicitě je
navíc vidět v praxi: platební webhook zkusil doklad propojit znovu
a rozpoznal, že propojený už je.

```
link_by_uuid / already_linked [uuid_present]
```

### 4týdenní podpora nedává přístup do Fit Talíře

Potvrzeno dvěma nezávislými odečty:

1. Plošné hledání přes všech **35 tabulek** projektu Fit Talíře — na číslo
   dokladu, testovací adresu, `TEST00003`, jméno i product id `153111`.
   **Nic nenalezeno.**
2. Poslední nárok ze SimpleShopu je z **17. 12. 2026 13:07**, poslední
   oprávnění i poslední účet z 19. 12. 2026 — tedy ještě před oběma testy.

Odpovídá to kódu: `FIT_TALIR_PRODUCT_BY_SERVICE` v
`lib/integrations/fittalir.ts` mapuje jedině `diet_review`, takže
`email_consultation` skončí na `skipped_not_applicable`.

### Omezení tohoto testu

GA4 ani Meta nedostaly nic — a to je žádaný výsledek, ne nedostatek.
Zároveň to znamená, že **skutečné doručení konverze do GA4 a Meta Ads
zůstává neověřené**. Prokáže to až jedna opravdová placená objednávka se
souhlasem. Ověřené je všechno, co jí předchází: že se událost předá, že ji
web přijme, rozpozná jako testovací a správně zastaví.

---

# Test obnovy 4týdenní podpory — 22. 12. 2026 ✅ PROŠLA A UKLIZENA

Poslední chybějící dílek: že obnova naváže na předchozí období, přiřadí se
ke stejné klientce a nevyrobí duplicitu. Testovalo se na novém testovacím
klientovi, u kterého se nejdřív vytvořila **první** 4týdenní podpora
(TEST00005 / 13654122, produkt 153111) a teprve pak její **obnova**
(TEST00007 / 13654780, produkt 153112). Obě v TEST režimu, bez platby.

**Prošlo bez chyby a bez jediného opakovaného pokusu.**

| Období | Od | Do | Dní | Týdnů |
| --- | --- | --- | --- | --- |
| 1. | 22. 12. 2026 | 18. 1. 2027 | 28 | 4 |
| 2. | **19. 1. 2027** | **15. 2. 2027** | **28** | **4** |

Mezera **0 dní**, žádný překryv. `continuation_status` prvního workflow se
překlopil na **`continued`** a ukazuje na zakázku obnovy; druhé workflow je
`not_offered`, tedy připravené na vlastní obnovu. **Klientů nepřibylo** —
obnova se přiřadila ke stejné klientce i ke stejnému kontaktu v Systeme.io,
jen s druhým štítkem (2115355).

Podrobnosti: **[TEST-OBNOVY-VYSLEDEK.md](TEST-OBNOVY-VYSLEDEK.md)**.
Úklid a jeho výsledky: **[POSTUP-UKLIDU-OBNOVY.md](POSTUP-UKLIDU-OBNOVY.md)**.

### Vedlejší zjištění, které stojí za zapsání

`measurement_status = sent` u obou objednávek je **první tvrdý důkaz, že se
token administrace shoduje s tokenem webu**. Do té doby to bylo ověřené jen
nepřímo, přes `curl` s neexistujícím číslem dokladu.

---

# Závěrečný stav objednávkového systému (22. 12. 2026)

Systém má čtyři produkty. Každý má vlastní objednávkovou a děkovací stránku
na `web.fitbezcasu.cz`, vlastní cíl měření a vlastní kontrolu částky.

| Produkt | SimpleShop | Cena | Formulář | Objednávka |
| --- | --- | --- | --- | --- |
| Vánoční kuchařka | 164538 | 197 Kč | `LrpNl` | `/objednavka/vanocni-kucharka` |
| Osobní rozbor jídelníčku | 153110 | 490 Kč | `yXnNB` | `/objednavka/osobni-rozbor-jidelnicku` |
| 4týdenní podpora | 153111 | 990 Kč | `KbKeK` | `/objednavka/4tydenni-podpora` |
| Obnova 4týdenní podpory | 153112 | 990 Kč | `AaQ83` | `/objednavka/obnova-4tydenni-podpory` |

Stránky obnovy jsou mimo navigaci i sitemapu, `noindex, nofollow` — nabídka
chodí ručně e-mailem po skončení podpory.

## Co je ověřené skutečnou objednávkou na produkci

Tři produkty prošly celým řetězcem od objednávkové stránky po zpracování
v administraci. Ověřené je u nich tohle:

| Co | 153110 | 153111 | 153112 |
| --- | --- | --- | --- |
| objednávková a děkovací stránka na produkci | ✅ | ✅ | ✅ |
| vložený formulář SimpleShopu, cena, povinné obchodní podmínky | ✅ | ✅ | ✅ |
| uložení souhlasů, GA4 a Meta identifikátorů při vstupu | ✅ | ✅ | ✅ |
| `cta_click` a `begin_checkout` | ✅ | ✅ | ✅ |
| spárování dokladu s nákupním procesem na děkovací stránce | ✅ | ✅ | ✅ |
| dynamické stavy platby („čekáme" → „potvrzená") | ✅ | ✅ | ✅ |
| webhook po úhradě, `completed` na první pokus | ✅ | ✅ | ✅ |
| založení klienta, zakázky a workflow | ✅ | ✅ | ✅ |
| štítek a kontakt v Systeme.io | ✅ | ✅ | ✅ |
| doručení zákaznických e-mailů | ✅ 3 | ✅ 4 | ✅ 3 |
| rozvětvení měření (`measurement_status = sent`) | ✅ | ✅ | ✅ |
| ochrana proti duplicitám | ✅ | ✅ | ✅ |
| kontrola částky a měny | ✅ | ✅ | ✅ |
| rozpoznání testovací objednávky (`is_test`) | ✅ | ✅ | ✅ |
| správné přidělení / nepřidělení přístupu do Fit Talíře | ✅ dává | ✅ nedává | ✅ nedává |
| navázání dalšího období bez mezery a překryvu | — | — | ✅ |
| bezpečný úklid testovacích dat | ✅ | ✅ | ✅ |

**Vánoční kuchařka (164538)** má objednávkovou i děkovací stránku ověřenou
na produkci, ale **testovací objednávkou neprošla**. Její měření funguje
stejnou cestou jako u ostatních, prokázané to ale není.

## Co ověřené NENÍ

Tohle je úplný seznam. Žádná z těchto věcí se nesmí považovat za prokázanou:

### 1. Skutečná platba přes Comgate

Všechny testovací doklady se označily za uhrazené **ručně v administraci
SimpleShopu**. Platební brána se ani jednou nespustila, karta se nezadávala,
žádné peníze neproběhly. Chování brány při zaplacení, zamítnutí, 3DS ani
vypršení ověřené není.

### 2. Automatický návrat z platební brány

Děkovací stránky se ve všech testech otevíraly **ručně** vložením adresy
s parametrem `doklad`. Že SimpleShop po skutečné platbě přesměruje na
správnou adresu se správným parametrem, ověřené není — nastavení děkovacích
URL v SimpleShopu je zkontrolované, ale v praxi neproběhlo.

### 3. Doručení ostrých konverzí do GA4 a Meta Ads

Všechny testovací objednávky mají `is_test = true`, takže obě měření
pokaždé skončila na `skipped_test` s **nula pokusy** a prázdným `sent_at`.
To je žádané chování, ale znamená to, že se konverze do GA4 ani do Mety
**nikdy ani nepokusila odejít**.

Ověřené je všechno, co jejímu odeslání předchází: že se událost předá z
administrace na web, že ji web přijme, přiřadí k nákupnímu procesu, ověří
částku a měnu, rozpozná testovací objednávku a správně se zastaví. Poslední
krok — že ostrá konverze doopravdy dorazí do GA4 a do Meta Ads — prokáže až
**jedna skutečná placená objednávka se souhlasem**.

### 4. Praktická obnovitelnost databázové zálohy

Zálohy testovacích dat jsou pořízené, úplné a ověřené **proti produkčnímu
schématu**: každé pole se přetypovalo zpět na řádek své tabulky a porovnalo
otiskem. **Prakticky obnovená ale žádná nebyla.** Projekt běží na Supabase
Free, kde není kam zálohu zkusmo nahrát, a heslo k databázi není k dispozici,
takže `pg_dump` ani Supabase CLI se nedají použít.

Prokázaná je tedy shoda se schématem a s hodnotami, **ne** průchod `INSERT`
přes cizí klíče a kontrolní omezení v okamžiku obnovy. Obnovovací skripty
proto běží v transakci a při jakékoli chybě se celé vrátí zpět.

To je zároveň **jediná skutečná provozní díra celého systému**: administrace
nemá zálohy ani PITR. Dokud projekt zůstane na Free plánu, je pojistkou jen
ruční cílená záloha před každým rizikovým zásahem.

## Co k uzavření bodů 1–3 stačí

Jediná věc: **jedna skutečná placená objednávka** s ostrou kartou, přijatými
cookies a průchodem přes Comgate. Zavře všechny tři najednou — platbu,
automatický návrat i doručení konverze. Zatím zadaná nebyla.

Bod 4 se nezavře testem, ale rozhodnutím o tarifu Supabase.

## Otevřené drobnosti

| Co | Kde | Stav |
| --- | --- | --- |
| Vánoční kuchařka nemá ve formuláři povinné obchodní podmínky | SimpleShop 164538 | na majiteli |
| Vánoční kuchařka neprošla testovací objednávkou | — | nerozhodnuto |
