# Nastavení SimpleShopu pro měření zaplacených objednávek

Konkrétní postup pro **Vánoční kuchařku Fit bez času**. Hodnoty jsou k
zkopírování, ne příklady.

Co je na naší straně hotové: tabulky v Supabase (projekt
`usuhuricohbyqpnwtmkq`) jsou vytvořené a veřejně nedostupné, webhook,
děkovací stránka i odesílání do GA4 a Mety jsou nasazené v kódu. Chybí jen
to, co je za přihlášením do SimpleShopu, a tajné klíče.

---

## Krok 1 - interní ID produktu

Klíč prodejního formuláře `LrpNl` **není** interní ID produktu. Webhook
posílá jako `{id_product}` číslo, které se nedá z `LrpNl` odvodit a v
administraci se podle `LrpNl` nedohledá.

Kde ho vzít: **Produkty → otevři Vánoční kuchařku k editaci**. Číslo
produktu je v adresním řádku prohlížeče (poslední číselná část adresy).

**Hádat se nemusí.** Skript v kroku 3 si ID rovnou ověří proti API
SimpleShopu - zavolá export "Kdo koupil" pro to ID a řekne, jestli
odpovídá kuchařce. Když ne, nic nezapíše.

---

## Krok 2 - API klíč

**Nastavení → Propojení s dalšími systémy → API a webhook** - tam se API
klíč vytváří a zobrazuje.

**Jaká oprávnění:** stačí čtení. Náš server posílá do SimpleShopu výhradně
dva GET dotazy a nic v něm nemění ani nevytváří:

- `GET /invoice/{id}/` - stav dokladu (uhrazeno, storno, částka, měna,
  testovací režim)
- `GET /export/who-bought/product/{id}/?strict=0` - druhé, nezávislé
  ověření, že doklad patří k tomuhle produktu

Přihlášení je Basic auth, kde **uživatelské jméno je e-mail účtu** a
**heslo je API klíč**. Kdyby administrace nabízela volbu rozsahu klíče,
vyber read-only; kdyby ne, klíč je účtový a nedá se zúžit - pak platí, že
ho používáme jen na ty dva dotazy.

---

## Krok 3 - tajné klíče do produkce

Klíče neposílej do chatu. Pusť u sebe tenhle skript:

```bash
bash scripts/nastav-mereni-nakupu.sh
```

Co dělá: zeptá se na hodnoty (tajemství se při psaní nevypisují), ověří API
klíč a ID produktu proti SimpleShopu, a pak je zapíše do produkčního
prostředí Vercelu rourou na stdin - takže se neobjeví v historii shellu ani
ve výpisu procesů. **Ověřovací token webhooku vygeneruje sám** (32 bajtů
náhody) a na konci vypíše celou adresu webhooku, kterou vložíš do
SimpleShopu.

Co si připrav:

| Co | Kde to je |
| --- | --- |
| E-mail účtu SimpleShopu | víš |
| API klíč SimpleShopu | krok 2 |
| Interní ID produktu | krok 1 |
| Supabase `service_role` klíč | Supabase → Project Settings → API Keys → `service_role` (projekt `usuhuricohbyqpnwtmkq`) |
| GA4 API secret | GA4 → Správce → Datové streamy → web stream → **Protokol měření** → Vytvořit |
| Meta CAPI token | Events Manager → dataset `709837008538034` → Nastavení → **Conversions API** → vygenerovat token |
| Meta kód testovacích událostí | Events Manager → Testovací události (`TEST#####`), nepovinné |

Žádný nový pixel, dataset ani GA4 property se nezakládá - tokeny se
vydávají k těm existujícím.

Po skriptu nasaď produkci znovu, aby se proměnné promítly:

```bash
npx vercel --prod
```

---

## Krok 4 - webhook po uhrazení

**Produkty → Vánoční kuchařka → záložka Ostatní → "Webhook po uhrazení"**

Musí to být webhook **u produktu**, ne globální v Nastavení: `{id_product}`
dosazuje jen ten produktový.

Adresu vypíše skript z kroku 3 (obsahuje vygenerovaný token). Tvar je:

```
https://web.fitbezcasu.cz/api/webhooks/simpleshop/vanocni-kucharka?token=TOKEN&id={id}&id_product={id_product}
```

`{id}` a `{id_product}` opiš včetně složených závorek - dosazuje je
SimpleShop.

Kolonku **"Webhook po objednání" nech prázdnou**. Objednávka není nákup a
vykazovat ji jako tržbu je přesně ta chyba, kterou tohle celé řeší.

---

## Krok 5 - URL po objednání

**Tatáž záložka Ostatní → "URL po objednání"**

```
https://web.fitbezcasu.cz/dekujeme/vanocni-kucharka?doklad={id}
```

**"URL po uhrazení" nech PRÁZDNOU.** Vlastní stránka v téhle kolonce podle
dokumentace SimpleShopu nahrazuje systémovou stránku se soubory ke
stažení - rozbila by doručení kuchařky. Proto se celé měření opírá o "URL
po objednání", kam se kupující při platbě kartou dostane až **po**
zaplacení, a doručení PDF e-mailem zůstává nedotčené.

Děkovací stránka sama o platbě netvrdí nic, dokud se nezeptá serveru:
u zaplaceného dokladu napíše, že je platba potvrzená a kuchařka jde
e-mailem, u nezaplaceného, že se na platbu čeká. Žádný odkaz na PDF a
žádná konverze tam není.

---

## Co nechat beze změny

- **cena 197 Kč**, obsah produktu a PDF
- **doručení e-mailem** - zůstává na SimpleShopu
- **platební metody** - neměnit; jen mi napiš, které jsou zapnuté
- **testovací režim produktu** - nechat ZAPNUTÝ, dokud test neproběhne
- **"URL po uhrazení"** - prázdná
- **"Webhook po objednání"** - prázdný
- **globální webhook** v Nastavení → API a webhook - nesahat
- název produktu a texty formuláře

---

## Co jsem zjistil a potřebuje to tvoje rozhodnutí

**1. Produkt se právě nedá koupit.** Prodejní formulář
`https://form.simpleshop.cz/LrpNl/buy/` dnes vrací **"Vyprodáno"** a
**"Prodej skončil"** a nevykresluje ani jedno políčko objednávky. Ověřil
jsem to přímo na produkční adrese i na té, kterou vkládá náš web. Hlavička
přitom hlásí "Objednávka (TEST)", takže testovací režim skutečně běží, a
celková cena ukazuje 197,00 Kč.

Vypadá to na vyprodané zásoby nebo na skončené datum prodeje u produktu.
Dokud to nerozhodneš, nelze vytvořit ani testovací objednávku - a kdokoli
dnes klikne na webu na "Koupit", narazí na tohle.

**2. Platební metody.** Jestli je zapnutá jen karta, nebo i převod, mění
to, jak často se stane, že webhook o platbě přijde dny po objednání. Kód s
tím počítá (viz níž), ale chci vědět, co čekat.

---

## Jak se objednávka páruje s kampaní - a kde to má hranice

Na otázku "existuje podporovaný způsob propojení objednávky s atribučními
údaji ještě před platební bránou" je odpověď **ne**. Prošel jsem všechny
cesty, které SimpleShop má:

- **Předvyplnit do formuláře se nedá nic.** Jejich skript staví adresu
  iframu s parametrem `&param=`, ale sám do něj vždy posílá prázdno. Zkusil
  jsem do něj vlastní hodnotu vložit: ve formuláři se neobjeví nikde, ani
  ve skrytém poli. Náš query string jejich skript zahazuje úplně.
- **Vlastní pole formuláře** vyplňuje zákaznice a dají se přečíst jen v
  exportu "Kdo koupil". Skrýt tam technický identifikátor by znamenalo
  měnit produkt a objevilo by se to na faktuře.
- **Zpráva pro prohlížeč při vytvoření objednávky existuje** a chodí ještě
  před odchodem na bránu (jejich skript kvůli ní přesměrování záměrně
  pozdrží až o 2 sekundy). Nese ale jen jejich vlastní UUID - a to UUID
  SimpleShop nikde na serveru nevydává: není v dokladu v API ani v seznamu
  proměnných webhooku. Spojit se podle něj tedy nedá.
- **Proměnné webhooku** jsou uzavřený seznam a podpis (HMAC) webhook nemá
  vůbec.

Zbývá jediný deterministický spoj: **návrat kupující na naši stránku** s
`{id}` v adrese. Tam se potká to, co ví prohlížeč (GA4 `client_id`, `_fbp`,
souhlas - uložené už při vykreslení formuláře pod HttpOnly cookie), s tím,
co ví SimpleShop.

Co z toho plyne, popsáno na rovinu:

- **Webhook obvykle přijde dřív než kupující.** Konverze proto nekončí jako
  "bez atribuce", ale čeká ve stavu `deferred`; jakmile se doklad přihlásí,
  odešle se - a díky podmíněnému zabrání kanálu právě jednou, i když obě
  cesty běží současně.
- **Když se kupující nevrátí** (zavřela prohlížeč, platila na jiném
  zařízení, dokončila platbu z e-mailu jinde), spoj nevznikne. Po 48
  hodinách se konverze uzavře jako `skipped_no_attribution` a **nikam se
  neodešle**. Identifikátory ani souhlas se nevymýšlejí a nic se
  nedohaduje podle času ani částky.
- **Tržba se tím neztrácí**, jen ji v GA4 a v Metě neuvidíš. Autoritativní
  zdroj tržeb zůstává SimpleShop; kolik objednávek skončilo bez atribuce,
  se dá kdykoli spočítat dotazem nad `conversion_events`.
- **Podvrhnout spoj změnou adresy nejde.** Před spojením si server doklad
  ověří v API SimpleShopu: musí existovat, nesmí být stornovaný ani
  opravný, musí mít cenu a měnu kuchařky a nesmí být starší než tři dny. K
  tomu jeden doklad patří nejvýš jednomu nákupnímu procesu (unikátní index)
  a přihlásit se dá jen k dosud nepřihlášenému. Stav platby server navíc
  prozradí jen prohlížeči, kterému doklad patří - jinak by se zkoušením
  čísel v adrese dalo zjišťovat, kdo zaplatil.

---

## Co od tebe potřebuju zpátky

1. Rozhodnutí o **"Vyprodáno / Prodej skončil"** (bod 1 výš).
2. Že **skript z kroku 3 proběhl** a co napsal u ověření ID produktu.
3. Že je uložený **webhook po uhrazení** a **URL po objednání** - a jestli
   administrace adresu přijala celou včetně `&id_product={id_product}`
   (některá políčka `&` neradi).
4. Které **platební metody** jsou u produktu zapnuté.
5. Že proběhl `npx vercel --prod`.

Pak už to jedu sám: ověřím na produkci, že se webhook bez tokenu neprozradí
a s tokenem odmítne nezaplacenou objednávku, projdu scénáře z tvého zadání a
výsledek doložím v GA4 a v Meta Events Manageru.
