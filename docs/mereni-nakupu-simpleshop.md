# Spuštění prodeje Vánoční kuchařky: krok za krokem

Pořadí, ve kterém to má smysl dělat. Hodnoty jsou ke zkopírování, ne
příklady.

**Značení cest**

- ✅ = ověřeno (viděl jsem to na obrazovce nebo to prokazatelně odpovídá
  chování systému)
- ⚠️ = **neověřeno** - vychází z dokumentace SimpleShopu, do jeho
  administrace přístup nemám. Kdyby se název položky lišil, hledej podle
  smyslu a dej mi vědět.

**Co už běží na produkci:** webhook po uhrazení, děkovací stránka, pojistka
proti předčasnému Purchase, odložená atribuce, zpřísněné přihlašování
dokladu, denní doprocesování konverzí a tabulky v Supabase (projekt
`usuhuricohbyqpnwtmkq`, veřejně nedostupné). Dokud chybí proměnné, endpointy
vracejí 503 a **na zbytku webu se nic nemění** - ověřeno na produkci.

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

## Co se stane při testovací objednávce

1. `/objednavka/vanocni-kucharka` založí **nákupní proces**: server uloží
   GA4 `client_id`, `_fbp`, UTM a souhlas a vrátí HttpOnly cookie
   `fbc_checkout`. Odešle se `begin_checkout` / `InitiateCheckout`.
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
6. Protože je produkt v TEST režimu: **GA4 jde na validační
   `/debug/mp/collect`**, který nic nezaznamenává, a **Metě se neposílá
   vůbec nic**. Kanály skončí jako `test_validated` a `skipped_test`. Cestu
   na Graph API tedy prověří až první ostrá objednávka.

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

## Co mi pošli zpátky

1. Že formulář už není "Vyprodáno / Prodej skončil".
2. Že je uloženo všech osm proměnných a proběhl redeploy.
3. Že je uložený webhook po uhrazení i URL po objednání - a jestli
   administrace adresu přijala celou včetně `&id_product={id_product}`.
4. Které platební metody jsou u produktu zapnuté.
5. Výsledek kontroly z kroku 8, bodu 1 (má vrátit `404`).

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
nic nedokazuje):

1. platba přes Comgate a přijetí webhooku,
2. ověření úhrady v API SimpleShopu,
3. propojení atribuce a souhlasů,
4. GA4 Purchase 197 CZK a Meta CAPI Purchase 197 CZK,
5. předání dostupných `_fbp` a `_fbc`,
6. právě jedna konverze v každém systému,
7. děkovací stránka, doručovací e-mail a PDF verze 06.
