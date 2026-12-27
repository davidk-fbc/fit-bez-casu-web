# Scénář testovací objednávky

Poslední bod závěrečného ověření (krok 7.4 plánu). Objednávku vytváří
**majitel** — zadání mi zakazuje vytvářet ostré i testovací objednávky.

## 1. Co test prokáže a co ne

Živý test etapy 5 už doložil doručení uvítacího e-mailu u prvního
i opakovaného nákupu — ale **obcházel SimpleShop**: štítek se přidával ručně.

Testovací objednávka prověří to, co zbývá: **cestu od webhooku SimpleShopu**
— ověření platby přes jejich API, zápis události, zpracování, štítek,
uvítací e-mail a měření.

Neprokáže konverzi v GA4 ani v Meta Ads. To je záměr, ne nedostatek — viz
oddíl 5.

## 2. Který produkt a proč

**Obnova 4týdenní podpory, produkt `153112`, formulář `AaQ83`, 990 Kč.**

| Proč tenhle | |
| --- | --- |
| Nejvíc změněné pravidlo | 2356528 jako jediné přišlo o akci „přihlásit do kampaně" a dostalo „Poslat e-mail" |
| Žádná kampaň na pozadí | 1169939 nemá jediný aktivní krok, takže po testu nic nedobíhá |
| Nedotkne se Fit Talíře | fan-out do Fit Talíře má namapovaný **jen** `diet_review` (153110) |

**Pozor na 153110.** Objednávka Osobního rozboru by vytvořila **skutečný
nárok v produkční databázi Fit Talíře**. Uklidit bych ho nemohl — do Fit
Talíře nesmím zasahovat. Jestli chceš ověřit i tuhle větev, je to tvoje
rozhodnutí a úklid na tvojí straně.

**E-mail do objednávky:** `davidkrulisek+t62412@gmail.com` (náš testovací
kontakt). Uvítací e-mail přijde doopravdy — testovací je doklad, ne zpráva.

## 3. Postup

1. **SimpleShop → produkt 153112 → zapnout testovací režim.**
2. Otevřít objednávkový formulář `AaQ83`, vyplnit testovací údaje a odeslat.
3. **Objednávku nechat nezaplacenou.** V testovacím režimu SimpleShop
   přesměrovává na ostrou bránu Comgate, takže se neplatí.
4. V seznamu objednávek doklad **ručně označit jako uhrazený**. Tím se
   spustí webhook „po uhrazení" — ten je skutečným začátkem řetězu.
5. Poznamenat si **obě čísla**: číslo objednávky ve SimpleShopu (začíná
   `TEST`) i **číselné ID dokladu**. V administraci i v databázi je klíčem
   to číselné — sloupec povoluje jen číslice, takže `TEST000xx` se tam
   nikdy neobjeví a hledat podle něj nemá smysl.

Ruční označení prohlížeč na „URL po objednání" nevrátí; děkovací stránku
lze otevřít ručně, ale pro test to není potřeba — neměří nic.

## 4. Očekávané výsledky

### Administrace — `/integrations/simpleshop-systeme`

| Místo | Očekávám |
| --- | --- |
| Horní karta | dál **„Nic nečeká na zásah"** |
| Nová událost v tabulce | Služba *Obnovení 4týdenní e-mailové konzultace*, Doklad = číselné ID, Stav **Dokončeno**, Pokusy **1** |
| Detail události | fáze štítku **Štítek přidán**, uvítací e-mail **Automatizace spuštěna** |

Stav **Čeká na opakování** nebo **Trvalá chyba** znamená problém; detail
události řekne který. **Nejistý výsledek** u uvítacího e-mailu znamená, že
se přidání štítku nepotvrdilo — tehdy se ozvi, než se bude cokoli opakovat.

### Systeme.io

| Místo | Očekávám |
| --- | --- |
| Kontakt → Štítky | `zakaznik-obnova-4-tydny-podpory` přítomný |
| Pravidlo 2356528 → Dějiny | nový řádek, akce **Poslat e-mail → 💙 Pokračujeme další 4 týdny** |
| Kontakt → E-maily | **právě jeden** nový záznam s tím předmětem |
| Kontakt → Kampaně | **žádná nová registrace** — pravidlo už do kampaně nepřihlašuje |

Dva e-maily se stejným předmětem by znamenaly, že se někde vrátil kampaňový
krok. Žádný by znamenal, že se štítek nepřepnul z nepřítomného na přítomný.

### Fit Talíř

**Nic — a je to správně.** Produkt 153112 je `email_consultation_renewal`
a ten do fan-outu nepatří (`lib/integrations/fittalir.ts`: mapa má jedinou
položku, `diet_review`). Žádný přístup, žádný účet, žádný zápis.

Kdyby přesto ve Fit Talíři něco přibylo, je to nález — ozvi se.

### GA4 a Meta Ads

**Nic.** Podrobně v dalším oddílu.

**Ale pozor na jeden matoucí údaj.** V databázi bude mít událost
`measurement_status = 'sent'` i u testovací objednávky. Neznamená to, že se
něco naměřilo. Administrace pouze předá nákup webu a ten odpoví `{ok:true}`
pokaždé, když ho převzal — i když ho vzápětí zahodí jako testovací
(`lib/purchases/webhook-handler.ts` ř. 215). Rozhodnutí o měření padá až za
tou odpovědí. `sent` tedy čti jako „web nákup převzal", ne jako „GA4 ho
zaznamenalo".

## 5. Proč testovací objednávka nezkreslí ostré konverze

Nákup se může do měření dostat třemi cestami. Prošel jsem všechny tři.

### Cesta 1 — skript SimpleShopu v prohlížeči

Jejich `SimpleShopService.js` volá při odeslání formuláře
`fbq('track','Purchase')`, `gtag('event','purchase')` a push do dataLayeru.

**Zablokováno bezpodmínečně** — `components/analytics/simpleshop-purchase-guard.tsx`
se registruje `beforeInteractive`, tedy dřív než GTM i dřív než jejich
skript, a na zprávu `SimpleShop-purchase` volá `stopImmediatePropagation()`.
Neblokuje to podle testovacího režimu, ale vždy: jde o špatné načasování
(konverze při odeslání formuláře, ne po zaplacení).

### Cesta 2 — děkovací stránka

`app/dekujeme/[sluzba]/page.tsx` neměří **nic**: žádný `dataLayer`, `gtag`
ani `fbq`. Konverzi vykazuje jen webhook po uhrazení.

### Cesta 3 — serverové vykázání po zaplacení

Administrace předá nákup webu (`/api/webhooks/simpleshop/<slug>`) a ten si
doklad **sám** načte z API SimpleShopu. Pak v `lib/purchases/dispatch.ts`:

| Kanál | Kód | Co se stane s testovacím dokladem |
| --- | --- | --- |
| **Meta** | ř. 178: `if (payment.isTest) return { status: "skipped_test" }` | **Nevolá se Graph API vůbec.** Bez výjimky, bez přepínače. |
| **GA4** | ř. 132–133 | bez `PURCHASE_ALLOW_TEST_DISPATCH=1` → `skipped_test`, neodešle se nic |
| **GA4** | ř. 134–140 | s tím přepínačem → payload jde na `/debug/mp/collect`, **validační endpoint, který událost nezaznamenává** (`lib/purchases/ga4.ts` ř. 27) |

**Do property se testovací doklad nedostane ani v jedné větvi.** Nemusím
proto zjišťovat, jak je ta proměnná ve Vercelu nastavená — na výsledku to
nic nemění. (Přečíst ji odsud stejně neumím.)

K tomu pojistka: `lib/purchases/simpleshop-client.ts` ř. 178 čte
`test_mode` a **když ho API nevrátí, dosadí `true`**. Neznámý doklad se
tedy chová jako testovací, ne jako ostrý.

Administrace sama měření nevětví — posílá webu jen token, číslo dokladu
a ID produktu (`lib/integrations/measurement.ts`). Rozhodnutí dělá web nad
údajem, který si ověřil u SimpleShopu, takže se nedá obejít.

## 6. Úklid po testu

| Kde | Co |
| --- | --- |
| SimpleShop | **vypnout testovací režim u 153112** a potvrdit to v detailu produktu |
| SimpleShop | ověřit, že doklad `TEST…` je jediný nový od 22. 12. |
| Systeme.io | odebrat štítek `zakaznik-obnova-4-tydny-podpory` z testovacího kontaktu |
| Administrace | klienta a službu z testovací objednávky lze **trvale smazat** — `lib/deletion.ts` to povolí jen u záznamů ověřených jako testovací, jinak nabídne archivaci |
| Supabase | ručně nic; kontrolní dotaz je v `sql-etapa-7/04-po-testovaci-objednavce-jeden-dotaz.sql` (jedna tabulka s verdikty; rozpis po jednotlivých dotazech zůstává v `02-…`) |
| Fit Talíř | nic — nic tam nevzniklo |

Integrační událost v administraci **nech být**. Je to záznam o tom, co se
stalo, a nese `is_test = true`, takže je kdykoli rozpoznatelná.

## 7. Co zůstane neověřené i po testu

* **Konverze v GA4 a Meta Ads.** Prokáže ji jedině první skutečná placená
  objednávka. U Mety navíc neexistuje validační endpoint, takže cestu na
  Graph API nic jiného neprověří.
* **Větev Fit Talíře**, pokud se testuje 153112.
* **TEST režim u zbylých tří produktů** (164538, 153110, 153111) — ten se
  zvenčí poznat nedá, zůstává na vizuální kontrole v detailu produktu.

## 8. Odečet před testem (27. 12. 2026)

Bez tohohle odečtu se „právě jeden nový e-mail" po testu dokázat nedá —
na testovacím kontaktu už nějaké se stejným předmětem jsou z dřívějších etap.

| Co | Stav před objednávkou | Po testu čekám |
| --- | --- | --- |
| Testovací kontakt | `460498363` (`davidkrulisek+t62412@gmail.com`) | — |
| Štítky kontaktu | `zakaznik-osobni-rozbor`, `zakaznik-4-tydny-podpory` | **navíc** `zakaznik-obnova-4-tydny-podpory` |
| E-mailů celkem | 17 | 18 |
| Z toho „💙 Pokračujeme další 4 týdny" | **2×** | **3×** |
| Registrace v kampaních | jediná, `563045609` v 1169499, poslední krok 24. 12. 22:47 | **beze změny** |
| Dějiny pravidla 2356528 | 3 řádky | 4 řádky |
| Evidovaných událostí v administraci | 12, všechny `legacy` | 13, poslední `triggered` |

Štítek obnovy na kontaktu **není**, takže objednávka se chová jako první
nákup téhle služby: `tag_was_present = false`. Na očekávaný výsledek to nemá
vliv — procesor štítek stejně odebírá a znovu přidává (`processor.ts`,
`processTagMutation`), takže e-mail spustí tak jako tak.

**Pozor na pagination[limit].** Interní API Systeme.io přijímá jen některé
hodnoty; `20` a `100` vrací `HTTP 400` s prázdným polem `items`. Odečet, který
to nepohlídá, pak vypadá jako „nic tam není". Platné je `10`, `25`, `50`.
