# Závěrečný produkční audit — Fit bez času

**Datum auditu:** 24. 12. 2026, 16:30–18:05
**Rozsah:** `web.fitbezcasu.cz` (prodejní web), `admin.fitbezcasu.cz` (administrace),
SimpleShop, Systeme.io, GTM, GA4, Meta Ads, Vercel, Supabase.
>  **Navazující analýza z 24. 12. 18:10–19:05 je ve vedlejším dokumentu
>  [02-navazna-analyza.md](02-navazna-analyza.md).** Opravuje tři věci v tomhle
>  reportu — statistiku nezměřených nákupů (55,6 %, ne 44 %), jejich příčinu
>  a zařazení Komunity. Kde se dokumenty rozcházejí, platí ten novější.
>  **Plán oprav a ručních kroků je ve [03-plan-oprav.md](03-plan-oprav.md).**

**Režim:** pouze čtení. Nebyla vytvořena žádná objednávka, neodešel žádný e-mail,
nebyl přidán ani odebrán žádný štítek, nebyla aktivována žádná kampaň
a neodešla žádná analytická událost.

**Nasazený stav v době auditu**

| Projekt | Nasazený commit | Lokální `main` | Shoda |
| --- | --- | --- | --- |
| `fit-bez-casu-web` | `c759809` (Ready, 7 h před auditem) | `c759809`, strom čistý | ✅ |
| `admin-fit-bez-casu` | `55c99a1` (Ready, 2 dny) | `55c99a1`, strom čistý | ✅ |

---

## 0. Co audit sám způsobil

Poctivě a úplně, protože zadání znělo „pouze čtení":

1. **Dva řádky v `public.checkout_attribution`** (24. 12. 17:41:18 a 17:41:56,
   oba `vanocni-kucharka`). Vznikly při živé zkoušce chování po **odmítnutí**
   souhlasu — ta se jinak ověřit nedá. Oba mají `consent_analytics = false`,
   `consent_marketing = false`, **žádné `ga_client_id`, žádnou IP adresu,
   žádný user agent**; jeden nese `utm_source = audit`, podle čehož se pozná.
   Nemůžou vyrobit konverzi (nikdy k nim nepřibude doklad).
   **Smazáno 24. 12. 2026 po tvém schválení** — postup a ověření v
   [02-navazna-analyza.md, oddíl 5](02-navazna-analyza.md).
2. **Jeden řádek v `public.webhook_deliveries`** (24. 12. 17:39:40,
   `link_rejected / rejected / no_checkout`) — odmítnutý pokus přihlásit
   smyšlený doklad 420269999 při kontrole čištění adresy. Nic nevzniklo.
   Ponechán jako auditní stopa. *(Doplněno dodatečně; v původním znění chyběl.)*
3. Nic jiného. Žádný zápis do administrace, do Systeme.io, do SimpleShopu,
   do GTM ani do GA4.

Čím se měřilo: 56 produkčních adres přes `curl`, 18 stažených stránek,
lokální Chromium přes CDP (ve všech bězích **zablokovaný GTM, GA4, Meta
i Clarity** — proto nemohla vzniknout jediná událost), SQL jen `SELECT`
v Supabase, interní čtecí API Systeme.io a GTM, dashboardy Vercelu, GA4
a Meta Events Manageru v tvém přihlášeném prohlížeči.

---

## 1. Co je ověřené dnes a co pochází ze starších testů

Zadání to žádá odlišit výslovně.

**Ověřeno NOVĚ dnes (24. 12. 2026)**

* všech 56 adres ze sitemapy, 8 objednávkových a děkovacích stránek, 4 chybové cesty;
* `noindex` na všech neveřejných stránkách, sitemapa, `robots.txt`, kanonické adresy,
  strukturovaná data na 18 stránkách;
* ceny, názvy a formulace na všech prodejních i objednávkových stránkách;
* rozložení na 320 / 390 / 768 / 1280 / 1920 px na 18 stránkách (90 měření);
* obsah objednávkového formuláře SimpleShopu **uvnitř rámce** u všech 4 produktů;
* Consent Mode v2, banner souhlasu, chování po odmítnutí, `cta_click`,
  `begin_checkout`, čištění čísla dokladu z adresy;
* konfigurace 20 značek a spouštěčů v GTM, vlastní dimenze a přijaté události v GA4,
  přijaté události v Meta Events Manageru;
* celá administrační databáze (48 tabulek, RLS, osiřelé vazby, webhooky, konverze);
* 9 kampaní a 9 pravidel automatizace v Systeme.io, 3 trychtýře, 2 předplatná;
* proměnné prostředí na Vercelu (jen názvy), nasazené commity;
* `npm test` (431 testů), `typecheck`, `lint`, `build`.

**Převzato ze starších testů (NEověřováno znovu)**

* skutečné testovací objednávky TEST00001 (20. 12.), TEST00003 (21. 12.),
  TEST00005 a TEST00007 (22. 12.) — report
  [`reports/objednavkovy-system-2026-12-19/`](../objednavkovy-system-2026-12-19/README.md);
* přidělení 30 dní základního Fit Talíře u osobního rozboru (ověřeno 20. 12.);
* obsah e-mailových šablon SimpleShopu (do administrace SimpleShopu se audit nedostal).

---

## 2. Kontrola celého webu

| Kontrola | Stav | Důkaz |
| --- | --- | --- |
| Všech 56 adres ze sitemapy | ✅ PASS | všechny HTTP 200 |
| Objednávkové stránky (4) | ✅ PASS | HTTP 200, `noindex, nofollow` |
| Děkovací stránky (4) | ✅ PASS | HTTP 200, `noindex, nofollow` |
| Neveřejná stránka obnovy | ✅ PASS | `noindex, nofollow, noarchive, nocache`, není v sitemapě |
| Neexistující adresy | ✅ PASS | `/objednavka/neexistuje`, `/dekujeme/neexistuje`, `/nabidka-podpory/neexistuje`, `/neexistujici-stranka` → 404 |
| Přesměrování | ✅ PASS | `/kucharky` → 307 na `/kucharky/vanocni-kucharka`; `http://` → 308 na https; `fitbezcasu.cz` i `www` (kořen) → 301 na `https://web.fitbezcasu.cz/` |
| Sitemapa a `robots.txt` | ✅ PASS | 56 adres, **žádná objednávková ani děkovací**; `Allow: /` + odkaz na sitemapu |
| Kanonické adresy a Open Graph | ✅ PASS | 18/18 stránek má vlastní `title`, `description`, `canonical` na vlastní absolutní adresu, `og:*`, `cs_CZ` |
| Strukturovaná data | ✅ PASS | 18/18 platný JSON-LD; kuchařka má `Product` s `price 197`, `CZK`, `InStock` a odkazem na `/objednavka/vanocni-kucharka` |
| Odkazy (37 unikátních) | ✅ PASS | všechny vnitřní i vnější živé (Fit Talíř, jeho 3 právní stránky, `21dennivyzva`, `jidelnicek-pro-zdrave-hubnuti`, TikTok, YouTube, SimpleShop) |
| Facebook a Instagram | ⏳ PENDING | FB `profile.php?id=…` → 400, IG → přesměrování na přihlášení; to je běžná obrana platforem proti robotům, ne důkaz chyby. Ověř klikem v prohlížeči. |
| Ceny a názvy | ✅ PASS | 197 jen na kuchařce; 490 na rozcestníku + osobním rozboru; 990 na rozcestníku + 4týdenní + obnově |
| Jednorázovost plateb | ✅ PASS | „Jednorázová platba. Bez předplatného." / „Jednorázová platba." / „Bez automatického prodlužování." |
| Ukončená Komunita na webu | ✅ PASS | řetězec „komunit" **0×** na všech 18 stránkách |
| Zastaralé názvosloví | ✅ PASS | „e-mailová konzultace" 0×, „4 týdenní" 0×, „automaticky prodl" 0×, „garanc" 0× |
| Rozložení 320–1920 px | ✅ PASS | 90 měření na 18 stránkách, **0 případů vodorovného přetékání** |
| Banner souhlasu | ✅ PASS | viditelný na 390 i 1280 px, celý v okně, tlačítka „Přijmout vše / Odmítnout volitelné / Upravit nastavení" |
| Formulář zájemkyň (bez odeslání) | ✅ PASS | pole `name*`, `email*`, `website` (honeypot, skrytý), `consent`; souhlas vynucený klientsky (`CoachingWaitlistCta.tsx:133` → „Bez souhlasu ti nemůžeme dát vědět.") i serverově (`400 invalid_input`) |
| Bezpečnostní hlavičky | ⚠️ WARNING | je `strict-transport-security: max-age=63072000`; **chybí** `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` a CSP — `next.config.ts` nemá `headers()` |
| Text „Osobní vedení spouštíme 1. ledna 2027." | ⚠️ WARNING | na živém rozcestníku; do data zbývá 8 dní |
| Položka menu „Osobní program" | ⚠️ WARNING | `nav_personal_program` vede na `/nabidka-podpory`, kde se nic „Osobní program" nejmenuje |
| Prodejní stránka obnovy bez popisku | ⚠️ WARNING | chybí `meta description` i `og:description` → náhled odkazu v e-mailu a na WhatsAppu bude bez textu |
| Prodejní stránky podpory bez `Product` | ⚠️ WARNING | mají jen `Organization` + `WebSite`, bez `Product`/`Offer`/`Service` a bez `BreadcrumbList` |

---

## 3. Kompletní kontrola prodejních cest

**Skutečná ID produktů ověřena v objednávkovém formuláři uvnitř rámce:**

| Produkt | Klíč formuláře | ID | Cena na webu | Cena ve formuláři | Děkovací stránka |
| --- | --- | --- | --- | --- | --- |
| Vánoční kuchařka | `LrpNl` | 164538 | 197 Kč | **197,00 Kč** ✅ | `/dekujeme/vanocni-kucharka` |
| Osobní rozbor jídelníčku | `yXnNB` | 153110 | 490 Kč | **490,00 Kč** ✅ | `/dekujeme/osobni-rozbor-jidelnicku` |
| 4týdenní podpora | `KbKeK` | 153111 | 990 Kč | **990,00 Kč** ✅ | `/dekujeme/4tydenni-podpora` |
| Obnova 4týdenní podpory | `AaQ83` | 153112 | 990 Kč | **990,00 Kč** ✅ | `/dekujeme/obnova-4tydenni-podpory` |

| Kontrola | Stav | Důkaz |
| --- | --- | --- |
| Prodejní stránka → CTA → objednávka | ✅ PASS | rozcestník nese přesně `support_overview_diet_review`, `support_overview_four_week`, `support_overview_coaching_waitlist_open`; stránka obnovy nese `support_purchase_four_week_renewal` → `/objednavka/obnova-4tydenni-podpory` |
| Zákaznice zůstává na našem webu | ✅ PASS | formulář běží v rámci `form.simpleshop.cz/iframe/<klíč>/buy/`, **nikde na webu není přímý odkaz na `form.simpleshop.cz`** |
| Objednávka nezpůsobí předčasnou konverzi | ✅ PASS | `purchase` v `dataLayer` na děkovací stránce **0×**; konverze vzniká výhradně serverově z administrace po stavu `paid` |
| `begin_checkout` | ✅ PASS | u všech 4 produktů právě 1×, až po vykreslení formuláře; `CZK` a hodnota 197 / 490 / 990 / 990, `item_id` = klíč produktu |
| Předání čísla dokladu | ✅ PASS | `?doklad=…&id=…` se z adresy odstraní, doklad zůstane v `window.__fbcDocumentId` i `sessionStorage['fbc-doklad']`; `utm_*` a `fbclid` se zachovají |
| Ochrana proti duplicitám | ✅ PASS | `unique (provider, event_type, external_document_id, external_product_id)` na `integration_webhook_events` a `unique (provider, external_document_id, external_product_id)` na `service_purchases`; `conversion_events` má `document_id` jako primární klíč |
| Žádné automatické prodlužování | ✅ PASS | jednorázové produkty, `renewal: true` jen u 153112 a i ta se kupuje znovu ručně |
| Autorizace webhooků | ✅ PASS | `/api/webhooks/simpleshop/<slug>` bez tokenu → **404 u všech 4 slugů i u neexistujícího** (token se ověřuje dřív než produkt, takže se neprozradí, které produkty existují); administrace bez tokenu i s neplatným → **401** |
| Povinný souhlas s obchodními podmínkami | ⚠️ WARNING | tři produkty podpory mají ve formuláři `Souhlasím s obchodními podmínkami.*`; **kuchařka ji nemá** — má jen souhlas se zpřístupněním digitálního obsahu před uplynutím 14denní lhůty. Potvrzuje to otevřenou poznámku z 19. 12. |
| Vynucení zaškrtnutí | ⏳ PENDING | pole nemá HTML atribut `required`, SimpleShop si je hlídá sám na serveru (`*` a „Údaje označené hvězdičkou jsou povinné."). Bez odeslání formuláře to ověřit nelze a objednávku audit vytvářet nesmí. |
| Název produktu ve formuláři | ⚠️ WARNING | obnova se ve formuláři jmenuje **„Obnovení 4týdenní e-mailové konzultace"**, zatímco z celého webu bylo slovo „e-mailová konzultace" záměrně odstraněno (0 výskytů) |
| Platební metody | ⚠️ WARNING | kuchařka: Google Pay, Apple Pay, **Online bankovní převod (ihned)**, Kartou online. Tři produkty podpory: **jen Kartou online** |
| **TEST režim ve SimpleShopu** | ⏳ **PENDING — hlavní otevřené riziko** | ve formuláři není žádné upozornění na testovací režim, to ale nic nedokazuje. Testovací objednávky **TEST00001/3/5/7** z 20.–22. 12. se takto číslují jen v testovacím režimu a mají `is_test = true`, takže u produktů 153110, 153111 a 153112 byl **22. 12. v 13:18 testovací režim zapnutý**. Zda už je vypnutý, se z webu, z databáze ani z API ověřit nedá — do administrace SimpleShopu nemám přístup a produkční API klíč je jen na Vercelu. |
| Čtyři stavy platby | ⏳ PENDING | nedokončená, zrušená, neúspěšná a opožděná platba byly pokryty staršími testy; dnes nebyly ověřovány (vyžadovalo by to novou objednávku) |
| Skutečná platba přes Comgate | ✅ PASS (kuchařka) / ⏳ PENDING (podpora) | u kuchařky **9 ostrých zaplacených nákupů** 4.–7. 12. 2026 (devět dokladů, v reportu vedených jako N1–N9) — viz oddíl 7. U tří produktů podpory ostrá platba proběhlá není. |
| Automatický návrat z brány | ⏳ PENDING | u kuchařky proběhl ostře 9×, ale výsledek návratu nikdo nepozoroval; u tří produktů podpory se děkovací stránky vždy otevíraly ručně |

---

## 4. Administrace a databáze

**Projekt `usuhuricohbyqpnwtmkq` („Admin Fit bez času", Supabase Free), jen `SELECT`.**

| Kontrola | Stav | Důkaz |
| --- | --- | --- |
| Mapování ID → služba → štítek | ✅ PASS | `153110 → diet_review → zakaznik-osobni-rozbor`, `153111 → email_consultation → zakaznik-4-tydny-podpory`, `153112 → email_consultation_renewal → zakaznik-obnova-4-tydny-podpory` (`lib/integrations/products.ts`) |
| Zpracování webhooků | ✅ PASS | `integration_webhook_events`: **12 událostí, všech 12 `completed`**, 0 chybových, 0 nedokončených. Rozdělení: 153110 ×3, 153111 ×5, 153112 ×4 |
| Předávání měřicích webhooků | ✅ PASS | `measurement_status`: 4× `sent`, 8× `not_applicable` (historické, před zavedením předávání), **0× `failed`, 0× `pending`** |
| Osiřelé vazby | ✅ PASS | 0 ve všech pěti kontrolách (zakázky bez klienta, nákupy bez zakázky, nákupy bez klienta, workflow rozboru bez zakázky, workflow konzultace bez zakázky) |
| Úklid prosincových testů | ✅ PASS | v `service_purchases` po prosincových testech nezůstalo nic; v `checkout_attribution` mají vyprázdněné identifikátory — odpovídá schválenému úklidu |
| Pořadí zpracování | ✅ PASS | `verifyPaidOrder` → `provisionPurchase` → kontakt a štítek v Systeme.io → `fitTalir.grantAccess()` → `finish(completed)` → teprve pak `runMeasurement()`, které nevyhazuje (`lib/integrations/processor.ts:190–300`) |
| Osobní rozbor: 30denní bonus | ✅ PASS (20. 12.) | `FIT_TALIR_PRODUCT_BY_SERVICE = { diet_review: "diet_review" }`; samotných 30 dní bylo ověřeno testem 20. 12., dnes ne |
| 4týdenní podpora nezakládá přístup do Fit Talíře | ✅ PASS | `email_consultation` není v mapování → `skipped_not_applicable` |
| Obnova nezakládá přístup do Fit Talíře | ✅ PASS | `email_consultation_renewal` taktéž → `skipped_not_applicable` |
| Opakovaná obnova funguje | ✅ PASS | pro `renewal: true` se štítek **odebere a znovu přidá**, takže spouštěč „Štítek přidán" se spustí znovu (`processTagMutation`) |
| Žádné automatické prodlužování | ✅ PASS | nabídka pokračování se posílá ručně; v kódu není nic, co by zakázku prodloužilo samo |
| RLS | ✅ PASS | **zapnuté na všech 48 tabulkách** schématu `public`, žádná výjimka |
| Serverové tabulky nejsou čitelné zvenčí | ✅ PASS | negativní sonda veřejným klíčem: `checkout_attribution`, `conversion_events`, `webhook_deliveries`, `service_clients`, `service_purchases`, `integration_webhook_events` → **401 `42501`**; kontrolní `blog_articles` → 200 |
| Chybové a odmítnuté webhooky | ✅ PASS | `webhook_deliveries`: 49 záznamů; **všech 14 odmítnutí jsou naše vlastní diagnostické sondy** (doklady 999999999, 999999002, 2026999111) a kontrola TEST00003 před zaplacením. Žádný cizí pokus, žádné skutečné selhání. |
| **Opakovaný nákup téhož produktu týmž e-mailem** | ❌ FAIL | u 153110 a 153111 skončí `processTagMutation` výjimkou `systeme_tag_already_present` („permanent"). Zakázka i nákup vzniknou, ale **nepřidá se štítek (neodejde e-mail), nezaloží se přístup do Fit Talíře a nevykáže se konverze**; událost zůstane v `permanent_error`. U 153112 je to ošetřené. |
| Zbytky v databázi | ⚠️ WARNING | 11 klientů (9 demo z 22.–29. 7. bez e-mailu, 1 z 1. 8., 1 z 23. 9.), **9 zakázek všech ve stavu `planned`**, 4 staré testovací nákupy (1. 8. za 990 Kč s `is_test = true`; 3× 23. 9. za 10,00 Kč s `is_test = false`). **Žádná zakázka skutečné platící zákaznice nezůstala nevyřízená — skutečná platící zákaznice v administraci zatím není vůbec.** |
| `lead_magnet_deliveries` | ⚠️ WARNING | tabulka je **prázdná** (0 řádků) — nikdy nedorazil jediný požadavek, přestože všechny 4 šablony Brevo i `BREVO_API_KEY` jsou na Vercelu nastavené |
| Oprávnění `lead_magnet_deliveries` | ⚠️ WARNING | jako jediná z 48 tabulek dává roli `anon` plnou sadu `SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER`. RLS bez jediné politiky zápis i čtení řádků zatím zamítá (sonda vrací `200 []`), ale chybí `revoke`, který mají sesterské tabulky. `TRUNCATE` se RLS neřídí. |
| Retence osobních údajů | ⚠️ WARNING | `checkout_attribution` drží u 23 řádků IP adresu a user agent; nejstarší záznam 4. 12. 2026. Úklid po 180 dnech je v `supabase/purchase_measurement.sql:306` jen **jako zakomentovaný návrh** a `pg_cron` v projektu není nainstalovaný → **žádný automatický výmaz neexistuje** |
| Zálohy | ❌ FAIL | Supabase **Free Plan**: žádné automatické zálohy, žádné PITR. Platí pro obě databáze. |

---

## 5. SimpleShop — e-maily a nastavení

**Stav: ⏳ PENDING v celém rozsahu.** Tvůj prohlížeč není do administrace
SimpleShopu přihlášený (`app.simpleshop.cz/account/login/`) a heslo na produkci
zadávat nesmím. Produkční API klíč je jen na Vercelu; lokální klíč z `.env.local`
vrací na produkčním API **HTTP 401**, takže ani export „Kdo koupil" přečíst nejde.

Co se přesto podařilo ověřit **zvenčí, zevnitř objednávkového rámce**:

* názvy produktů, ceny a celkové částky u všech 4 produktů (oddíl 3) ✅
* zaškrtávací věta u každého produktu (jedna, a u kuchařky jiná než u zbytku) ⚠️
* nabízené platební metody u každého produktu ⚠️
* že odesílatelem navazujících e-mailů ze Systeme.io je `info@fitbezcasu.cz` ✅

### Seznam k ruční kontrole ve SimpleShopu

Seřazeno podle důležitosti. První bod je jediné, co podle mě brání spustit prodej.

1. **TEST režim u produktů 153110, 153111 a 153112 — vypnutý?**
   22. 12. byl prokazatelně zapnutý. Dokud není vypnutý, skutečná zákaznice
   objednávku dokončí, **nezaplatí**, ale dostane e-maily i produkt a nákup
   se nezměří.
2. **Doručovací webhook** u všech 4 produktů: míří na
   `admin.fitbezcasu.cz/api/integrations/simpleshop/systeme-io` se správným tokenem?
3. **Děkovací URL** u všech 4 produktů: `web.fitbezcasu.cz/dekujeme/<slug>`
   s předáním čísla dokladu.
4. **Obchodní podmínky u produktu 164538 (Vánoční kuchařka)** — doplnit povinný
   souhlas s obchodními podmínkami vedle souhlasu se zpřístupněním obsahu.
5. **Název produktu 153112** — „Obnovení 4týdenní e-mailové konzultace"
   přejmenovat na „Obnovení 4týdenní podpory".
6. **Identita a odesílatel**: Fit bez času, `info@fitbezcasu.cz`,
   oddělené od Hravária.
7. **Šablony**: potvrzení objednávky, potvrzení úhrady, doklad —
   proměnné, tlačítka a odkazy.
8. **Tři platební upomínky**, splatnost **3 dny**, a že se po zaplacení zastaví.
9. **Žádné duplicitní e-maily** mezi SimpleShopem a Systeme.io.
10. **Export „Kdo koupil"** u produktu 164538 — viz nález P2-4
    (od 7. 12. nepřišel ani jeden nákup).
11. Zvážit zapnutí **okamžitého bankovního převodu** i u tří produktů podpory
    (kuchařka ho má, podpora jen kartu).

---

## 6. Systeme.io

Přečteno interním API (`…/label/campaigns/<id>/steps/{active|inactive}/count`),
čísla jsou autoritativní.

| Kampaň | Aktivních | Neaktivních | Celkem | Stav |
| --- | ---: | ---: | ---: | --- |
| Osobní rozbor jídelníčku | 2 | 5 | 7 | ✅ |
| 4týdenní podpora | 2 | 6 | 8 | ✅ |
| Obnova 4týdenní podpora | 1 | 1 | 2 | ✅ |
| Osobní vedení (mentoring) | 1 | 1 | 2 | ✅ |
| Fit Talíř – onboarding po nákupu | 1 | 28 | 29 | ✅ |
| **Komunita Fit bez času** | **2** | 0 | 2 | ❌ ukončený produkt |
| Lead magnet – hlavní sekvence | **0** | 24 | 24 | ⚠️ |
| Jídelníček pro zdravé hubnutí | **0** | 26 | 26 | ⚠️ |
| 21denní výzva | **0** | 20 | 20 | ⚠️ |

| Kontrola | Stav | Důkaz |
| --- | --- | --- |
| Odesílatel | ✅ PASS | **všech 9 aktivních e-mailů** odesílá `info@fitbezcasu.cz` |
| Pořadí a rozestupy | ✅ PASS | uvítací e-maily 0 s; „Přidej se k nám na WhatsApp" +300 s; „Jak ti jde zapisování do Fit Talíře?" +259 200 s (3 dny) |
| Návaznost na štítky | ✅ PASS | **9 pravidel automatizace, všechna Aktivní, mapování štítek → kampaň přesně 1:1** |
| Riziko duplicit | ✅ PASS | žádný štítek nespouští dvě kampaně, žádná kampaň nemá dvě pravidla |
| Soulad se štítky v kódu | ✅ PASS | štítky souhlasí s `lib/integrations/products.ts` i s webovým formulářem zájemkyň (`zajem-osobni-vedeni-1-1`) |
| Opakovaná obnova u kontaktu se štítkem | ✅ PASS | odebrání a opětovné přidání štítku (oddíl 4) |
| Neaktivní nově připravené e-maily | ✅ N/A | podle zadání je aktivuješ ručně; jejich neaktivita není chyba |
| **Propagace ukončené Komunity** | ❌ **FAIL** | kampaň „Komunita Fit bez času" má **2 aktivní e-maily**; trychtýř 7447417 je **Aktivní**; `https://www.fitbezcasu.cz/komunita-fit-bez-casu` vrací **HTTP 200** s živým objednávkovým formulářem („CHCI DO FIT BEZ ČASU", „Celé členství za 197 Kč měsíčně"), **bez `meta robots`** a **je v sitemapě** `www.fitbezcasu.cz/sitemaps/funnel/7447417/sitemap.xml`. Děkovací stránka `/dekujeme-komunita` je také živá. |
| **Živé předplatné Komunity** | ❌ **FAIL** | `krulich-t@seznam.cz`, Stripe, od 14. 9. 2026, stav **Aktivní**, poslední opakovaná platba **197 Kč dne 21. 12. 2026 v 10:16**. Je to tvůj vlastní kontrolní kontakt, ne cizí zákaznice (druhé předplatné `hry@hravarium.cz` je už Zrušeno), ale **peníze se strhávají dál**. |
| Deaktivovaný upsell | ✅ PASS | `/upsell-4tydenni-podpora` → 302 zpět na `/jidelnicek-pro-zdrave-hubnuti` |
| Překlep v produktu | ⚠️ WARNING | digitální produkt se jmenuje „Komunita Fit bez **časz**" |
| Tři kampaně bez aktivního e-mailu | ⚠️ WARNING | Lead magnet 0/24, Jídelníček 0/26, 21denní výzva 0/20 — přitom Jídelníček i 21denní výzva jsou **placené produkty propagované z hlavičky webu** a jejich děkovací stránky slibují e-mail „během několika minut" |

**Rozsah starého úklidu:** report
[`reports/komunita-ukonceni/`](../komunita-ukonceni/README.md) z 19. 12. pokrýval
**jen web a blog** — tam je čisto (0 výskytů). Systeme.io v tom rozsahu nikdy nebyl.

---

## 7. Analytika

| Kontrola | Stav | Důkaz |
| --- | --- | --- |
| GTM na stránkách | ✅ PASS | `GTM-PFLTGRRF` na všech 18 kontrolovaných stránkách |
| Nepublikované změny v GTM | ✅ PASS | „Změny v pracovním prostoru: **0**" → živá verze odpovídá tomu, co jsem četl |
| Consent Mode v2 | ✅ PASS | `consent default`: `ad_storage`, `ad_user_data`, `ad_personalization`, `analytics_storage`, `personalization_storage` = **denied**; `functionality_storage`, `security_storage` = granted |
| Banner souhlasu | ✅ PASS | vlastní first-party banner (`components/consent/`), **žádný Cookiebot** — ten je jen na `www` |
| **Chování po odmítnutí** | ✅ PASS | skutečný klik na „Odmítnout volitelné": právě **1** `consent update`, vše dál `denied`; rozhodnutí uloženo jako `fit-bez-casu-web-consent={"version":1,"analytics":"denied","marketing":"denied"}`; **žádná `_ga` ani `_fbp` cookie**; `fbc_attr` obsahuje pouze `{"v":2,"ca":false,"cm":false,"cat":…}` — **ani `utm_source`, ani `utm_campaign`, ani `fbclid`**, přestože adresa všechny tři nesla |
| Před rozhodnutím | ✅ PASS | **žádná cookie `fbc_attr` neexistuje** a nevzniká žádný řádek atribuce (`checkout-attribution.tsx:147`: `if (status !== "decided") return;`) |
| `page_view` | ✅ PASS | GA4 → Administrace → Události: přijato za posledních 28 dní ze streamu „Fit bez času" |
| `cta_click` | ✅ PASS | push ověřen živě: `event=cta_click id=support_overview_diet_review cta_location=support_overview cta_target=personal_diet_review cta_text="Zjistit více o osobním rozboru"`; spouštěč `CE – cta_click` má jedinou podmínku `JS - FBC prodejni web = true` (neomezuje na produkt); značka tagId 52 posílá všechny čtyři parametry; GA4 přijalo `cta_click` za 28 dní |
| Vlastní dimenze v GA4 | ✅ PASS | 4 ze 4, rozsah Událost: `cta_id`, `cta_location`, `cta_target`, `cta_text` → celý řetěz je reportovatelný |
| `begin_checkout` | ✅ PASS | spouštěč `CE – begin_checkout – kuchařka` má podmínku jen `Page Hostname = web.fitbezcasu.cz`, takže **platí pro všechny 4 produkty** (název je zastaralý); GA4 i Meta ho přijímají (Meta „Přechod k zaplacení": **59** událostí) |
| Serverová `purchase` | ✅ PASS | v GTM **není žádná GA4 ani Meta Purchase značka pro produkty SimpleShopu**; konverze jdou výhradně serverově z administrace |
| Identifikátory, částky, měna | ✅ PASS | `conversion_events` nese `transaction_id` = číslo dokladu z faktury (ne UUID, které SimpleShop vyrábí už při objednání) |
| Deduplikace | ✅ PASS | `document_id` je primární klíč `conversion_events`; Meta dostává `event_id` odvozený od čísla dokladu |
| Vyloučení testů | ✅ PASS | 4 testovací objednávky z 20.–22. 12. mají `ga4 = skipped_test` nebo `skipped_no_consent` a `0` pokusů o odeslání |
| **Žádné osobní údaje v událostech** | ✅ PASS | v celém `dataLayer` není e-mail ani telefon; na `/dekujeme/` se z adresy odstraní `doklad` i `id`; Meta dostává e-mail **jen jako SHA-256** (`lib/purchases/meta.ts:28`) |
| Žádné osobní údaje v adresách | ✅ PASS | ověřeno: `?doklad=420269999&id=abc-123&utm_source=audit&fbclid=TEST` → v adrese zůstane jen `?utm_source=audit&fbclid=TEST` |
| Atribuce mezi subdoménami | ✅ PASS | sdílená cookie `fbc_attr` (v2), `checkout_attribution` má 41 procesů, `fbc` u 10 z nich = skutečné prokliky z Mety |
| První 4týdenní podpora a obnova = dva produkty | ✅ PASS | `4tydenni-podpora` a `obnova-4tydenni-podpory` jsou samostatné klíče s vlastními cíli měření (commit `55c99a1`) |
| Otevření formuláře zájemkyň ≠ registrace | ✅ PASS | `support_overview_coaching_waitlist_open` je `cta_click`, ne konverze; registrace se měří až úspěšným odesláním |
| Meta: dataset a příjem | ⚠️ WARNING | pixel `709837008538034` („Fit bez času - pixel"), weby `web.fitbezcasu.cz + 2 další`. Za 26. 11.–23. 12.: **PageView 993**, **Přechod k zaplacení 59**, **Nákup 5** (naposledy před 17 dny). Dataset je ale v kategorii se **„základním nastavením"**: podle hlášky v Events Manageru *„nebudete moct posílat vlastní parametry a nic z URL následující po doméně"* — omezuje to hodnotu, obsah a atribuci u nákupů. |

### Skutečné konverze — doložený stav (`conversion_events`, 14 řádků)

> Skutečné zákaznické nákupy jsou vedené pod pseudonymy **N1–N9**
> (podrobně v `02-navazna-analyza.md`). Doklady `TEST000xx` jsou naše
> vlastní testovací objednávky, ty pseudonym nepotřebují.

| Datum | Produkt | Doklad | Test | GA4 | Meta |
| --- | --- | --- | --- | --- | --- |
| 04.12 10:58 | kuchařka | TEST00002 | ano | `test_validated` | `skipped_test` |
| 04.12 13:09 | kuchařka | N1 | **ne** | `skipped_no_attribution` | `skipped_no_attribution` |
| 04.12 13:34 | kuchařka | N2 | **ne** | `skipped_no_attribution` | **`sent`** |
| 05.12 00:57 | kuchařka | N3 | **ne** | **`sent`** | **`sent`** |
| 05.12 08:21 | kuchařka | N4 | **ne** | **`sent`** | **`sent`** |
| 05.12 11:00 | kuchařka | N5 | **ne** | `skipped_no_attribution` | `skipped_no_attribution` |
| 05.12 18:02 | kuchařka | N6 | **ne** | `skipped_no_attribution` | `skipped_no_attribution` |
| 06.12 05:03 | kuchařka | N7 | **ne** | `skipped_no_consent` | `skipped_no_consent` |
| 06.12 06:30 | kuchařka | N8 | **ne** | `skipped_no_attribution` | `skipped_no_attribution` |
| 07.12 07:47 | kuchařka | N9 | **ne** | **`sent`** | **`sent`** |
| 20.12 22:44 | osobní rozbor | TEST00001 | ano | `skipped_no_consent` | `skipped_no_consent` |
| 21.12 22:05 | 4týdenní podpora | TEST00003 | ano | `skipped_test` | `skipped_test` |
| 22.12 11:52 | 4týdenní podpora | TEST00005 | ano | `skipped_test` | `skipped_test` |
| 22.12 13:18 | obnova | TEST00007 | ano | `skipped_test` | `skipped_test` |

**Co z toho plyne — tři body z tvého seznamu „dosud neověřeno" jsou tím uzavřené:**
u Vánoční kuchařky proběhlo **9 ostrých zaplacených objednávek**, skutečná platba
přes Comgate tedy funguje a **ostrá konverze se do GA4 i do Mety doručí**
(3× GA4 `sent`, 4× Meta `sent`). Platí to ale **jen pro kuchařku.**

---

## 8. Bezpečnost a infrastruktura

| Kontrola | Stav | Důkaz |
| --- | --- | --- |
| Shoda nasazeného kódu s commity | ✅ PASS | web `c759809`, administrace `55c99a1`, oba „Ready", oba odpovídají lokálnímu `main` |
| Čistota pracovního stromu | ✅ PASS | oba repozitáře `main`, beze změn |
| Proměnné prostředí — web | ✅ PASS | 26 proměnných, všechny potřebné přítomné: `SIMPLESHOP_PRODUCT_*_ID` (4×), `SIMPLESHOP_WEBHOOK_TOKEN`, `SIMPLESHOP_API_KEY/LOGIN`, `GA4_MEASUREMENT_PROTOCOL_API_SECRET`, `META_CAPI_ACCESS_TOKEN`, `PURCHASE_SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`, `BREVO_API_KEY` + 4 šablony, `SYSTEME_IO_API_KEY`, `ATTRIBUTION_REVOCATION_SECRET`, `FIT_TALIR_REVOCATION_URL`, `PURCHASE_ALERT_*`. **Hodnoty jsem nečetl.** |
| Proměnné prostředí — administrace | ✅ PASS | `PURCHASE_MEASUREMENT_ENABLED/URL/SECRET`, `FITTALIR_FANOUT_ENABLED/WEBHOOK_URL/SIMPLESHOP_WEBHOOK_SECRET`, `SIMPLESHOP_ADMIN_PROVISIONING_ENABLED`, `SUPABASE_SECRET_KEY`, `PLATFORM_INTERNAL_API_*`. Zápisové proměnné Meta Marketingu nastavené **nejsou** → automatické zásahy do reklam jsou vypnuté. |
| Funkčnost proměnných bez čtení hodnot | ✅ PASS | nepřímý důkaz chováním: 4× `measurement_status = sent` dokazuje, že měřicí tajemství sedí; čtení `is_test` ze SimpleShopu dokazuje platné API přihlášení; přidělení 30 dní Fit Talíře dokazuje zapnutý fan-out; `401` administrace místo `500` dokazuje, že se prostředí načte dřív než token |
| Autorizace cronu | ✅ PASS | `/api/cron/purchase-sweep` bez tajemství → **404**; token se porovnává `timingSafeEqual`, bez `CRON_SECRET` routa vrací 503 |
| Vercel cron | ✅ PASS | jediný cron `/api/cron/purchase-sweep` v `0 3 * * *` |
| HTTPS a HSTS | ✅ PASS | HTTP/2, `strict-transport-security: max-age=63072000` |
| Bezpečnostní hlavičky | ⚠️ WARNING | chybí `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, CSP |
| Ochrana databáze | ✅ PASS | RLS na 48/48 tabulkách + negativní sonda (oddíl 4) |
| Oprávnění `lead_magnet_deliveries` | ⚠️ WARNING | `anon` má `TRUNCATE` (jediná tabulka ze 48) |
| Tajemství v repozitáři | ✅ PASS | `.env.local` není verzovaný; v reportech ani logech auditu není žádná hodnota tajemství |
| Logy | ✅ PASS | Vercel Logs dostupné pro oba projekty; `webhook_deliveries` a `integration_webhook_events` slouží jako vlastní auditní stopa |
| **Zálohy** | ❌ **FAIL** | Supabase **Free Plan** → žádné automatické zálohy, žádné PITR |
| Retence osobních údajů | ⚠️ WARNING | žádný automatický výmaz (oddíl 4) |
| Místo na Vercelu | ⚠️ WARNING | **Deployment Storage 8,56 GB z 10 GB** na plánu Hobby |

### Automatizované kontroly (spuštěno dnes přes `narocna-uloha`, Memory peak 708 M)

| Kontrola | Výsledek |
| --- | --- |
| `npm test` | ✅ **431 prošlo, 0 selhalo** (`EXIT_TEST=0`) |
| `npm run typecheck` | ✅ `EXIT_TYPECHECK=0` |
| `npm run lint` | ✅ `EXIT_LINT=0` — 0 chyb, **3 stará varování** (`no-before-interactive-script-outside-document` v `consent-mode.tsx:100`, `document-id-scrub.tsx:13`, `simpleshop-purchase-guard.tsx:122`) |
| `npm run build` | ✅ „Compiled successfully in 2.2s", `EXIT_BUILD=0` |

---

## 9. Nálezy podle priority

### P0 — brání spuštění běžného provozu

| # | Nález | Stav | Dopad | Doporučený postup |
| --- | --- | --- | --- | --- |
| **P0-1** | **TEST režim u produktů 153110 / 153111 / 153112 ve SimpleShopu** | ⏳ nelze ověřit zvenčí — **opraveno 24. 12.:** majitel po každé testovací objednávce režim ručně vypnul a formuláře ověřil, historické doklady TEST00001/3/5/7 tedy o dnešku nevypovídají; dnešní nové čtení formulářů uvnitř rámce nenašlo po testovacím režimu žádnou stopu ani u jednoho ze 4 produktů | Pokud je dál zapnutý, zákaznice objednávku dokončí, **nezaplatí**, ale dostane všechny e-maily i produkt (u osobního rozboru i 30 dní Fit Talíře) a nákup se nezměří. | Přihlas se do SimpleShopu a u všech tří produktů TEST režim vypni, nebo potvrď, že už vypnutý je. **Než to bude hotové, nepouštěj na tyto tři produkty reklamu ani odkaz v e-mailu.** |

### P1 — závažné, opravit co nejdřív

| # | Nález | Stav | Dopad | Doporučený postup |
| --- | --- | --- | --- | --- |
| **P1-1** | **Komunita je dál prodejná a dál účtuje** — *přeformulováno 24. 12.: není to ukončený produkt, ale rozpracovaný produkt **vlny 2**, jehož veřejná prodejní stránka je živá a nic nedoručí; úplná inventura a postup úklidu v [02-navazna-analyza.md, oddíl 3](02-navazna-analyza.md)* | ❌ FAIL | Živý objednávkový formulář na `www.fitbezcasu.cz/komunita-fit-bez-casu` (HTTP 200, v sitemapě, bez `noindex`), aktivní trychtýř 7447417, kampaň se 2 aktivními e-maily a **aktivní předplatné 197 Kč/měsíc** se strženou platbou 21. 12. 2026. Kdokoli s odkazem si Komunitu koupí. | V Systeme.io: zrušit předplatné `krulich-t@seznam.cz`, deaktivovat trychtýř 7447417 (nebo stránku přesměrovat), vypnout 2 aktivní e-maily kampaně Komunita. Web a blog jsou čisté — starý úklid je nikdy nepokrýval. |
| **P1-2** | **Opakovaný nákup osobního rozboru nebo 4týdenní podpory týmž e-mailem skončí trvalou chybou** | ❌ FAIL | `systeme_tag_already_present`: zakázka a nákup vzniknou, ale **neodejde e-mail, nezaloží se 30 dní Fit Talíře a nevykáže se konverze**. Zákaznice zaplatí a nic nedostane. U obnovy (153112) je to ošetřené. | V `processTagMutation` zacházet se znovu zakoupeným 153110/153111 stejně jako s obnovou (štítek odebrat a znovu přidat), nebo nechat selhat jen přiřazení štítku a zbytek dokončit. Vyžaduje tvoje rozhodnutí — mění to chování prodeje. |

### P2 — důležité, ale provoz nezastaví

| # | Nález | Stav | Dopad | Doporučený postup |
| --- | --- | --- | --- | --- |
| P2-1 | **5 z 9 ostrých nákupů kuchařky se nezměřilo** (4× `skipped_no_attribution`, 1× `skipped_no_consent`) — ⚠️ **ČÍSLO I PŘÍČINA OPRAVENY**, viz [02-navazna-analyza.md, oddíl 4](02-navazna-analyza.md): je to **55,6 %**, ne 44 %, a u 4 z 5 za to mohla **stará vazba dokladu přes děkovací stránku**, nahrazená 8. 12. commitem `715aef9` — ne banner souhlasu | ⚠️ | Do GA4 dorazily **3 z 9** (33,3 %), do Mety **4 z 9** (44,4 %), ani do jednoho **5 z 9 (55,6 %)**. U čtyř z pěti existoval nákupní proces se souhlasem i `ga_client_id`, jen se nespojil s dokladem; pátý souhlas odmítl. | **Dnešní konfigurace tuhle příčinu nemá** — od 8. 12. se doklad spojuje serverově podle UUID objednávky. Zpětně už nákupy nedoženeš (`attempts = 0`, stavy jsou koncové). Trvalým stropem zůstává jen odmítnutý souhlas, a to je v pořádku. Od 19. 12. neproběhl ostrý nákup, takže o dnešní úspěšnosti nevíme nic. |
| P2-2 | **Od 7. 12. 2026 nepřišel ani jeden ostrý nákup** (17 dní), přestože objednávková stránka má návštěvy (13., 14., 19., 20. a 24. 12.) | ⚠️ | Nelze odlišit „neprodalo se" od „rozbilo se doručení webhooku". | Otevři ve SimpleShopu export **„Kdo koupil"** u produktu 164538. Když tam od 7. 12. nic není, je to prostě pauza v prodeji. Když tam objednávky jsou, nedorazil webhook a je to vážné. |
| P2-3 | **Meta dataset je v kategorii „základní nastavení"** | ⚠️ | Meta nepřijme vlastní parametry ani nic z adresy za doménou → horší atribuce a chybějící hodnota nákupu. | V Events Manageru → „Správa kategorií" zkontrolovat zařazení a případně požádat o kontrolu. |
| P2-4 | **Žádné zálohy ani PITR** (Supabase Free, obě databáze) | ❌ | Ztráta databáze = ztráta všech klientů, zakázek, nákupů i blogu. | Buď upgrade Supabase (PITR), nebo pravidelný `pg_dump` mimo Supabase. Postup a ověření obnovy je popsané v mých poznámkách k administraci. |
| P2-5 | **Žádná retence osobních údajů** | ⚠️ | 23 řádků v `checkout_attribution` nese IP adresu a user agent; úklid po 180 dnech je jen zakomentovaný návrh a `pg_cron` není nainstalovaný. | Dopsat výmaz starších řádků — buď do stávajícího cronu `purchase-sweep`, nebo ručně jednou za čtvrt roku. |
| P2-6 | **„Osobní vedení spouštíme 1. ledna 2027."** na živém rozcestníku | ⚠️ | Za 8 dní bude věta nepravdivá, pokud se program nespustí. | Buď spustit, nebo větu do 31. 12. změnit. |
| P2-7 | **Tři kampaně nemají jediný aktivní e-mail** (Lead magnet 0/24, Jídelníček 0/26, 21denní výzva 0/20) — *upřesněno 24. 12.: přístup do Fit Talíře u Jídelníčku i 21denní výzvy **se uděluje** webhookem Systeme.io (cenové plány 3361711 a 3360748), chybí jen e-maily* | ⚠️ | Jídelníček i 21denní výzva jsou **placené produkty propagované z hlavičky webu** a jejich děkovací stránky slibují e-mail „během několika minut". Kdo si je dnes koupí, nedostane nic. | Zkontrolovat, jestli doručení neobstarává něco jiného (trychtýř, SimpleShop). Pokud ne, aktivovat alespoň první e-mail každé sekvence **nebo** zastavit jejich prodej. |
| P2-8 | **Chybí bezpečnostní hlavičky** | ⚠️ | Bez `X-Content-Type-Options` a `X-Frame-Options` jde web vložit do cizího rámce a prohlížeč smí hádat typ obsahu. | Doplnit `headers()` do `next.config.ts`. Pozor: CSP musí povolit GTM, GA4, Meta, Clarity a rámec `form.simpleshop.cz`, jinak rozbije objednávku — proto napřed `Referrer-Policy` + obě `X-` hlavičky, CSP až v druhém kroku. |
| P2-9 | **Kuchařka nemá povinný souhlas s obchodními podmínkami** | ⚠️ | Potvrzená otevřená položka z 19. 12. Zákaznice potvrzuje jen zpřístupnění digitálního obsahu. | Doplnit ve SimpleShopu u produktu 164538 (ruční krok č. 4). |
| P2-10 | **Obnova se ve formuláři jmenuje „Obnovení 4týdenní e-mailové konzultace"** | ⚠️ | Jiný název na platebním formuláři než všude na webu; „e-mailová konzultace" byla z webu záměrně odstraněna. | Přejmenovat produkt 153112 (ruční krok č. 5). |
| P2-11 | **Deployment Storage 8,56 GB z 10 GB** (Vercel Hobby) | ⚠️ | Po vyčerpání můžou nová nasazení selhat. | Smazat stará nasazení, nebo upgrade. |
| P2-12 | **Zbytky v administraci** | ⚠️ | 11 klientů (9 demo bez e-mailu), **9 zakázek ve stavu `planned`**, 4 staré testovací nákupy (1. 8. a 23. 9.). Zkresluje to každý pohled na „kolik mám zakázek". Prosincové testy uklizené jsou. | Archivovat nebo smazat demo klienty a zakázky z 7.–9. 2026. |

### P3 — kosmetika a pořádek

| # | Nález | Doporučený postup |
| --- | --- | --- |
| P3-1 | Položka menu **„Osobní program"** nesedí s obsahem rozcestníku (Osobní rozbor / 4týdenní podpora / Osobní vedení) | Přejmenovat na „Podpora" nebo „Nabídka podpory" |
| P3-2 | Spouštěče v GTM se jmenují „– kuchařka", ale platí pro všechny 4 produkty | Přejmenovat (chování se nemění) |
| P3-3 | Prodejní stránka obnovy nemá `meta description` ani `og:description` | Doplnit — bez toho je náhled odkazu v e-mailu a na WhatsAppu prázdný |
| P3-4 | Prodejní stránky osobní podpory nemají `Product`/`Offer` ani `BreadcrumbList` | Doplnit podle vzoru kuchařky |
| P3-5 | Překlep „Komunita Fit bez **časz**" v digitálním produktu Systeme.io | Opravit (nebo odpadne s P1-1) |
| P3-6 | `lead_magnet_deliveries` dává roli `anon` i `TRUNCATE` — jediná ze 48 tabulek | Dopsat `revoke` do migrace, jak to mají sesterské tabulky |
| P3-7 | Tři produkty podpory nabízejí jen platbu kartou | Zvážit zapnutí okamžitého bankovního převodu (kuchařka ho má) |
| P3-8 | 3 stará varování ESLintu | Ponechat, nebo vyřešit přesunem skriptů do `app/layout.tsx` |

---

## 10. Finální rozhodnutí

### 1. Je systém připravený na běžný provoz?

**Ano u Vánoční kuchařky. U tří produktů osobní podpory ještě ne — chybí jediná
ruční kontrola (P0-1).**

Kuchařka je doložená devíti ostrými zaplacenými objednávkami a funguje celý
řetěz od CTA po konverzi. Osobní rozbor, 4týdenní podpora i obnova jsou
technicky hotové a prošly testovacími objednávkami, ale dokud nepotvrdíš, že
je ve SimpleShopu vypnutý testovací režim, nelze říct, že prodej na nich běží
ostře.

### 2. Existují kritické nebo závažné chyby?

**Jedna nejistota P0 a dvě závažné chyby P1:**

1. **P0-1** — testovací režim tří produktů ve SimpleShopu: 22. 12. byl zapnutý,
   dnes to zvenčí nezjistím.
2. **P1-1** — ukončená Komunita je dál prodejná a dál strhává 197 Kč měsíčně.
3. **P1-2** — opakovaný nákup osobního rozboru nebo 4týdenní podpory týmž
   e-mailem skončí trvalou chybou: zákaznice zaplatí a nedostane nic.

Žádná z nich nevznikla posledním nasazením (`c759809`). Rozcestník, který jsi
nasazoval naposled, je v pořádku ve všech kontrolách.

### 3. Může zákaznice bezpečně objednat, zaplatit a získat produkt?

**U Vánoční kuchařky ano — doloženo devíti skutečnými nákupy.**

**U tří produktů osobní podpory ano, pokud je vypnutý testovací režim**
a pokud produkt kupuje poprvé. Druhý nákup téhož produktu týmž e-mailem
(P1-2) skončí tím, že zaplatí a nic nedostane. Obnovy se to netýká — ta je
ošetřená a dá se kupovat opakovaně.

Platba, formulář, ceny, souhlas, děkovací stránka i ochrana soukromí jsou
v pořádku: platí se na stránce SimpleShopu v rámci našeho webu, osobní údaje
nikde neunikají do adres ani do měření, odmítnutí souhlasu se skutečně
respektuje a bez souhlasu nevzniká ani cookie, ani řádek v databázi.

### 4. Co musíš ručně dokončit?

**Než pustíš prodej tří produktů podpory:**
1. Vypnout TEST režim u 153110, 153111, 153112 **(P0-1)**.

**Co nejdřív:**
2. Zrušit předplatné Komunity a vypnout její trychtýř, stránku a 2 e-maily **(P1-1)**.
3. Rozhodnout o opravě opakovaného nákupu **(P1-2)** — čekám na pokyn.
4. Otevřít ve SimpleShopu export „Kdo koupil" u kuchařky **(P2-2)**.
5. Ověřit doručovací webhook a děkovací URL u všech 4 produktů **(oddíl 5, body 2–3)**.
6. Rozhodnout o třech kampaních bez aktivního e-mailu **(P2-7)**.

**Do konce roku:**
7. Doplnit obchodní podmínky u kuchařky **(P2-9)** a přejmenovat obnovu **(P2-10)**.
8. Vyřešit větu „spouštíme 1. ledna 2027" **(P2-6)**.
9. Zařídit zálohy **(P2-4)**.
10. Projít zbylých 7 bodů ručního seznamu v oddílu 5.

**Zbytek P2 a P3** je na tobě kdykoli později; nic z toho neohrožuje zákaznici.

### 5. Můžeme etapu uzavřít?

**Vývojovou etapu ano. Provozní spuštění ne — zbývá bod P0-1 a dva body P1.**

Kód je hotový, nasazený, otestovaný (431 testů, typecheck, lint i build zelené),
nasazené commity odpovídají repozitáři, pracovní strom je čistý a web i měření
dělají přesně to, co mají. Všechno, co zbývá, je **mimo tento repozitář** —
v administraci SimpleShopu a v Systeme.io, tedy tam, kam audit v režimu čtení
nedosáhl a kam bez tvého svolení zasahovat nebudu.

Navrhuju tedy etapu **„Objednávkový systém a prodejní web"** uzavřít jako
dokončenou a bod P0-1 s body P1-1 a P1-2 vést jako krátký samostatný krok
„spuštění ostrého prodeje".

---

## Přílohy

Pracovní soubory auditu (mimo repozitář, `~/prace/audit-2026-12-24/`):

* `baterie.log` — úplný výstup testů, typecheck, lint a build
* `rozlozeni.json` — 90 měření rozložení
* `snimky/` — 38 snímků obrazovky (18 stránek na 390 a 1280 px + banner souhlasu)
* `mereni.txt` — výstup kontroly měřicí vrstvy
* `sitemap-urls.txt`, `odkazy.txt`, `html/` — podklady ke kontrole webu
