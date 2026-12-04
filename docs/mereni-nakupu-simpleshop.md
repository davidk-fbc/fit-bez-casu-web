# Spuštění prodeje Vánoční kuchařky: 9 kroků

Devět kroků v pořadí, ve kterém je potřeba je udělat. Hodnoty jsou ke
zkopírování, ne příklady.

**Značení cest v administraci SimpleShopu**

- ✅ = ověřeno (viděl jsem to, nebo to prokazatelně odpovídá chování systému)
- ⚠️ = **neověřeno** - vychází z dokumentace SimpleShopu, do administrace
  přístup nemám. Kdyby se název položky lišil, hledej podle smyslu a dej mi
  vědět, ať to opravím.

**Co už je hotové a běží na produkci** (nasazeno 4. 12. 2026): webhook po
uhrazení, děkovací stránka, pojistka proti předčasnému Purchase, odložená
atribuce, tabulky v Supabase (projekt `usuhuricohbyqpnwtmkq`, veřejně
nedostupné) a tajný klíč GA4 Measurement Protocolu. Co chybí: nastavení ve
SimpleShopu a sedm proměnných ve Vercelu. Dokud chybí, endpointy vrací 503 a
**nic jiného na webu to neovlivňuje** - ověřeno na produkci.

---

## Krok 1 - zrušit "Vyprodáno / Prodej skončil"

✅ **Ověřený stav:** `https://form.simpleshop.cz/LrpNl/buy/` dnes vrací
"Objednávka (TEST)", celkovou cenu 197,00 Kč a místo polí objednávky hlášky
**"Vyprodáno"** a **"Prodej skončil"**. Formulář nemá ani jedno políčko k
vyplnění, takže **teď nejde vytvořit ani testovací objednávku** - a kdokoli
dnes klikne na webu na "Koupit", narazí na tohle.

⚠️ **Kde to je:** Produkty → Vánoční kuchařka → editace. Jsou to dvě různá
nastavení a obě hlášky svědčí o tom, že platí obě:

- **"Vyprodáno"** = skladová zásoba na nule (pole typu *Počet kusů skladem* /
  *Hlídat sklad*). U PDF produktu sklad hlídat netřeba → vypnout hlídání
  skladu, nebo nastavit zásobu dostatečně vysoko.
- **"Prodej skončil"** = prošlé datum konce prodeje (pole typu *Prodej do* /
  *Platnost nabídky*). Datum smazat, nebo posunout za konec kampaně.

**Ověř to hned:** otevři `https://form.simpleshop.cz/LrpNl/buy/` v anonymním
okně. Musíš vidět políčka objednávky (jméno, e-mail, …) a v hlavičce dál
"Objednávka (TEST)". Dokud to nevidíš, nemá smysl pokračovat - další kroky by
se neměly jak otestovat.

---

## Krok 2 - zjistit interní ID produktu

Klíč formuláře `LrpNl` **není** interní ID produktu. Webhook dosazuje do
`{id_product}` číslo, které se z `LrpNl` odvodit nedá.

⚠️ **Kde to je:** Produkty → otevři Vánoční kuchařku k editaci → číslo je
**v adresním řádku prohlížeče**, poslední číselná část adresy.

Hádat se nemusí: skript v kroku 4 si ID sám ověří proti API SimpleShopu a
když nesedí, nic nezapíše.

---

## Krok 3 - vytvořit API klíč

⚠️ **Kde to je:** Nastavení → Propojení s dalšími systémy → **API a webhook**.
Tam se klíč vytváří i zobrazuje.

**Jaká oprávnění:** stačí **čtení**. Náš server posílá do SimpleShopu výhradně
dva GET dotazy a nic v něm nemění ani nevytváří (✅ ověřeno v kódu,
`lib/purchases/simpleshop-client.ts`):

- `GET /invoice/{id}/` - stav dokladu: uhrazeno, storno, částka, měna, test
- `GET /export/who-bought/product/{id}/?strict=0` - druhé, nezávislé ověření,
  že doklad patří k tomuhle produktu

✅ Přihlášení je Basic auth, kde **uživatelské jméno je e-mail účtu** a
**heslo je API klíč**. Kdyby administrace nabízela volbu rozsahu klíče, vyber
read-only; kdyby ne, klíč je účtový a nedá se zúžit - pak platí aspoň to, že
ho používáme jen na ty dva dotazy.

Klíč **neposílej do chatu.** Potřebuješ ho jen v kroku 4.

---

## Krok 4 - nasypat tajné klíče do Vercelu skriptem

U sebe, ne na serveru:

```bash
npx vercel login
```

```bash
cd cesta/k/fit-bez-casu-web && npx vercel link
```

```bash
bash scripts/nastav-mereni-nakupu.sh
```

Přihlas se účtem, který vlastní tým **fit-bez-casu** (projekt
`fit-bez-casu-web`). Repozitář už obsahuje `.vercel/project.json` se správnými
ID, takže `vercel link` jen potvrdíš.

Co skript dělá: zeptá se na hodnoty (tajemství se při psaní nevypisují),
**ověří API klíč a ID produktu proti SimpleShopu**, teprve pak je zapíše do
produkčního prostředí Vercelu rourou na stdin - takže se neobjeví v historii
shellu ani ve výpisu procesů. **Ověřovací token webhooku si vygeneruje sám**
(32 bajtů náhody) a na konci vypíše celou adresu webhooku.

Na konci znovu nasaď produkci, aby se proměnné promítly:

```bash
npx vercel --prod
```

---

## Krok 5 - jaké hodnoty si k tomu připravit

✅ Ve Vercelu (produkce) dnes je jen tohle: `BLOG_SUPABASE_URL`,
`BLOG_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_GTM_ID`, `BREVO_API_KEY`, čtyři
`BREVO_LEAD_MAGNET_*_TEMPLATE_ID` a `SYSTEME_IO_API_KEY`. Z toho měření
nákupů využije `BLOG_SUPABASE_URL` (adresa Supabase je tatáž). **Zbytek
chybí** a doplní ho skript:

| Proměnná | Kde hodnotu vzít |
| --- | --- |
| `SIMPLESHOP_API_LOGIN` | e-mail účtu SimpleShopu |
| `SIMPLESHOP_API_KEY` | krok 3 |
| `SIMPLESHOP_PRODUCT_VANOCNI_KUCHARKA_ID` | krok 2 |
| `SIMPLESHOP_WEBHOOK_TOKEN` | **generuje skript**, nikde ho nehledej |
| `PURCHASE_SUPABASE_SERVICE_ROLE_KEY` | Supabase → projekt `usuhuricohbyqpnwtmkq` → Project Settings → API Keys → `service_role` |
| `GA4_MEASUREMENT_PROTOCOL_API_SECRET` | ✅ **už existuje**, viz níž |
| `META_CAPI_ACCESS_TOKEN` | ✅ **musíš vygenerovat**, viz níž |
| `META_TEST_EVENT_CODE` | nepovinné, Events Manager → Test událostí (`TEST#####`) |
| `PURCHASE_ALLOW_TEST_DISPATCH` | nastaví skript na `1` |

**GA4 secret - hotový, stačí zkopírovat hodnotu.** ✅ Vytvořil jsem ho
4. 12. 2026 pod názvem **`Purchase webhook web.fitbezcasu.cz`**. Hodnotu jsem
nečetl a nikam nezapsal. Najdeš ji tady: Analytics → **Správce** → *Datové
streamy* → stream **Fit bez času** (ID 11361192595) → **Tajné klíče API
Measurement Protocol** → řádek s tím názvem → sloupec *Hodnota tajného klíče*.

**Meta CAPI token - zatím žádný není.** ✅ Ověřeno v Events Manageru: dataset
`709837008538034` → **Nastavení** → sekce **Conversions API**. Vygeneruj ho
cestou *Nastavení přímé integrace* → **"Nastavit bez Dataset Quality API"** →
**"Vygenerovat přístupový token"**.

> Pozor, **nemačkej "Propojit" u "Conversions API s Meta"**. To je jiná věc:
> Meta by začala posílat serverové události za nás a naše odesílání by se s
> ní tlouklo. Zakládat nový pixel ani dataset netřeba - token se vydává k
> tomu stávajícímu.

---

## Krok 6 - webhook po uhrazení

⚠️ **Kde to je:** Produkty → Vánoční kuchařka → záložka **Ostatní** →
**"Webhook po uhrazení"**.

Musí to být webhook **u produktu**, ne globální v Nastavení: `{id_product}`
dosazuje jen ten produktový.

Celou adresu včetně tokenu vypíše skript z kroku 4. Tvar je:

```
https://web.fitbezcasu.cz/api/webhooks/simpleshop/vanocni-kucharka?token=TOKEN&id={id}&id_product={id_product}
```

`{id}` a `{id_product}` opiš **včetně složených závorek** - dosazuje je
SimpleShop. Kdyby políčko adresu zkrátilo nebo znak `&` nepřijalo, napiš mi
to; řešení existuje, ale musí se vědět.

**"Webhook po objednání" nech prázdný.** Objednávka není nákup a vykázat ji
jako tržbu je přesně ta chyba, kterou tohle celé řeší.

---

## Krok 7 - URL po objednání

⚠️ **Kde to je:** tatáž záložka **Ostatní** → **"URL po objednání"**.

```
https://web.fitbezcasu.cz/dekujeme/vanocni-kucharka?doklad={id}
```

**"URL po uhrazení" nech PRÁZDNOU.** Vlastní stránka v téhle kolonce podle
dokumentace SimpleShopu nahrazuje systémovou stránku se soubory ke stažení -
rozbila by doručení kuchařky. Proto se celé měření opírá o "URL po
objednání", kam se kupující při platbě kartou dostane až **po** zaplacení, a
doručení PDF e-mailem zůstává nedotčené.

---

## Krok 8 - co nechat beze změny

- **cena 197 Kč**, obsah produktu a PDF
- **doručení e-mailem** - zůstává na SimpleShopu
- **testovací režim produktu** - zatím **ZAPNUTÝ**, až do úspěšného testu
- **"URL po uhrazení"** - prázdná
- **"Webhook po objednání"** - prázdný
- **globální webhook** v Nastavení → API a webhook - nesahat
- **platební metody** - neměnit; jen mi napiš, které jsou zapnuté
- název produktu a texty formuláře

---

## Krok 9 - jak ověřit, že to funguje

Po krocích 1-7 a po `npx vercel --prod` si ověř tohle - v tomhle pořadí:

1. **Konfigurace se chytila.** V prohlížeči otevři:
   `https://web.fitbezcasu.cz/api/webhooks/simpleshop/vanocni-kucharka?id=1&id_product=1`
   Dokud proměnné chybí, vrací `503 {"ok":false,"error":"not_configured"}`.
   Jakmile jsou nastavené, musí vrátit **`404 {"ok":false}`** - to je správná
   odpověď na chybějící token a zároveň důkaz, že se konfigurace načetla.
2. **Formulář jde vyplnit.** `https://form.simpleshop.cz/LrpNl/buy/` v
   anonymním okně ukazuje pole objednávky a "Objednávka (TEST)".
3. **Pak mi napiš** a testovací objednávku projdeme spolu - co přesně se při
   ní stane, je popsané níž. Sám si ji klidně vytvoř, měření tím nerozbiješ.

---

## Co se stane při finální testovací objednávce

1. Na `/objednavka/vanocni-kucharka` se při vykreslení formuláře založí
   **nákupní proces**: server uloží GA4 `client_id`, `_fbp`, UTM a tvůj
   souhlas a vrátí HttpOnly cookie `fbc_checkout` se 128bitovým náhodným ID.
   Odešle se `begin_checkout` / `InitiateCheckout`.
2. Vyplníš objednávku. SimpleShop pošle prohlížeči zprávu o objednávce -
   **naše pojistka ji zachytí**, takže se nevykáže žádný Purchase (✅ ověřeno
   v prohlížeči na produkci).
3. Zaplatíš. SimpleShop zavolá **webhook po uhrazení**. Server si doklad
   ověří v jejich API (uhrazeno, není storno ani opravný, 197 Kč, CZK) a
   založí konverzi. Když ještě nezná atribuci, nechá ji ve stavu `deferred` -
   **neodepíše ji**.
4. Vrátíš se na `/dekujeme/vanocni-kucharka?doklad=…`. Stránka pošle ID
   dokladu serveru, ten ho spojí s nákupním procesem podle cookie a **teprve
   teď** odešle `purchase` do GA4 a `Purchase` do Mety - s týmž `event_id`,
   takže se to v Metě spáruje s případnou prohlížečovou událostí.
5. Uvidíš kartu **"Platba je potvrzená"** (jen pokud to o dokladu tvrdí API
   SimpleShopu) a kuchařka ti přijde e-mailem ze SimpleShopu.
6. Protože je produkt v TEST režimu a `PURCHASE_ALLOW_TEST_DISPATCH=1`, jde
   GA4 událost na validační endpoint a Meta ji dostane jen s
   `test_event_code` - **do ostrých statistik se nic nedostane**. Po úspěšném
   testu produkt přepneš z TEST do ostrého režimu a já tu proměnnou ve Vercelu
   smažu.

---

## Co mi pošli zpátky

1. Že formulář **už není "Vyprodáno / Prodej skončil"**.
2. Co napsal **skript** u ověření ID produktu.
3. Že je uložený **webhook po uhrazení** i **URL po objednání** - a jestli
   administrace adresu přijala celou včetně `&id_product={id_product}`.
4. Které **platební metody** jsou u produktu zapnuté. (Jen karta, nebo i
   převod? Mění to, jak často webhook dorazí dny po objednání.)
5. Že proběhl `npx vercel --prod`.
6. Výsledek kontroly z kroku 9, bodu 1 (má vrátit `404`).

---

## Hranice měření, na rovinu

**Čím prokazujeme, že doklad patří tomu prohlížeči.** Ověření existence,
ceny a stáří dokladu je jen poslední síto; nese to **cookie**. Při vykreslení
objednávkového formuláře server vyrobí 128bitové náhodné ID
(`randomBytes(16)`) a pošle ho jako `fbc_checkout`: `HttpOnly`, `Secure`,
`SameSite=Lax`, platnost 7 dní. Do prohlížeče se nikdy nedostane - skript na
stránce ho nepřečte a v URL není. Spojit doklad s atribucí smí jedině
požadavek, který tu cookie nese, a spojí ho **jen s tím jedním** nákupním
procesem, který k ní patří. K tomu platí: jeden doklad patří nejvýš jednomu
procesu (unikátní index `checkout_attribution_document_id_key`) a přihlásit se
dá jen k dosud nepřihlášenému (`PATCH … &document_id=is.null`). Stav platby
server prozradí jen tomu prohlížeči, kterému doklad patří.

**Zbytkové riziko:** kdo má cizí cookie, má i cizí atribuci - jenže tu cookie
musí nejdřív získat z cizího prohlížeče, a to už není "změna parametru v
adrese". Co **ne**jde: zkoušet čísla dokladů, podstrčit cizí doklad svému
procesu, ani zjistit, jestli někdo zaplatil.

**Opakované odeslání odložených a neúspěšných konverzí.** ⚠️ **Žádný plánovač
neexistuje a v produkci není nakonfigurovaný** - `vercel.json` v repozitáři
není a cron nikde taky ne. Co funguje: každý kanál (GA4, Meta) se zabírá
podmíněným UPDATE a znovu se zabrat dá ze stavu `pending`, `deferred` i
`failed`. Znovu to rozjede kterákoli z těchto událostí: návrat kupující na
děkovací stránku, další doručení webhooku ze SimpleShopu (jejich retry), nebo
ruční zavolání adresy webhooku. **Řádek, kterého se nikdo nedotkne, zůstane
`deferred` a nikam se neodešle.**

**Uzavření nepropojených objednávek po 48 hodinách.** Pravidlo se vyhodnocuje
**při odesílání, ne časovačem**: když se konverze zpracovává a je starší než
48 hodin a atribuci pořád nemá, uzavře se jako `skipped_no_attribution`.
Hranice je 48 h, protože GA4 Measurement Protocol odmítá události starší než
72 h. Bez plánovače z předchozího odstavce to znamená: pokud už nic ten řádek
nevyvolá, zůstane `deferred` napořád. Je to stav v databázi, ne ztracená
tržba - autoritativní zdroj tržeb je SimpleShop a kolik objednávek skončilo
bez atribuce, se kdykoli spočítá dotazem nad `conversion_events`.

**Formulář ve stavu "Vyprodáno / Prodej skončil" falešné `begin_checkout`
dělá.** ✅ Ověřeno dvakrát: v prohlížeči na produkci (`dataLayer` obsahuje
`begin_checkout` s hodnotou 197 CZK, Meta pixel odpálí PageView +
InitiateCheckout) a v Meta Events Manageru, kde je za období 6. 11. - 3. 12.
**20 událostí "Přechod k zaplacení"** - a ani jedna objednávka, protože
formulář objednat nejde. Událost se pálí při vykreslení formuláře, ne podle
jeho obsahu. Krokem 1 tohohle návodu to zmizí samo. Kdyby prodej měl někdy
skončit a stránka zůstat, je to potřeba vyřešit - teď ne.

**Když se kupující nevrátí** (zavřela prohlížeč, platila na jiném zařízení,
dokončila platbu z e-mailu jinde), spoj nevznikne a konverze se nikam
neodešle. Identifikátory ani souhlas se nedomýšlejí. Podporovaná cesta, jak
objednávku s atribucí spojit **ještě před platební bránou**, u SimpleShopu
neexistuje: parametr `&param=` jejich skript do formuláře nikdy nepropíše,
vlastní pole vyplňuje zákaznice, UUID ze zprávy pro prohlížeč SimpleShop
nikde na serveru nevydává a webhook nemá podpis ani další proměnné.
