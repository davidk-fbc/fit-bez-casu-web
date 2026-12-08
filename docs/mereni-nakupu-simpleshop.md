# Spuštění prodeje Vánoční kuchařky: krok za krokem

Pořadí, ve kterém to má smysl dělat. Hodnoty jsou ke zkopírování, ne
příklady.

> **Stav k 4. 12. 2026: spuštěno.** Všechny kroky jsou hotové, proběhly dvě
> ostré objednávky a běží reklamní kampaně. Kroky 1-10 jsou od téhle chvíle
> historie - popisují, jak se to zapínalo a co se u toho opravilo, a jsou tu
> proto, aby šlo dohledat, proč je něco nastavené tak, jak je. **Aktuální
> stav, známá omezení a co kontrolovat po prvních objednávkách z reklam
> najdeš na konci dokumentu** v sekcích *Finální stav*, *Známá omezení* a
> *Kontrola po prvních objednávkách z reklam*.

**Značení cest**

- ✅ = ověřeno (viděl jsem to na obrazovce nebo to prokazatelně odpovídá
  chování systému)
- ⚠️ = **neověřeno** - vychází z dokumentace SimpleShopu, do jeho
  administrace přístup nemám. Kdyby se název položky lišil, hledej podle
  smyslu a dej mi vědět.

**Co běží na produkci:** webhook po uhrazení, děkovací stránka, pojistka
proti předčasnému Purchase, průběžné doplňování atribuce, odložená atribuce,
zpřísněné přihlašování dokladu, denní doprocesování konverzí a tabulky
v Supabase (projekt `usuhuricohbyqpnwtmkq`, veřejně nedostupné).

---

## Krok 1 - zrušit "Vyprodáno / Prodej skončil" ✅ HOTOVO

Příčinou bylo **0 kusů k prodeji**. Opraveno 4. 12. 2026.

✅ **Ověřeno po opravě:** formulář `https://form.simpleshop.cz/LrpNl/buy/`
vykresluje pole objednávky (e-mail, jméno, příjmení, volba platební metody),
dál hlásí "Objednávka (TEST)" a celkem 197,00 Kč. Hlášky "Vyprodáno" ani
"Prodej skončil" tam nejsou. Na produkci se iframe na
`/objednavka/vanocni-kucharka` roztáhl z 408 na **1047 px**, `begin_checkout`
je právě jeden (197 CZK, `vanocni-kucharka`), purchase žádný.

✅ **Zapnuté platební metody** (všechny okamžité, žádný klasický převod s
odloženou platbou): Google Pay, Apple Pay, Online bankovní převod (ihned),
Kartou online. Webhook o úhradě tedy dorazí v řádu sekund a stav `deferred`
bude výjimka.

---

## Krok 2 - interní ID produktu ✅ HOTOVO

**`164538`**

✅ Přečteno přímo z veřejného HTML formuláře, nebylo potřeba do administrace:
řádek položky "Vánoční kuchařka Fit bez času" nese
`data-productids="164538"` a `data-price-CZK="197.00"` na obou polích
`payment[items::0::input::direct::*]`. Klíč formuláře `LrpNl` je něco jiného
a interní ID z něj odvodit nejde.

---

## Krok 3 - API klíč SimpleShopu

✅ **Kde to je** (ověřeno v dokumentaci SimpleShopu,
<https://podpora.redbit.cz/navod/api-ve-vyfakturuj-cz-a-simpleshopu/>):
Nastavení → Propojení s dalšími systémy → **API a webhook**. Doslova:
*"Jako přihlašovací jméno je použit přihlašovací e-mail uživatele. Jako heslo
použijte API klíč."* API je v SimpleShopu dostupné bez omezení tarifu.

**Oprávnění: stačí čtení.** Server posílá do SimpleShopu jen dva GETy a nic
v něm nemění (✅ ověřeno v `lib/purchases/simpleshop-client.ts`):

- `GET /invoice/{id}/` - stav dokladu
- `GET /export/who-bought/product/{id}/?strict=0` - druhé ověření, že doklad
  patří k produktu

✅ Basic auth: **jméno = e-mail účtu**, **heslo = API klíč**.

---

## Krok 4 - osm proměnných do Vercelu

✅ Ověřený postup ve webovém rozhraní (tým **fit-bez-casu**, projekt
**fit-bez-casu-web**):

1. <https://vercel.com/fit-bez-casu/fit-bez-casu-web/settings/environment-variables>
2. **Add Environment Variable**
3. V dialogu: **Type** nech na **Secret** (*"You can't reveal this value
   after saving"*), vyplň **Key** a **Value**, **Environments** nech na
   **Production**.
4. Tlačítkem **+ Add new variable** přidáš další řádek, takže všech osm jde
   uložit najednou jedním **Save**.
5. Zkratka: dialog umí i hromadný vstup - *"or paste .env contents in Key
   input"*. Vlep do pole **Key** celý blok `NÁZEV=hodnota` a Vercel ho sám
   rozdělí.

| Proměnná | Kde vzít hodnotu |
| --- | --- |
| `SIMPLESHOP_API_LOGIN` | e-mail účtu SimpleShopu |
| `SIMPLESHOP_API_KEY` | krok 3 |
| `SIMPLESHOP_PRODUCT_VANOCNI_KUCHARKA_ID` | **`164538`** (jediná, u které můžeš zvolit **Config** místo Secret - není tajná) |
| `SIMPLESHOP_WEBHOOK_TOKEN` | vyrob si ho: `openssl rand -hex 32` |
| `PURCHASE_SUPABASE_SERVICE_ROLE_KEY` | Supabase → projekt `usuhuricohbyqpnwtmkq` → Project Settings → API Keys → `service_role` |
| `GA4_MEASUREMENT_PROTOCOL_API_SECRET` | ✅ už existuje, viz níž |
| `META_CAPI_ACCESS_TOKEN` | ✅ už existuje, viz níž |
| `CRON_SECRET` | vyrob si ho: `openssl rand -hex 32` |

```bash
openssl rand -hex 32
```

**GA4 secret - hotový.** ✅ Vytvořil jsem ho 4. 12. 2026 pod názvem
**`Purchase webhook web.fitbezcasu.cz`**; hodnotu jsem nečetl. Analytics →
**Správce** → *Datové streamy* → stream **Fit bez času** (ID 11361192595) →
**Tajné klíče API Measurement Protocol** → ten řádek → sloupec *Hodnota
tajného klíče*.

**Meta token - taky už existuje, nemusíš dělat nový.** ✅ Serverový GTM
kontejner **Fit bez času – Server** (`GTM-PZJWZJ2D`) má značku **Meta CAPI –
PageView** typu *Facebook Conversion API* a v ní vyplněné pole **API Access
Token** pro dataset 709837008538034. Otevři tu značku, token zkopíruj a vlep
do Vercelu. Nic v GTM přitom neměň a **neukládej** - kontejner má teď
0 neuložených změn a má to tak zůstat.

> Kdybys radši chtěl samostatný token jen pro web, vygeneruj ho v Events
> Manageru: dataset 709837008538034 → **Nastavení** → **Conversions API** →
> *Nastavení přímé integrace* → **Nastavit bez Dataset Quality API** →
> **Vygenerovat přístupový token**. Oba způsoby jsou v pořádku; nový pixel
> ani dataset se nezakládá.
>
> **Nemačkej "Propojit" u "Conversions API s Meta".** To je jiná věc: Meta
> by začala posílat serverové události za nás.

Nakonec redeploy, aby se proměnné promítly. Buď v Deployments →
**Redeploy** u posledního nasazení, nebo:

```bash
npx vercel --prod
```

> Místo ručního vyplňování můžeš pustit `bash scripts/nastav-mereni-nakupu.sh`
> - zeptá se na totéž skrytě, ověří API klíč a ID produktu proti SimpleShopu
> a zapíše to přes Vercel CLI. Vyžaduje `npx vercel login` účtem, který
> vlastní tým fit-bez-casu.

---

## Krok 5 - webhook po uhrazení

⚠️ **Kde to je:** Produkty → Vánoční kuchařka → záložka **Ostatní** →
**"Webhook po uhrazení"**. Musí to být webhook **u produktu**, ne globální:
`{id_product}` dosazuje jen ten produktový.

```
https://web.fitbezcasu.cz/api/webhooks/simpleshop/vanocni-kucharka?token=TVUJ_TOKEN&id={id}&id_product={id_product}
```

Za `token=` patří hodnota `SIMPLESHOP_WEBHOOK_TOKEN` z kroku 4. `{id}` a
`{id_product}` opiš **včetně složených závorek**.

**"Webhook po objednání" nech prázdný.** Objednávka není nákup.

---

## Krok 6 - URL po objednání

⚠️ **Kde to je:** tatáž záložka **Ostatní** → **"URL po objednání"**.

```
https://web.fitbezcasu.cz/dekujeme/vanocni-kucharka?doklad={id}
```

**"URL po uhrazení" nech PRÁZDNOU.** Vlastní stránka v téhle kolonce podle
dokumentace SimpleShopu nahrazuje systémovou stránku se soubory ke stažení -
rozbila by doručení kuchařky.

---

## Krok 7 - co nechat beze změny

- **cena 197 Kč**, obsah produktu a PDF
- **doručení e-mailem** - zůstává na SimpleShopu
- **testovací režim produktu** - zatím ZAPNUTÝ
- **"URL po uhrazení"** prázdná, **"Webhook po objednání"** prázdný
- **globální webhook** v Nastavení → API a webhook - nesahat
- **serverový GTM kontejner** - jen zkopírovat token, nic neukládat
- **platební metody** - neměnit (Google Pay, Apple Pay, Online bankovní
  převod, Kartou online)
- název produktu a texty formuláře

---

## Krok 8 - ověření

1. Otevři
   `https://web.fitbezcasu.cz/api/webhooks/simpleshop/vanocni-kucharka?id=1&id_product=1`
   - dokud proměnné chybí: `503 {"ok":false,"error":"not_configured"}`
   - když jsou nastavené: **`404 {"ok":false}`** (správná odpověď na
     chybějící token a zároveň důkaz, že se konfigurace načetla)
2. `https://form.simpleshop.cz/LrpNl/buy/` v anonymním okně ukazuje pole
   objednávky a "Objednávka (TEST)".
3. Napiš mi a projdeme testovací objednávku.

---

## Co se stane při objednávce

1. `/objednavka/vanocni-kucharka` založí **nákupní proces**: server uloží
   GA4 `client_id` a `session_id`, `_fbp`, `_fbc`, UTM a souhlas a vrátí
   HttpOnly cookie `fbc_checkout`. Odešle se `begin_checkout` /
   `InitiateCheckout`. Co v té chvíli ještě není (u prvního návštěvníka
   zakládají GA4 i pixel cookies až po souhlasu), **se doplní později** -
   prohlížeč snímek posílá znovu, dokud se identifikátory neobjeví, a
   naposledy ve chvíli objednání.
2. Vyplníš objednávku. SimpleShop pošle do stránky zprávu o objednávce -
   **pojistka ji zachytí**, takže žádný Purchase nevznikne (✅ ověřeno v
   prohlížeči na produkci). Zpráva se uloží do `sessionStorage` jako důkaz,
   že objednávka vznikla v tomhle prohlížeči.
3. Zaplatíš. SimpleShop zavolá **webhook po uhrazení**. Server si doklad
   ověří v jejich API a založí konverzi; dokud nezná atribuci, nechá ji ve
   stavu `deferred` - **neodepíše ji**.
4. Vrátíš se na `/dekujeme/vanocni-kucharka?doklad=…`. Stránka pošle ID
   dokladu i důkaz o objednání, server doklad spojí s procesem podle cookie
   a **teprve teď** odešle konverzi.
5. Uvidíš kartu **"Platba je potvrzená"** - jen pokud to o dokladu tvrdí API
   SimpleShopu. Kuchařka přijde e-mailem ze SimpleShopu.
6. V ostrém režimu odejde **GA4 Purchase přes Measurement Protocol** a
   **Meta Purchase přes Conversions API**, obojí 197 CZK, každé právě
   jednou. Testovací doklad (`is_test`) skončí v obou kanálech jako
   `skipped_test` a neodešle se nikam - proměnná
   `PURCHASE_ALLOW_TEST_DISPATCH`, která testovací doklady pouštěla na
   validační endpoint GA4, byla před spuštěním prodeje odstraněna.

---

## Hranice měření, na rovinu

**Čím prokazujeme, že doklad patří tomu prohlížeči.** Cookie sama dokazuje
jen to, že prohlížeč má vlastní nákupní proces - ne že mu patří zrovna
tenhle doklad. Proto musí sedět čtyři věci najednou:

1. **Důkaz o objednání.** Zpráva, kterou SimpleShop pošle do stránky při
   vytvoření objednávky (UUID, částka, měna), uložená v `sessionStorage`.
   Kdo objednávku nevytvořil, tu zprávu neviděl. Spárovat UUID s dokladem na
   serveru nejde - SimpleShop ho v API nevydává.
2. **Doklad musí vzniknout až po založení procesu.** Objednávka starší než
   nákupní proces nemůže být jeho.
3. **Doklad musí projít ověřením v API** - existuje, není storno ani
   opravný, má cenu a měnu produktu, je čerstvý a dosud nepřihlášený
   (unikátní index + `PATCH … document_id=is.null`).
4. **Nejvýš tři pokusy na jeden nákupní proces.** Čtvrtý se SimpleShopu ani
   nezeptá. Bez toho by se čísla dokladů dala zkoušet jedno po druhém.

**Co to nezaručuje:** kdo si vytvoří vlastní objednávku ve stejné chvíli
jako kupující a uhodne napoprvé její číslo dokladu, spoj získá. Zůstane mu
ale jen cizí atribuce jedné konverze - žádná data o objednávce, žádné PDF,
žádný přístup k účtu.

**Cena za to:** kdo se vrátí v jiné záložce nebo z e-mailu (tam
`sessionStorage` není), spoj nevytvoří a konverze se neodešle. Je to
vědomá volba: špatně přiřazená atribuce je horší než žádná.

**Opakování odložených a neúspěšných odeslání.** ✅ Řeší to **cron ve
`vercel.json`**, který jednou denně ve 3:00 volá
`/api/cron/purchase-sweep`. Ten projde konverze, kde aspoň jeden kanál čeká
(`pending`, `sending`, `deferred`, `failed`), znovu ověří platbu a zavolá
tentýž `dispatchConversion` jako obě ostatní cesty - takže platí totéž
"právě jednou". Denně je nejčastější interval, který Vercel na tarifu Hobby
dovolí, a lhůta na atribuci je 48 hodin, takže každou odloženou konverzi
zastihne ještě dvakrát, než jí vyprší. Žádná další placená služba k tomu
není potřeba. Routa je chráněná `CRON_SECRET`; bez něj vrací 503.

**Uzavření po 48 hodinách** dělá tentýž mechanismus: konverze starší než
lhůta, ke které atribuce nedorazila, dostane `skipped_no_attribution` a
nikam se neodešle. Identifikátory ani souhlas se nedomýšlejí.

**Izolace testovacích dat.** GA4 ji prokázat umí: payload jde na
`/debug/mp/collect`, což je **jiná adresa**, ne jiný parametr, a ta nic
nezaznamenává. Meta takovou adresu nemá - `test_event_code` je jen parametr
v požadavku na ostrý dataset a co s ním Meta udělá, je na ní. Proto se
**testovací doklad Metě neposílá vůbec**.

**Formulář ve stavu "Vyprodáno" falešné `begin_checkout` dělá.** ✅ Ověřeno
v prohlížeči i v Meta Events Manageru: za 6. 11. - 3. 12. je tam **20
událostí "Přechod k zaplacení"** a ani jedna objednávka. Událost se pálí při
vykreslení formuláře, ne podle jeho obsahu. Krokem 1 to zmizí.

**Serverové CAPI funguje.** ✅ Za 6. 11. - 3. 12. přišlo do datasetu
`709837008538034` **528 PageView z prohlížeče a 205 přes Conversions API ze
serverového GTM**. Hláška *"Všimli jsme si, že neposíláte události
Conversions API"* je v panelu Deduplikace, kde zároveň stojí *"Data se stále
ještě parsují"* a vedle *"Deduplikace událostí: Není k dispozici"* - je to
nespočítaný report, ne stav doručování. Pro **Nákup** ale platí doslova:
serverový kontejner má jedinou značku, **Meta CAPI – PageView**, takže
Purchase do Mety ze serveru zatím nechodí vůbec. Změní to až náš webhook a
deduplikace se dá změřit až po první ostré objednávce.

---

## Co mi pošli zpátky ✅ VYŘÍZENO

Všech pět bodů (formulář není "Vyprodáno", proměnné uložené a
nasazené, webhook i URL po objednání nastavené včetně
`&id_product={id_product}`, platební metody zapnuté, kontrola vrací `404`)
je odbavených. Zůstává tu jako historie.

---

## Krok 9 - přepnutí do ostrého provozu ✅ HOTOVO (4. 12. 2026)

**Co prokázala testovací objednávka** (doklad 13523743, TEST00002, 197 CZK,
`is_test=true`):

- webhook po uhrazení přijat (`accepted`), platba ověřena přes API
  SimpleShopu, doklad prošel kontrolou exportu "Kdo koupil" pro produkt
  `164538` - tím je interní ID produktu potvrzené i z druhé strany;
- konverze nejdřív `deferred`, po návratu na děkovací stránku spojená
  s nákupním procesem (`atribuce=true`) a odeslaná jako `ga4=test_validated`
  a `meta=skipped_test`;
- právě jeden řádek v `conversion_events`, opakovaný webhook vrátil
  `{"ok":true,"repeat":true}` a nic nezměnil.

**Pozor na TEST režim:** SimpleShop i v TEST režimu přesměrovává na *ostrou*
platební bránu Comgate. Testovací objednávku proto nechej nezaplacenou
a označ ji jako uhrazenou ručně v administraci. Ruční označení webhook
spustí, ale prohlížeč na "URL po objednání" nevrátí - návrat je potřeba
otevřít ručně s ID dokladu.

**Oprava `_fbp`.** Meta dnes zapisuje pětidílnou cookie
`fb.<index>.<čas>.<číslo>.<přívěsek>`; validace připouštěla jen čtyři části,
takže se `_fbp` zahazovalo. Po nasazení se na produkci uložila skutečná
hodnota z prohlížeče beze změny (38 znaků, 5 částí) - ověřeno proti cookie
v prohlížeči. Identifikátor se ukládá celý, nebo vůbec: nikdy se nezkracuje.
`_fbc` zatím živě ověřené není, protože návštěva nepřišla z reklamy a click
ID si nevymýšlíme; krytí mají regresní testy PURCHASE 58 a 59.

**Odstraněno `PURCHASE_ALLOW_TEST_DISPATCH`.** Dokud byla nastavená na `1`,
testovací doklady posílaly GA4 na validační endpoint. Bez ní končí testovací
doklad v obou kanálech jako `skipped_test`. Ostré objednávky se jí nikdy
netýkaly.

**Co zkontrolujeme na první ostré objednávce** (validace GA4 payloadu sama
nic nedokazuje) - ✅ vyhodnoceno v kroku 10 níž:

1. platba přes Comgate a přijetí webhooku,
2. ověření úhrady v API SimpleShopu,
3. propojení atribuce a souhlasů,
4. GA4 Purchase 197 CZK a Meta CAPI Purchase 197 CZK,
5. předání dostupných `_fbp` a `_fbc`,
6. právě jedna konverze v každém systému,
7. děkovací stránka, doručovací e-mail a PDF verze 06.

---

## Krok 10 - dvě ostré objednávky a oprava sběru atribuce ✅ HOTOVO (4. 12. 2026)

Sedm bodů z kroku 9 je odbavených. Tady je, co se při nich skutečně stalo -
včetně vady, kterou odhalily, a opravy, která je na produkci.

**První ostrá objednávka** - doklad `13525135`, transakce `420260023`,
197 CZK, `is_test=false`:

- webhook po uhrazení přijat 13:09:04 UTC, platba ověřena v API SimpleShopu,
  právě jeden řádek v `conversion_events`, žádná duplicita;
- **atribuce se nepropojila** (`no_checkout_linked`), oba kanály zůstaly
  `deferred`, nula pokusů o přihlášení dokladu. Děkovací stránka byla
  zavřená, takže propojovací požadavek nikdy neodešel. Při pozdějším
  otevření už POST na server dorazil (HTTP 200), ale skončil v rané
  zamítací větvi ještě před zápisem - podle všeho `no_order_proof`:
  `sessionStorage` zmizel se zavřenou záložkou a důkaz o objednání nebyl
  čím doložit;
- lhůta na atribuci jí vyprší v **sobotu 6. 12. 13:09 UTC** (14:09 u nás);
  do té doby ji denní cron ještě dvakrát zkusí, pak ji uzavře jako
  `skipped_no_attribution` a nikam ji neodešle. Ručně se nepropojovala -
  vymyšlená atribuce není měření.

**Druhá ostrá objednávka** - doklad `13525438`, transakce `420260024`,
197 CZK: celý řetězec proběhl sám. Comgate vrátila prohlížeč na děkovací
stránku, ta doklad propojila 14:33:07, webhook dorazil 14:34:03 už s
`attributionLinked: true`.

- **Meta CAPI Purchase odeslán** 13:34:08 UTC, HTTP 200, a v Events
  Manageru skutečně je: *Nákup | Conversions API | 1*. Z prohlížeče žádný
  Nákup nepřišel, takže **žádná duplicita** - pojistka drží i v ostrém
  provozu.
- **GA4 Purchase se neodeslal**: `no_ga_client_id`.
- **Kvalita párování událostí 0,0/10** - konverze odešla bez `fbp` i bez
  `fbc`.

**Příčina a oprava** (commity `a554a94`, `5ff647d`, `266a4d5`). Snímek
atribuce se pořizoval jednorázově 1,5 s po rozhodnutí o souhlasu. U
vracející se návštěvnice to vyšlo, u **nové ne**: GA4 i pixel se po
`consent update` teprve stahují a své cookies zakládají o několik vteřin
později, takže u procesu nezůstalo vůbec nic. Co se změnilo:

1. **Průběžné doplňování.** Prohlížeč pořizuje snímek opakovaně (každých
   400 ms, nejdéle 30 s) a na server jde jen tehdy, když se opravdu něco
   změnilo. Server podle cookie pozná tentýž nákupní proces a jen ho doplní:
   `PATCH … document_id=is.null` - proces, který už má doklad, se nikdy
   nemění, platná hodnota se nepřepisuje a nový proces nevzniká. Odvolaný
   souhlas naopak příslušné identifikátory smaže.
2. **Poslední snímek při objednání.** Pojistka teď zprávu od SimpleShopu
   nejen zastaví, ale ještě předtím ji přepošle jako vlastní událost
   `fbc:simpleshop-order`; na ni se pošle poslední stav atribuce přes
   `navigator.sendBeacon`, který prohlížeč dokončí i po odchodu na platební
   bránu. Blokace předčasného Purchase zůstala.
3. **Atribuce reklam.** `fbclid` a UTM z **vstupní** prodejní stránky
   dojdou až do objednávky - na `/objednavka/…` už v adrese nejsou. UTM se
   drží v `sessionStorage` (jestli tam smí být už před rozhodnutím o
   souhlasu, je otevřený bod); `fbclid` je identifikátor prokliku, a ten se
   **do úložiště zapisuje teprve po marketingovém souhlasu** (viz "Souhlas
   a click ID" níž). Nic se nedoplňuje: chybějící click ID zůstane prázdné.
4. **Oprava `ga_session_id`.** Živá cookie `_ga_FL220KZZ8C` má dnes tvar
   `GS2.1.s<session_id>$o1$g0$t…`, parser uměl jen starší `GS1.1.<id>.<počet>`
   - `ga_session_id` se tak neuložilo **ani jednou za celou dobu**. Konverze
   se sice odešle i bez něj, ale GA4 ji nepřipíše ke stejné návštěvě, a
   přitom právě podle toho se pozná, která kampaň prodala.

**Důkaz z produkce.** Na čistém prohlížeči (vlastní cookie jar nasazovacího
hostname) vznikl proces `0659ab16…` ve 14:08:39 se souhlasy `false` a všemi
identifikátory `NULL`; **tentýž** proces se ve 14:09:35 doplnil o
`ga_client_id`, `ga_session_id`, IP, user agent, oba souhlasy `true` a UTM
přenesené z prodejní stránky. Jeden řádek, žádný druhý proces. Na ostré
doméně se proces `ce1c9362…` doplnil o `ga_session_id`, zatímco starší
`ga_client_id` a `_fbp` (38 znaků, 5 částí) zůstaly nedotčené. Proces druhé
objednávky se nezměnil. Testů prochází 323, `tsc` i `eslint` čisté.

---

## Finální stav

- **Nasazeno:** poslední změna měření je commit `266a4d5`, nasazený na
  produkci (pozdější commity už mění jen dokumentaci).
- **Prodej je spuštěný**, TEST režim v SimpleShopu vypnutý, reklamní
  kampaně běží.
- **Ostrý provoz obou kanálů:** GA4 Purchase přes Measurement Protocol a
  Meta Purchase přes Conversions API, 197 CZK, každá právě jednou.
  `PURCHASE_ALLOW_TEST_DISPATCH` je odstraněná, testovací doklad končí v
  obou kanálech jako `skipped_test`.
- **Ověřeno na ostrých datech:** webhook, ověření platby v API SimpleShopu,
  propojení atribuce, Meta CAPI Purchase přijatý v Events Manageru, žádná
  duplicita, průběžné doplňování identifikátorů.
- **Neověřeno na ostrých datech:** GA4 Purchase (první objednávka skončila
  bez atribuce, druhá bez `client_id` - obojí před opravou), `_fbc` z
  reklamního prokliku, kvalita párování nad 0,0 a deduplikace.
- **Dvě první objednávky zůstávají beze změny**, ručně se nepropojovaly ani
  neupravovaly.

---

## Známá omezení

Žádné z nich není rozbité měření - jsou to vědomé volby nebo hranice cizích
systémů. Dobré je o nich vědět, až budou čísla nesedět.

1. **Návrat v jiné záložce nebo z e-mailu konverzi neodešle.** Důkaz o
   objednání je v `sessionStorage`, takže se zavřenou záložkou zmizí. Přesně
   to se stalo první ostré objednávce. Špatně přiřazená atribuce je horší
   než žádná.
2. **Konverze bez souhlasu neodejde.** Kdo odmítne analytiku, nebude v GA4;
   kdo odmítne marketing, nebude v Metě. Souhlas se dodatečně nedomýšlí jen
   proto, že kupující zaplatila. V GA4 a Metě tedy bude **vždy méně nákupů
   než ve SimpleShopu** a je to správně.
3. **Lhůta na atribuci je 48 hodin**, cron na tarifu Hobby běží jednou
   denně ve 3:00 UTC. Odloženou konverzi tedy zastihne dvakrát, než jí
   vyprší. Measurement Protocol navíc události starší než 72 hodin
   odmítá - lhůta je kvůli tomu kratší, ne naopak.
4. **`_fbc` není živě ověřené.** Click ID si nevymýšlíme, takže ho poprvé
   uvidíme až na objednávce ze skutečné reklamy. Kryjí ho regresní testy
   (PURCHASE 58, 59, 64).
5. **`fbclid` a UTM přežijí jen v rámci jedné návštěvy** (`sessionStorage`).
   Kdo přijde z reklamy, zavře prohlížeč a koupí za dva dny, bude veden jako
   přímá návštěva. `fbclid` navíc nepřežije tvrdé načtení stránky, dokud
   není udělený marketingový souhlas - do té doby je jen v paměti stránky.
6. **Kvalita párování událostí bude nízká.** Serverová konverze nese
   `fbp`, `fbc`, IP a user agent, ale **žádný e-mail ani telefon** - ty
   zná jen SimpleShop a do měření je neposíláme. Druhá objednávka dostala
   0,0/10, protože šla i bez `fbp`; po opravě to má být lepší, ale
   vysoká čísla nečekej.
7. **Deduplikace se dá změřit až na více objednávkách.** Panel v Metě je
   zatím "Není k dispozici" a hláška o neposílání CAPI je nespočítaný
   report, ne stav doručování.
8. **TEST režim SimpleShopu přesměrovává na ostrou platební bránu.**
   Testovací objednávku je potřeba nechat nezaplacenou a označit ručně;
   webhook se spustí, ale návrat na děkovací stránku je nutné otevřít ručně.
9. **Nasazovací hostname `*.vercel.app` nemá pixel Mety** (GTM ho váže na
   ostrou doménu), takže `_fbp` se na něm testovat nedá - zato má vlastní
   cookie jar, což je jediný způsob, jak si zahrát na úplně nového
   návštěvníka bez mazání vlastních cookies.
10. **Produkci nemá smysl obcházet `curl`em.** Opakované požadavky spustí
    ochranu Vercelu a vrátí 403 se stránkou "Security Checkpoint" - a
    kontrola pak tiše lže. Stav se čte v dashboardu, obsah v prohlížeči.
11. **Spoj dokladu s procesem není neprolomitelný.** Kdo vytvoří vlastní
    objednávku ve stejné chvíli a uhodne napoprvé číslo cizího dokladu,
    získá cizí atribuci jedné konverze - a nic víc: žádná data o objednávce,
    žádné PDF, žádný přístup k účtu. Víc než tři pokusy na proces systém
    nedovolí.

---

## Kontrola po prvních objednávkách z reklam

Až přijdou první objednávky ze spuštěných kampaní, projdeme tohle. Nic z
toho nevyžaduje placenou testovací objednávku.

1. **GA4 Purchase** - 197 CZK, dorazil do GA4, ne jen odeslán.
2. **Meta CAPI Purchase** - 197 CZK, přijatý v Events Manageru.
3. **GA4 `client_id` a `session_id`** - uložené v `checkout_attribution`
   a předané v konverzi; `session_id` je ta nová část, která dřív chyběla.
4. **Meta `fbp` a `fbc`** - uložené a předané; `fbc` poprvé ze skutečného
   prokliku.
5. **UTM parametry** - přenesené z vstupní prodejní stránky až do procesu,
   tedy že objednávka z reklamy nevypadá jako přímá návštěva.
6. **Kvalita párování událostí** - jestli se zvedla nad 0,0/10.
7. **Deduplikace** - že na jednu objednávku je v každém systému právě jedna
   konverze a že z prohlížeče nechodí druhý Purchase.
8. **Porovnání se SimpleShopem** - kolik objednávek je v administraci, kolik
   v GA4 a kolik v Metě, a jestli rozdíl vysvětlují omezení výš (odmítnutý
   souhlas, návrat v jiné záložce), ne chyba.

## Diagnostika nepovedeného spoje (8. 12. 2026)

Ze sedmi skutečných objednávek 4. až 7. 12. se tři nespojily s nákupním
procesem a konverze se u nich neodeslala. Proč, se nedalo zjistit: obsluha
`/api/checkout-attribution/order` zapisovala do `webhook_deliveries` až ten
pokus, který prošel všemi vstupními kontrolami. Když spoj odpadl dřív -
chyběla cookie, chyběl důkaz o objednání ze `sessionStorage` - nezůstal po
něm žádný řádek. "Kupující se nevrátila" a "vrátila se, ale přišla o
sessionStorage" tak vypadaly úplně stejně: nijak.

Od teď má každé odmítnutí vlastní řádek s `event = 'link_rejected'`,
`outcome = 'rejected'` a důvodem v `detail`: `no_checkout`, `bad_body`,
`no_document_id`, `unknown_checkout`, `unknown_product`,
`checkout_already_linked`, `no_order_proof`, `too_many_attempts`,
`unknown_document`, `document_not_an_order`, `document_mismatch`,
`document_too_old`, `document_predates_checkout`, `link_conflict`.

Vlastní `event` je tam schválně: strop na zkoušení čísel dokladů počítá
řádky s `event = 'link'`. Kdyby se do nich připočítala i odmítnutí,
vyčerpala by si kupující pokusy dřív, než vůbec nějaký udělá.

Do logu jde důvod, číslo dokladu (když nějaké přišlo) a **otisk** ID
nákupního procesu, ne jeho hodnota. Spárovat řádek s procesem jde přes
tentýž otisk:

```sql
select w.detail, w.document_id, a.checkout_id, a.utm_medium
from webhook_deliveries w
left join checkout_attribution a
  on encode(sha256(a.checkout_id::bytea), 'hex') = w.correlation_id
where w.event = 'link_rejected'
order by w.received_at desc;
```

Hlídají to testy PURCHASE 68 (každá větev nechá právě jeden řádek, a nikdy
v něm není cookie, e-mail ani adresa) a PURCHASE 69 (strop se tím nesnižuje).

## Spoj podle UUID objednávky (8. 12. 2026)

Do teď stálo spojení dokladu s nákupním procesem na tom, že se kupující
vrátí na děkovací stránku a že jí cestou přežije `sessionStorage`. Ze
sedmi skutečných objednávek 4. až 7. 12. to u tří neklaplo a konverze se
neodeslala. Teď se spojuje na serveru a prohlížeč u toho být nemusí.

### Jak to jde za sebou

1. Kupující odešle formulář. SimpleShop pošle do stránky zprávu
   `SimpleShop-purchase` se svým UUID objednávky.
2. Pojistka ji jako dosud zablokuje (předčasný Purchase se neodesílá) a
   přepošle údaje dál jako `detail` vlastní události i do `sessionStorage`.
3. Komponenta atribuce je přibalí k poslednímu snímku a pošle `sendBeacon`
   na `/api/checkout-attribution`.
4. Server uloží UUID k nákupnímu procesu z cookie.
5. Kupující zaplatí a může prohlížeč hned zavřít.
6. Dorazí webhook po uhrazení. Server si doklad ověří v API SimpleShopu.
7. V odpovědi najde totéž UUID a podle něj doklad spojí s procesem.
8. Při odpovídajících souhlasech odejde GA4 a Meta CAPI Purchase.

### Odkud se UUID v dokladu bere

Z pole **`X_vfjcssoid`**. V jejich OpenAPI dokumentaci není; dokumentovaná
pole UUID nenesou (`order_number` je u všech našich dokladů prázdné a v
exportu Kdo koupil takový sloupec není). Shodu jsem ověřil serverově na
pěti skutečných dokladech (13525438, 13529449, 13530091, 13533338,
13540172): hodnota se znak po znaku rovnala tomu, co předtím přišlo do
prohlížeče jako `transaction_id`, a měla 36 znaků.

Protože je to nedokumentované pole, všechno kolem něj je psané tak, aby
jeho zmizení nic nerozbilo. Když UUID chybí, nestane se nic a konverze se
spojí po staru přes návratovou stránku. Parser má navíc zálohu v adrese
`url_simpleshop_order_status`, kdyby se UUID objevilo jen tam.

### Co to nedělá

Nic se nedohaduje podle času, částky, produktu ani pořadového čísla
dokladu. Spoj vznikne jedině při shodě celého UUID. Souhlasy se tím
neobcházejí: o odeslání rozhoduje dál to, co je zaznamenané v procesu.
Konverze pořád vzniká výhradně z webhooku po uhrazení, nikdy z objednání.

### Čím je to kryté

- Tvar UUID se ověřuje, ukládá se celé, nebo vůbec.
- Částka a měna musí sedět na pravidlo produktu.
- Zapisuje se jen k existujícímu procesu, který ještě nemá doklad.
- První uložené UUID se nepřepíše (`simpleshop_order_uuid=is.null` ve
  filtru dotazu, takže rozhoduje databáze).
- Unikátní index `checkout_attribution_order_uuid_key` brání tomu, aby si
  jednu objednávku nárokovaly dva procesy. I bez něj je chování bezpečné:
  při dvou shodách se nespojí nic.
- Strop pět pokusů na proces za 24 hodin.
- Opakovaný webhook nespojuje znovu a neodesílá druhou konverzi.
- Doprocesování zkusí spoj znovu, kdyby webhook dorazil dřív než UUID.
- Diagnostika: `event = 'order_uuid'` (`stored`, `kept_first`,
  `already_stored`, `conflict`, `bad_uuid`, `order_mismatch`,
  `too_many_attempts`, `not_applied`) a `event = 'link_by_uuid'`, kde se
  zapisuje **každý** výsledek včetně `no_uuid` a `already_linked` -
  jinak by se nepoznalo, jestli doklad přišel bez UUID, nebo jestli
  spoj stihla dřív návratová stránka. `detail` nese `uuid_present`,
  nebo `uuid_missing`; samo UUID se do logu nezapisuje.

Hlídají to testy PURCHASE 70 až 79.

### Co atribuci pořád ztratí

- Kupující odmítne příslušný souhlas. Je to správně a nemění se to.
- Prohlížeč neodešle beacon (zakázané skripty, výpadek sítě v tu vteřinu)
  a kupující se zároveň nevrátí na děkovací stránku.
- SimpleShop přestane `X_vfjcssoid` vydávat.
- Kupující si otevře formulář v jednom prohlížeči a zaplatí v jiném, aniž
  by beacon prošel.

## Kontrola zaplacené objednávky (8. 12. 2026)

Jeden dotaz, který o posledních třech dokladech řekne všechno, co jde o
měření zjistit z databáze. Spouští se v SQL editoru Supabase, jen čte.
Osobní údaje nevybírá - žádný e-mail, IP ani user agent.

```sql
select string_agg(line, E'\n' order by ord desc) as kontrola from (
  select c.created_at as ord,
    'doklad ' || c.document_id
    || ' | zapl ' || coalesce(to_char(c.paid_at, 'DD.MM'), '-')
    || ' | webhook ' || to_char(c.created_at, 'DD.MM HH24:MI:SS')
    || ' | ' || c.value::text || c.currency
    || ' | tx ' || coalesce(c.transaction_id, '-')
    || ' | test ' || c.is_test::text
    || ' | proces ' || (case when c.attribution_checkout_id is null then 'NENI' else 'ano' end)
    || ' | uuid ' || (case when a.simpleshop_order_uuid is null then 'NE' else 'ano' end)
    || ' | spojeno ' || coalesce(to_char(a.document_linked_at, 'DD.MM HH24:MI:SS'), '-')
    || ' | cesta ' || coalesce((select string_agg(w.outcome || '-' || coalesce(w.detail, 'x'), '+' order by w.received_at)
         from webhook_deliveries w where w.document_id = c.document_id and w.event = 'link_by_uuid'), 'bez zapisu')
    || ' | dekovaci ' || (select count(*)::text from webhook_deliveries w where w.document_id = c.document_id and w.event = 'link')
    || ' | webhook log ' || coalesce((select string_agg(to_char(w.received_at, 'HH24:MI:SS') || '-' || w.outcome, '+' order by w.received_at)
         from webhook_deliveries w where w.document_id = c.document_id and w.event = 'paid'), 'chybi')
    || ' | souhlas a' || coalesce(a.consent_analytics::text, '?') || '-m' || coalesce(a.consent_marketing::text, '?')
    || ' | utm ' || coalesce(a.utm_source, '-') || '.' || coalesce(a.utm_medium, '-') || '.' || coalesce(a.utm_campaign, '-')
    || ' | ' || (case when a.ga_client_id is null then 'ga0' else 'ga1' end)
              || (case when a.fbp is null then ' fbp0' else ' fbp1' end)
              || (case when a.fbc is null then ' fbc0' else ' fbc1' end)
    || ' | ga4 ' || c.ga4_status || coalesce(' +' || extract(epoch from (c.ga4_sent_at - c.created_at))::int::text || 's', '')
    || ' | meta ' || c.meta_status || coalesce(' +' || extract(epoch from (c.meta_sent_at - c.created_at))::int::text || 's', '')
    || ' | dupl ' || (select count(*)::text from conversion_events d where d.transaction_id = c.transaction_id)
    as line
  from conversion_events c
  left join checkout_attribution a on a.checkout_id = c.attribution_checkout_id
  order by c.created_at desc
  limit 3
) q;
```

### Jak se čte `cesta`

| Co je v logu | Co to znamená |
| --- | --- |
| `linked-uuid_present` | Spojil server podle UUID. Prohlížeč u toho být nemusel. |
| `already_linked-uuid_present` + `dekovaci` > 0 | Stihla to dřív návratová stránka. |
| `already_linked-…` bez `dekovaci` | Spojilo předchozí doručení webhooku nebo doprocesování. |
| `no_uuid-uuid_missing` | Doklad `X_vfjcssoid` nenesl. Tohle je ta porucha, na kterou se čeká. |
| `no_candidate-uuid_present` | UUID přišlo, ale žádný proces si ho nenárokoval - neprošel beacon. |
| `bez zapisu` | Doklad je starší než tahle diagnostika (před 8. 12. 2026). |

`webhook log` je přijetí webhooku: čas a `accepted` u prvního doručení,
`repeat` u dalších, `rejected:<důvod>` u neověřeného dokladu. `dupl`
hlídá dvě konverze na jedno číslo dokladu; z prohlížeče druhý purchase
vzniknout nemůže, protože pojistka zprávu SimpleShopu zahazuje.

### Co z databáze zjistit nejde

`paid_at` je jen datum. SimpleShop v dokladu vydává `date_paid` bez času,
takže "čas od úhrady" se měří od **přijetí webhooku**, ne od zaplacení;
rozdíl mezi tím, kdy kupující zaplatila a kdy webhook dorazil, databáze
nezná. Z vlastního webhooku je v logu `event = 'paid'`.

## Souhlas a click ID (8. 12. 2026)

`fbclid` je identifikátor reklamního prokliku. Zásady cookies na
`fittalir.fitbezcasu.cz/zasady-cookies` v čl. 2 výslovně počítají i s
místním úložištěm prohlížeče a v čl. 3.4 říkají, že marketingové
technologie se používají jen po předchozím souhlasu. Do 8. 12. 2026 se
ale `fbclid` do `sessionStorage` zapisoval hned při prvním načtení
stránky, tedy ještě před rozhodnutím o souhlasu. Na server se nikdy
nedostal, ale v úložišti ležel.

Navíc tam po odmítnutí souhlasu mohl zůstat: mazání viselo jen na změně
souhlasu (`[marketing, status]`), takže nový proklik z reklamy ve stejné
kartě se uložil a nic ho pak neodklidilo.

### Jak to funguje teď

`fbclid` se do rozhodnutí o souhlasu drží **jen v paměti stránky**
(modulová proměnná v `lib/purchases/landing-params.ts`). Do
`sessionStorage` se zapíše teprve tehdy, když je marketingový souhlas
udělený. Efekt v `components/analytics/landing-params.tsx` visí na adrese
i na stavu souhlasu, takže se spustí při každém přechodu i při každé
změně rozhodnutí.

| Situace | Co se stane |
| --- | --- |
| První návštěva, lišta neodkliknutá | Click ID jen v paměti. V úložišti nic. |
| Souhlas udělen | Click ID se z paměti uloží a smí se použít. |
| Souhlas odmítnut | Zmizí z paměti i z úložiště, včetně hodnot od starších verzí webu. |
| Nový proklik z reklamy po odmítnutí | Neuloží se a nezůstane ani v paměti. |
| Odvolání uděleného souhlasu | Zmizí z paměti i z úložiště. |
| Přechod mezi stránkami | Paměť modulu to přežije, stav se přepočítá. |
| Tvrdé načtení stránky | Bez souhlasu je click ID ztracené. Se souhlasem je v úložišti a přežije. |

UTM se ukládají dál i před rozhodnutím o souhlasu. Jestli je to tak v
pořádku, je otevřený bod - viz "Otevřené body" na konci.

### Dočasné držení v paměti

Před rozhodnutím je `fbclid` jen v paměti běžící stránky. To není ukládání
do koncového zařízení ve smyslu § 89(3) ZEK - nic se nezapisuje a s
odchodem ze stránky to zmizí. Jde o zpracování osobního údaje podle GDPR,
ale jeho jediným účelem je umožnit, aby se souhlas dal splnit: bez toho by
byl souhlas udělený o dvě stránky dál bezcenný, protože `fbclid` je v
adrese jen na vstupu. Je to stejný princip, na kterém stojí Google Consent
Mode - měřicí signály čekají v paměti, dokud se nerozhodne.

Podmínky, za kterých to platí, a které kód dodržuje: hodnota se nikam
nezapisuje, nikam se neodesílá, s odmítnutím se zahodí a po odmítnutí se
už neobnovuje.

Hlídají to testy PURCHASE 80 až 82.

### Co z toho plyne pro atribuci

Kdo odklikne lištu až po tvrdém načtení další stránky nebo v nové kartě,
přijde o click ID. Je to vědomá volba: správně respektovaný souhlas je
přednější než maximální atribuce. Zásady cookies se kvůli tomu měnit
nemusí - chování teď odpovídá tomu, co je v nich napsané.

## Automatické upozornění na poruchu měření (8. 12. 2026)

Spoj dokladu s nákupním procesem stojí na nedokumentovaném poli
`X_vfjcssoid`. Když ho SimpleShop přestane vracet, nic nespadne - atribuce
se vrátí k návratové stránce a kvalita měření tiše klesne. Proto denní
kontrola v `lib/purchases/health.ts`, kterou na konci spouští **už
existující cron** `purchase-sweep` (3:00 UTC). Žádný nový cron, žádná nová
služba.

### Co se hlásí

| Porucha | Podmínka |
| --- | --- |
| `uuid_missing` | Dva a více dokladů bez `X_vfjcssoid`, **žádný** spojený serverově, a zároveň z formuláře prokazatelně odcházely objednávky. |
| `link_missing` | Dva a více dokladů neslo UUID, ale žádný proces si ho nenárokoval (neprochází beacon). |
| `link_inconsistent` | Nesouhlasil produkt nebo došlo ke kolizi. Nemá se stávat vůbec. |
| `dispatch_failed` | Technicky selhalo odeslání konverze (`failed`), i bez nových objednávek. |

### Co se záměrně nehlásí

- **Žádné objednávky.** Nula dokladů není porucha měření.
- **Odmítnutý souhlas.** `skipped_no_consent` je správné chování.
- **Jeden doklad bez UUID mezi spojenými.** Takhle vypadá faktura
  vystavená ručně v administraci SimpleShopu - UUID objednávky nemá a
  nikdy mít nebude. Proto ta podmínka "žádný spojený".
- **Testovací záznamy.** Vyřazují se podle `is_test`.
- **Neověřené webhooky.** Cizí dotaz na endpoint není porucha měření.

### Čím je to kryté

- Kontrola běží **až po** odeslání konverzí a `checkPurchaseHealth` nikdy
  nevyhodí výjimku. Zpracování objednávek na ní nezávisí.
- Nejvýš jeden souhrnný e-mail za běh, tedy jeden denně.
- Tatáž sestava poruch se neposílá dřív než za 7 dní
  (`ALERT_REPEAT_MS`). Podpis poruchy je v `detail` řádku `event='alert'`.
- Okno je 48 hodin, aby "opakovaně" mělo smysl i při několika
  objednávkách denně.
- E-mail nese jen počty a názvy poruch. Žádná čísla dokladů, žádné
  e-maily, žádná UUID.
- Bez konfigurace se nic neposílá a zapíše se `alert/not_configured`.

Hlídají to testy PURCHASE 83 až 87.

### Co je potřeba nastavit

Dvě produkční proměnné ve Vercelu. Dokud nejsou obě, upozornění spí a
kontrola jen zapisuje do logu:

| Proměnná | Co do ní patří |
| --- | --- |
| `PURCHASE_ALERT_EMAIL` | Adresa, kam má upozornění chodit. Jakákoli. |
| `PURCHASE_ALERT_SENDER` | Adresa, ze které Brevo smí odesílat (ověřený odesílatel nebo ověřená doména). |

`BREVO_API_KEY` už v produkci je - používají ho kuchařky zdarma.

Jestli e-mail opravdu odešel, je vidět v logu:

```sql
select received_at, outcome, detail
from webhook_deliveries
where event = 'alert'
order by received_at desc
limit 10;
```

`sent` znamená odeslané, `failed` nejčastěji neověřeného odesílatele,
`suppressed` tutéž poruchu do týdne, `not_configured` chybějící proměnné.

## Konečný stav technické etapy (8. 12. 2026)

Co měření dnes umí:

1. Konverze vzniká výhradně z webhooku "po uhrazení" a z dokladu
   ověřeného v API SimpleShopu. Nikdy z objednání, nikdy z prohlížeče.
2. Doklad se s nákupním procesem spojuje **serverově** podle UUID
   objednávky. Návrat kupující na děkovací stránku už není potřeba -
   zůstává jako záloha.
3. GA4 i Meta CAPI dostanou purchase nejvýš jednou, každý kanál zvlášť,
   jen při odpovídajícím souhlasu.
4. Odložené konverze dobírá denní cron, dokud nevyprší 48hodinová lhůta.
5. Marketingové identifikátory se neukládají nikam - ani do paměti
   trvale - dokud není marketingový souhlas.
6. Každý výsledek spoje je v logu, takže se dá po objednávce zpětně
   zjistit, kudy šla.
7. Poruchy měření hlásí denní kontrola e-mailem.

### Co zbývá

- **Ověřit první tři skutečné zaplacené objednávky** kontrolním dotazem
  výš. Do té doby je serverový spoj ověřený jen testy, ne provozem.
- **Posoudit ukládání UTM do úložiště prohlížeče před souhlasem** - viz
  "Otevřené body" na konci. Do rozhodnutí se kód nemění.

### Obě cesty e-mailu ověřené (8. 12. 2026)

Brevo mělo na účtu zapnutou kontrolu autorizovaných IP adres a odpovídalo
**401** i na prosté čtení účtu: "We have detected you are using an
unrecognised IP address". Funkce na Vercelu nemá stálou adresu - dvě
volání během dvou minut přišla z `3.84.47.178` a `98.82.200.67` - takže
whitelist jednotlivých adres nikam nevedl. Vlastník účtu kontrolu vypnul.

Ověřeno proti produkci dočasnou routou `api/diagnostics/brevo-check`,
která je od té doby smazaná:

| Co | Jak to dopadlo |
| --- | --- |
| Platnost klíče | `GET /v3/account` → 200 |
| Upozornění na poruchu měření | odesláno a **doručeno** 23:49:15 |
| Kuchařka zdarma, celý řetězec | veřejná routa `/api/lead-magnets/subscribe` → `{"ok":true}`, **doručeno** 23:50:04 |
| Šablony kuchařek | všechny čtyři 200, aktivní, každá s **jiným** PDF |
| Odkazy na PDF | všechny čtyři 200 ze serveru, tedy bez přihlášení k Google |

Doručení není totéž co přijetí. Obě dnešní zprávy mají v Brevo událost
`delivered`, ne jen úspěšnou odpověď API - přijal je až server příjemce.

Kuchařka šla na adresu z `PURCHASE_ALERT_EMAIL` se štítkem `+test-quick-meals`,
aby test nepřepsal případný skutečný kontakt téže adresy. **V Brevo i
v Systeme.io po něm zůstal testovací kontakt**, který je možné smazat.

### Co o kuchařkách zdarma nevíme (8. 12. 2026)

Za 90 dní Brevo přijalo **29 požadavků a doručilo 29**. Nula tvrdých
i měkkých odmítnutí, nula blokací, nula chyb. Komu se tedy požadavek
dostal až k Brevo, ta kuchařku dostala.

Otevřená je druhá strana: **požadavky, které se k Brevo nedostaly vůbec.**
Když kontrola IP požadavek odmítla, selhalo hned první volání
(`upsertContact`), takže v Brevo nevznikl ani kontakt. Takový pokus
nenechá stopu ani tam, ani u nás:

- Do 8. 12. 2026 `lib/lead-magnets/*` neukládalo nic. Selhání skončilo
  jako `console.error("lead_magnet_delivery_failed")` ve Vercelu, a Hobby
  plán drží běhové logy krátce. **Od té doby se zapisuje** - viz
  "Diagnostika doručování kuchařek zdarma" níž. Zpětně to ale nic
  nedoplní.
- GA4 to taky nezachrání. Web sice posílá `lead_magnet_submit`
  i `lead_magnet_success`, ale **jen když je udělený analytický souhlas**
  (`LeadMagnetSignupProvider`), a mezi 1. 9. a 7. 12. 2026 není v GA4 ani
  jedna taková událost, přestože Brevo v té době 29 kuchařek odeslalo.
  Ten čítač je tedy jako důkaz nepoužitelný.

Co se o tom dá zjistit, leží v účtu Brevo: o každé neznámé adrese posílá
vlastníkovi e-mail s odkazem na povolení. Data těch e-mailů ohraničí, kdy
se blokovalo.

**Kupující se o tom aspoň dozvěděla.** Formulář při chybě nepředstírá
úspěch - zobrazí "PDF se teď nepodařilo odeslat. Zkus to prosím znovu."
a zůstane otevřený, takže šlo zkusit to znovu.

Dvě poznámky k provozu, ať se čísla nečtou špatně. Objem poklesl sám od
sebe: 24 kuchařek mezi 9. 9. a 9. 10., jedna do 24. 10., v listopadu
žádná, dvě 5. 12. Ty dvě z 5. 12. prošly v pořádku, takže blokace nebyla
trvalá. A GA4 za posledních 28 dní neukazuje jedinou událost formuláře,
takže v listopadu o kuchařku nejspíš nikdo nežádal.

### Zbývající omezení, krátce

- `X_vfjcssoid` je nedokumentované pole. Může zmizet bez ohlášení; proto
  ta kontrola.
- `paid_at` je jen datum. Čas od úhrady do odeslání konverze se měří od
  přijetí webhooku.
- Bez souhlasu není konverze. To není omezení k opravě, ale pravidlo.
- Click ID se ztratí, když kupující odklikne lištu až po tvrdém načtení
  další stránky.
- Kvalita párování v Meta Events Manageru zůstane nižší: serverová
  konverze nese méně signálů než pixel v prohlížeči.
- Kdo přijde z reklamy a koupí za několik dní v jiné návštěvě, bude veden
  jako přímá návštěva.

## Diagnostika doručování kuchařek zdarma (8. 12. 2026)

Tabulka `lead_magnet_deliveries` v téže Supabase jako měření nákupů.
Odpovídá na jednu otázku: **kolik požadavků prošlo a kolik ne.** Nic
jiného neumí a umět nemá - žádné rozhraní, žádný cron, žádná upozornění.

### Co se zapisuje

| Sloupec | Co to je |
| --- | --- |
| `received_at` | čas požadavku, doplňuje databáze |
| `magnet_id` | která kuchařka |
| `outcome` | `accepted_by_brevo` nebo `failed` |
| `phase` | fáze selhání: `brevo_contact`, `brevo_email`, `systeme` |
| `code` | bezpečný kód chyby, u čistého průchodu prázdný |

**`accepted_by_brevo` není "doručeno".** Znamená, že zprávu převzalo
Brevo. Jestli dorazila k příjemci, je asynchronní událost, kterou zná jen
Brevo a bez nového cronu ji zjistit nejde; čte se ve statistikách Brevo
(tam je stav `delivered`). Ten stav se proto jmenuje takhle dlouze - aby
ho nešlo přečíst jako doručení. Slovo `delivered` se v
`lib/lead-magnets/diagnostics.ts` nevyskytuje a hlídá to test.

Selhání Systeme.io je zvláštní případ: `outcome` zůstává
`accepted_by_brevo` a `phase` je `systeme`. Kuchařka totiž odešla,
neoznačil se jen kontakt pro marketing. Kdyby se to vedlo jako `failed`,
počítalo by se to mezi nedoručené kuchařky, což by nebyla pravda.

### Co se nezapisuje

Žádná adresa, jméno, IP ani marketingový identifikátor, a nikdy celá
odpověď cizího API. Drží to dva nezávislé zámky:

1. **Seznam povolených kódů** v `lib/lead-magnets/diagnostics.ts`. Cokoli
   mimo něj je `unknown`. Čištění hlášky na `[a-z0-9_]` by nestačilo:
   z "fetch failed for jana@seznam.cz" by vzniklo
   "fetch_failed_for_jana_seznam_cz", což je pořád adresa.
2. **Omezení sloupců** v `supabase/lead_magnet_diagnostics.sql`. `code`
   musí odpovídat `^[a-z][a-z0-9_]{0,63}$`, `outcome` a `phase` jsou
   výčty. Osobní údaj se tam prostě nevejde.

Nezapisuje se ani odmítnutý vstup a past na roboty. Zapisují se jen
požadavky, které se dostaly k doručování - jinak by šel počet nafouknout
zvenčí.

### Čím je kryté, že to nic nerozbije

Zápis běží přes `after` z `next/server`, tedy **až po odeslání odpovědi**;
kupující na něj nečeká. Sám nikdy nevyhodí výjimku a volání z handleru je
navíc v `try`/`catch`. Když Supabase není nastavená, diagnostika se
neprovádí vůbec a doručování běží beze změny. Testy DIAGNOSTIKA 1-11.

### Uchovávání

**90 dní.** Úklid dělá zápis sám: po vložení pošle jeden `DELETE` na
řádky starší než ta lhůta. Při pár desítkách požadavků za čtvrtletí je to
jeden dotaz navíc, a hlavně kvůli tomu nemusí vznikat další cron.

### Jak se na to zeptat

```sql
select
  date_trunc('day', received_at)::date as den,
  magnet_id,
  count(*) filter (where outcome = 'accepted_by_brevo') as prevzalo_brevo,
  count(*) filter (where outcome = 'failed')            as selhalo,
  count(*) filter (where phase = 'systeme')             as bez_oznaceni,
  string_agg(distinct code, ', ') filter (where code is not null) as kody
from lead_magnet_deliveries
group by 1, 2
order by 1 desc, 2;
```

Čte se to takhle: `prevzalo_brevo` je horní odhad doručených, ne doručené.
Kolik z nich opravdu dorazilo, řekne až Brevo. `selhalo` je počet žen,
kterým kuchařka neodešla - ty viděly ve formuláři chybu a mohly to zkusit
znovu.

## Otevřené body

### Ukládání UTM do `sessionStorage` před souhlasem

**Stav:** neposouzeno. Kód se nemění, dokud to posouzené nebude.

Co se děje: `components/analytics/landing-params.tsx` zapisuje `utm_source`,
`utm_medium`, `utm_campaign`, `utm_content` a `utm_term` do
`sessionStorage` pod klíčem `fbc-landing-params` při prvním načtení
stránky, tedy ještě před tím, než kupující odklikne lištu. Click ID tam od
8. 12. 2026 nejde, UTM ano.

Proč to není samozřejmě v pořádku:

- § 89(3) zákona č. 127/2005 Sb. a čl. 5(3) ePrivacy váží povinnost získat
  souhlas na **ukládání do koncového zařízení nebo přístup k němu**, ne na
  to, jestli je uložená hodnota osobní údaj. Argument "UTM nejsou osobní
  údaj" tedy sám o sobě nic neřeší a nesmí se brát jako dané.
- Výjimka existuje jen pro to, co je **nezbytné** pro poskytnutí služby,
  kterou si návštěvnice výslovně vyžádala. Zobrazení prodejní stránky ani
  dokončení objednávky uloženou kampaň nepotřebuje - potřebuje ji měření
  atribuce. Pod nezbytné technologie se to tedy nevejde snadno.
- Zásady cookies na `fittalir.fitbezcasu.cz/zasady-cookies` v čl. 2
  výslovně řadí mezi "cookies" i místní úložiště prohlížeče a další online
  identifikátory, a u analytických i marketingových technologií (čl. 3.3 a
  3.4) uvádějí předchozí souhlas. Text zásad je v repozitáři
  `aplikace-fit-talir`, `components/public/legal-content.tsx`.

Co stojí na druhé straně:

- UTM nesou kampaň, ne člověka: samy nikoho neidentifikují a nejde z nich
  nikoho profilovat ani sledovat mezi weby.
- Hodnota žije jen v jedné kartě a se zavřením zmizí.
- Bez souhlasu se stejně neodešle žádná konverze, takže uložená kampaň
  nemá jak být použita k měření.

Možnosti, až se to bude rozhodovat:

1. Držet UTM do rozhodnutí jen v paměti, stejně jako dnes click ID. Cena:
   kdo odklikne lištu po tvrdém načtení další stránky, přijde i o kampaň,
   takže objednávka z reklamy bude vedená jako přímá návštěva.
2. Nechat jako dnes a doplnit do zásad cookies, že se kampaň ukládá do
   úložiště prohlížeče ještě před rozhodnutím, s uvedeným důvodem.
3. Nechat jako dnes a opřít to o posouzení nezbytnosti pro měření
   objednávky, kterou si návštěvnice sama vyžádala. Nejslabší z těch tří.

Tohle je otevřený bod k posouzení, ne doporučení. Rozhodnutí patří
provozovateli, ne kódu.
