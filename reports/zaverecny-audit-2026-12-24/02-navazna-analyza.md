# Navazující analýza k závěrečnému auditu

> **Pokračování z 24. 12. 19:20–20:40 je ve [03-plan-oprav.md](03-plan-oprav.md)**: postup deaktivace Komunity, postup testu T6, závislosti objednávkového systému a návrh opakování neúspěšného zpracování. Opravuje i tvrzení z oddílu 2, že `retryIntegrationEvent` nikdo nevolá — tlačítko v administraci existuje.

**Datum:** 24. 12. 2026, 18:10–19:05
**Navazuje na:** [README.md](README.md)
**Režim:** čtení. Jediná změna, kterou jsem provedl, je schválené smazání dvou
auditních řádků atribuce (oddíl 5). Nic jiného jsem neupravil, necommitoval
ani nenasadil.

---

## 0. Co se opravuje oproti prvnímu reportu

Tři věci z prvního reportu byly nepřesné nebo rovnou špatně. Mají vliv na to,
jak se rozhoduješ, takže je uvádím hned na začátku.

1. **„o 44 %" u nezměřených nákupů bylo chybně.** Správně: **5 z 9 = 55,6 %**
   nedorazilo ani do jednoho kanálu. Číslo 44,4 % je doručení do Mety (4 z 9).
   Máš pravdu.
2. **Příčinu nezměřených nákupů jsem určil špatně.** Napsal jsem, že za to může
   okamžik rozhodnutí o banneru souhlasu. Data i commit z 8. 12. ukazují něco
   jiného: u čtyř z pěti šlo o **starý způsob spojení dokladu s nákupním
   procesem přes děkovací stránku a `sessionStorage`**, který byl 8. 12.
   nahrazen. Podrobně v oddílu 4.
3. **Komunita Fit bez času není „ukončený produkt, který jde dál koupit".**
   V kódu Fit Talíře je vedená jako **vlna 2** — rozpracovaný produkt, jehož
   doručení se staví právě teď. Riziko je skutečné, ale jiné, a tím pádem
   i jiné řešení. Podrobně v oddílu 3.

K prvnímu reportu také doplňuji jeden zásah, který jsem přehlédl: audit vyrobil
**jeden řádek v `public.webhook_deliveries`** (24. 12. 17:39:40,
`link_rejected / rejected / no_checkout`) — odmítnutý pokus přihlásit smyšlený
doklad 420269999 při kontrole čištění adresy na děkovací stránce. Nic nevzniklo,
nic se neodeslalo. Nechal jsem ho být; je to auditní stopa o odmítnutí, ne data.

---

## 1. TEST režim SimpleShopu — nové ověření

Beru tvoji informaci: po každé testovací objednávce jste TEST režim ručně
vypnuli a formuláře ověřili. Historické doklady TEST00001/3/5/7 tedy opravdu
nedokazují nic o dnešku. **Ruším proto formulaci z prvního reportu**, že byl
TEST režim 22. 12. ve 13:18 „prokazatelně zapnutý" — prokazatelné je jen to,
že těch pět objednávek vzniklo v testovacím režimu.

### Co jsem dnes znovu změřil

Otevřel jsem všechny čtyři veřejné formuláře a přečetl je **zevnitř rámce**
(přes CDP, `Target.attachToTarget`), ne jen zvenčí:

| Produkt | ID | HTML formuláře | Zmínek o „test / sandbox / demo" | Cena | CSRF | Platební metody |
| --- | --- | ---: | ---: | --- | --- | --- |
| Vánoční kuchařka | 164538 | 47 303 B | **0** | 197,00 Kč | ano | Google Pay, Apple Pay, **bankovní převod**, karta |
| Osobní rozbor | 153110 | 45 512 B | **0** | 490,00 Kč | ano | jen karta |
| 4týdenní podpora | 153111 | 45 496 B | **0** | 990,00 Kč | ano | jen karta |
| Obnova podpory | 153112 | 45 540 B | **0** | 990,00 Kč | ano | jen karta |

Prohledal jsem celý dokument včetně atributů, skriptů a globálních proměnných
(`_simpleShop_store`, `_simpleShop_vfcVatType`, `SimpleShop`). Našel jsem jen
identifikátory produktů (`P:164538`, `P:153110`, …) a `vatType = nonVatPayer`,
`ownerCountryCode = CZ`.

### Závěr, který z toho plyne

**Veřejný formulář o testovacím režimu neříká nic — ani že je zapnutý, ani že
je vypnutý.** SimpleShop v něm testovací režim nijak neoznačuje. Nemůžu ho
tedy potvrdit ani vyvrátit; můžu jen potvrdit, že formuláře jsou živé, mají
správné ID, správnou cenu a funkční ochranu proti podvržení požadavku.

Stav v prvním reportu měním z „❌ zapnutý" na **⏳ neověřitelné zvenčí**.
S tvojí informací o ručním vypnutí a následné kontrole je pravděpodobné, že
je vypnutý; jako důkaz to ale neuvádím.

### Seznam produktů k ruční kontrole v administraci SimpleShopu

U každého produktu projdi těchto pět položek. Stačí jedno kolo.

| # | Produkt | ID | Co zkontrolovat |
| --- | --- | --- | --- |
| 1 | Vánoční kuchařka | **164538** | TEST režim vypnutý · doručovací webhook na `admin.fitbezcasu.cz/api/integrations/simpleshop/systeme-io` · děkovací URL `web.fitbezcasu.cz/dekujeme/vanocni-kucharka` · **doplnit povinný souhlas s obchodními podmínkami** · export „Kdo koupil" od 7. 12. |
| 2 | Osobní rozbor jídelníčku | **153110** | TEST režim vypnutý · webhook · děkovací URL `/dekujeme/osobni-rozbor-jidelnicku` · souhlas s podmínkami (je) · splatnost 3 dny a tři upomínky |
| 3 | 4týdenní podpora | **153111** | TEST režim vypnutý · webhook · děkovací URL `/dekujeme/4tydenni-podpora` · souhlas s podmínkami (je) · splatnost a upomínky |
| 4 | Obnova 4týdenní podpory | **153112** | TEST režim vypnutý · webhook · děkovací URL `/dekujeme/obnova-4tydenni-podpory` · souhlas s podmínkami (je) · **přejmenovat z „Obnovení 4týdenní e-mailové konzultace"** |

Společné (jednou za celý účet): identita a odesílatel `info@fitbezcasu.cz`,
šablony potvrzení objednávky / úhrady / dokladu, ukončení upomínek po platbě,
oddělení od Hravária, žádné duplicitní e-maily vůči Systeme.io.

---

## 2. `systeme_tag_already_present` — podrobná analýza

### 2.1 Kde přesně to spadne a co v tu chvíli už existuje

`processClaimedEvent` ([processor.ts:190](../../../admin-fit-bez-casu/lib/integrations/processor.ts))
jde v tomhle pořadí:

| # | Krok | Stav při opakovaném nákupu 153110 / 153111 |
| ---: | --- | --- |
| 1 | `getEvent`, kontrola produktu a `serviceKey` | ✅ projde |
| 2 | `verifyPaidOrder` proti API SimpleShopu | ✅ projde |
| 3 | `setVerifiedOrderNumber` | ✅ zapsáno |
| 4 | kontrola částky, měny a `isTest` | ✅ projde |
| 5 | **`provisionPurchase`** → klient, **zakázka**, **nákup** | ✅ **všechno vznikne** |
| 6 | `findExactTag`, `getContact` / `findOrCreateContact` | ✅ projde |
| 7 | **`processTagMutation`** | ❌ **vyhodí `systeme_tag_already_present` („permanent")** |
| 8 | `fitTalir.grantAccess()` | ⛔ nikdy se nespustí |
| 9 | `finish(completed)` | ⛔ nikdy |
| 10 | `runMeasurement` | ⛔ nikdy → **žádná konverze** |

Zákaznice tedy zaplatí, v administraci se jí korektně založí zakázka i nákup,
ale **nedostane e-mail, u osobního rozboru nedostane 30 dní Fit Talíře
a nákup se nevykáže do GA4 ani do Mety.** Událost zůstane v `permanent_error`.

### 2.2 Proč ta pojistka vůbec existuje

Není to opomenutí. Je to vědomé „selhat nahlas" a je na to i test
(`processor.test.ts:267`: *„fails closed when a first-purchase tag already
exists"*). Důvod stojí v samotné hlášce: **přidat štítek, který kontakt už má,
je v Systeme.io prázdná operace — spouštěč „Štítek přidán" se nespustí
a e-mail neodejde.** Kdyby se chyba jen spolkla, událost by se uzavřela jako
`completed`, konverze by se vykázala a nikdo by se nedozvěděl, že zákaznice
nic nedostala. To je horší než viditelná chyba.

**Proto nestačí chybu potlačit** — přesně jak píšeš. Potlačení by vyrobilo
tiché nedoručení.

### 2.3 Rozlišení nového nákupu od opakovaného doručení téhož webhooku

Tohle je už dnes vyřešené, a to na úrovni databáze, atomicky. `claimNew` volá
RPC `claim_systeme_webhook_event`, které dělá:

```sql
insert into public.integration_webhook_events (...)
on conflict (provider, event_type, external_document_id, external_product_id)
do nothing
```

* **Nový legitimní nákup** → nové `external_document_id` (nový doklad) →
  `insert` projde → nová událost s `mutation_phase = 'none'`.
* **Opakované doručení téhož webhooku** → konflikt → `do nothing` → pokračuje
  se `update`em, který zabere **jen** u události ve stavu `processing`
  s prošlou zápůjčkou (zotavení po pádu). Jinak se vrátí `claimed = false`
  a nezpracuje se nic.

**Z toho plyne klíčový závěr: pojistka `tagWasPresent` k ochraně proti
duplicitám nepřidává vůbec nic.** Duplicitu pozná číslo dokladu, a to
spolehlivě. Pojistka hlídá něco jiného — nedoručitelnost e-mailu — a u téhle
jediné věci selhává na legitimním opakovaném nákupu.

### 2.4 Co dělají jednotlivé scénáře dnes

Prověřeno čtením kódu a migrací, u obnov i doloženo daty ze Systeme.io.

| Scénář | Klient | Zakázka | Nákup | Štítek a e-mail | Fit Talíř | Konverze |
| --- | --- | --- | --- | --- | --- | --- |
| První osobní rozbor | ✅ | ✅ nová | ✅ | ✅ přidán | ✅ 30 dní | ✅ |
| **Opakovaný osobní rozbor** | ✅ | ✅ nová | ✅ | ❌ **nic** | ❌ **nic** | ❌ **nic** |
| První 4týdenní podpora | ✅ | ✅ nová | ✅ | ✅ přidán | N/A | ✅ |
| **Opakovaná 4týdenní podpora** | ✅ | ✅ nová | ✅ | ❌ **nic** | ❌ **nic** | ❌ **nic** |
| První obnova | ✅ | ✅ nová + naváže předchozí | ✅ | ✅ přidán | N/A | ✅ |
| **Druhá a další obnova** | ✅ | ✅ **funguje** | ✅ | ⏳ **neověřeno v praxi** | N/A | ✅ |

**Druhá a další obnova — proč zakázky fungují.** V `provision_simpleshop_purchase`
se předchozí workflow vybírá takto:

```sql
order by workflow.support_end_date desc, service_case.created_at desc, service_case.id desc
limit 1
for update of workflow
```

Vybere se tedy workflow s **nejpozdějším koncem podpory**, což je u druhé obnovy
workflow první obnovy — a to má `continuation_case_id` ještě prázdné. Nová
zakázka vznikne a naváže se na ni. Trigger
`service_cases_initialize_email_consultation` každé nové zakázce rovnou založí
vlastní workflow na **28 dní** (`support_end_date = start + 27`), takže řetěz
drží i u třetí a další obnovy. Souběh dvou obnov zároveň hlídá
`for update of workflow` a `continuation_case_id is null`; druhá skončí
kontrolovaně jako `previous_already_linked`.

**Druhá a další obnova — proč je štítek neověřený.** Kód pro `renewal: true`
štítek nejdřív odebere a pak znovu přidá, aby se spouštěč „Štítek přidán"
spustil znovu. V administraci štítků Systeme.io ale stojí u
`zakaznik-obnova-4-tydny-podpory`: **4 přidání, 0 odstranění.** Odebrání tedy
v produkci **nikdy neproběhlo** — všechny čtyři obnovy byly u svého kontaktu
první. Že opakované přidání štítku kampaň skutečně znovu spustí, je proto
zatím předpoklad, ne ověřený fakt.

### 2.5 Dvě věci navíc, které z analýzy vypadly

1. **Opakování událostí nemá žádný spouštěč.** `retryIntegrationEvent`
   ([processor.ts:340](../../../admin-fit-bez-casu/lib/integrations/processor.ts))
   je exportované, ale **nevolá ho žádná routa, žádný cron ani žádné tlačítko**
   — jediný cron administrace je `marketing/meta-sync`. Takže:
   * `retryable_error` (výpadek Systeme.io nebo SimpleShopu) **se nikdy
     nezopakuje**, i když se do `next_retry_at` zapíše čas;
   * `permanent_error` nejde zopakovat vůbec — `claim_systeme_webhook_retry`
     bere jen `status = 'retryable_error'`.

   Dnes to nikoho netrápí (všech 12 událostí je `completed`), ale je to díra
   v zotavení, která se projeví právě při prvním výpadku.

2. **Kontrolní bod provisioningu je idempotentní.** Když má událost
   `admin_provisioned_at` vyplněné, `provision_simpleshop_purchase` vrátí
   existujícího klienta, zakázku a nákup a nic nezdvojí. Prakticky to znamená,
   že **po opravě pojistky stačí zaseknutou událost znovu spustit a řetěz se
   dokončí** — žádná ruční oprava dat není potřeba. Dnes není zaseknutá žádná.

### 2.6 Navrhované řešení

**Varianta A — sjednotit chování s obnovou (doporučuji).**

V `processTagMutation` zacházet s opakovaným nákupem 153110 a 153111 stejně
jako s obnovou: když kontakt cílový štítek už má, **odebrat ho a znovu přidat**.
Rozhodovat se přitom nesmí podle `product.renewal`, ale podle toho, co se
opravdu děje — „štítek už tam je" je stejná situace u obnovy i u opakovaného
nákupu.

Konkrétně: podmínku

```ts
if (product.renewal && tagWasPresent && (phase === "none" || phase === "removal_started"))
```

změnit na `if (tagWasPresent && …)` bez ohledu na `renewal`, a pojistku
`systeme_tag_already_present` zrušit úplně — po téhle změně už nemůže nastat
stav, kdy se štítek jen „přidá naprázdno".

**Proč zrovna takhle:**

* Nic se nepotlačuje. Štítek se skutečně odebere a znovu přidá, takže spouštěč
  „Štítek přidán" dostane novou událost a e-mail odejde.
* Je to cesta, kterou obnova používá od začátku; nepřidává se nový mechanismus.
* Duplicitní doručení téhož webhooku je dál pokryté klíčem dokladu (2.3), takže
  zrušením pojistky se o ochranu proti duplicitám nepřichází.
* Fit Talíř zvládne opakování sám: na stejný doklad odpoví `duplicate`, na nový
  doklad udělí nový bonus, a `bonus_30_days` se u platící zákaznice
  **prodlužuje, nepřekrývá** (`lib/payments/simpleshop/products.ts:80–89`
  ve Fit Talíři).
* Konverze se vykáže správně sama — `conversion_events` má `document_id` jako
  primární klíč, takže nový doklad = nová konverze.

**Co varianta A nevyřeší:** zda Systeme.io po opětovném přidání štítku kampaň
skutečně znovu odešle kontaktu, který jí už jednou prošel. To je vlastnost
Systeme.io, ne naše, a platí to i pro dnešní obnovy (2.4). Proto k variantě A
patří ještě krok B.

**Krok B — ověřit znovuspuštění kampaně na vlastním kontaktu.**
Bez něj je varianta A postavená na nepotvrzeném předpokladu. Postup je
v oddílu 2.7, scénář T6.

**Varianta C — zamítám.** Nechat pojistku a jen pokračovat dál (štítek
nepřidat, ale událost dokončit) by vyrobilo přesně to tiché nedoručení, kterému
pojistka brání. Konverze by se vykázala u nákupu, který zákaznici nic nepřinesl.

### 2.7 Testovací scénáře

Automatizované (do `lib/integrations/processor.test.ts`, běží v `pnpm test`,
nic neodesílají):

| # | Scénář | Očekávaný výsledek |
| --- | --- | --- |
| T1 | 153110, kontakt **už má** `zakaznik-osobni-rozbor`, nový doklad | `removeTag` **a pak** `addTag`; stav `processed`; `grantAccess` zavoláno; `runMeasurement` zavoláno |
| T2 | 153111, kontakt už má `zakaznik-4-tydny-podpory`, nový doklad | totéž, ale `grantAccess` vrátí `skipped_not_applicable` |
| T3 | 153110, kontakt štítek **nemá** | `removeTag` **se nezavolá**, jen `addTag` (ochrana proti zbytečnému odebrání) |
| T4 | **Stejný doklad doručený dvakrát** | druhé doručení `claimed = false`, žádné volání Systeme.io, žádná druhá konverze, žádný druhý grant |
| T5 | Pád mezi `removeTag` a `addTag` (fáze `removal_started` / `addition_started`) | opakování dojde ke štítku přidanému právě jednou; `reconcileTagState` nesmí přidat druhý |
| T7 | Druhá obnova 153112 | vybere se workflow **první obnovy**, vznikne třetí zakázka, `continuation_case_id` se naváže, žádný `previous_already_linked` |
| T8 | Třetí obnova 153112 | totéž; datum začátku navazuje na konec předchozí podpory, ne na datum platby |
| T9 | Opakovaný nákup s `retryable_error` v Systeme.io uprostřed | událost zůstane `retryable_error`, zakázka a nákup se nezdvojí po opakování |

Ruční, na tvých vlastních kontaktech (ne na zákaznici):

| # | Scénář | Jak | Co měří |
| --- | --- | --- | --- |
| **T6** | **Znovuspuštění kampaně po opětovném přidání štítku** | Vezmi svůj testovací kontakt, který **už má** `zakaznik-osobni-rozbor`. V Systeme.io mu štítek **ručně odeber a znovu přidej.** Pak se podívej na kampaň „Osobní rozbor jídelníčku" → krok „Teď se podíváme na tvůj jídelníček…" a sleduj, jestli se zvýší **počet kontaktů u kroku** (dnes 0) a jestli e-mail dorazí. | Jediná věc, která rozhoduje, jestli varianta A opravdu doručí e-mail. **Pošle to e-mail na tvůj vlastní kontakt** — proto to nedělám já. |
| T10 | Opakovaný nákup od začátku do konce | Až bude T6 potvrzené a oprava nasazená: jedna testovací objednávka 153110 na QA kontakt, který štítek už má | Celý řetěz včetně 30 dní Fit Talíře a konverze |

Scénář T10 znamená novou testovací objednávku. Podle zadání ji nevytvářím
a nenavrhuju ji dělat dřív, než bude T6 jasné.

---

## 3. Komunita Fit bez času — úplná inventura

### 3.1 Nejdřív to, co mění zadání

V prvním reportu jsem Komunitu označil za **ukončený produkt, který jde dál
koupit**. Po dnešním čtení kódu Fit Talíře to tak nestojí. V
`lib/payments/systeme/products.ts:21–25` (Fit Talíř) je černé na bílém:

> *Deliberately absent: Komunita Fit bez casu (price plan 3367080). It is a
> recurring membership and belongs to **wave 2**. Until then its SALE_NEW is an
> unknown product and is answered with HTTP 200 + ignored_unknown_product,
> never with an app_access grant.*

A v `lib/payments/stripe/` se Komunita obsluhuje **právě teď** — poslední
commity jsou z dneška (`4d46f48`, `2a69a56`, 24. 12. 2026). Komunita tedy není
vypnutý produkt. Je to **rozpracovaný produkt vlny 2, jehož veřejná prodejní
stránka je mezitím živá**.

To riziko nezmenšuje, jen přesouvá: nebezpečí není „prodává se něco, co
neexistuje", ale **„prodává se něco, co ještě neumíme doručit"**. A tím pádem
je i jiné řešení — stránku schovat, dokud vlna 2 nedoběhne, místo produkt
zrušit. Rozhodnutí je tvoje; dole máš obojí.

### 3.2 Inventura

**a) Prodejní a objednávkové stránky**

| Co | Kde | Stav |
| --- | --- | --- |
| Prodejní / objednávková stránka | `https://www.fitbezcasu.cz/komunita-fit-bez-casu` | **HTTP 200**, živý formulář, „CHCI DO FIT BEZ ČASU", „Celé členství za 197 Kč měsíčně", **bez `meta robots`** |
| Děkovací stránka | `https://www.fitbezcasu.cz/dekujeme-komunita` | **HTTP 200**, bez `meta robots` |
| Sitemapa | `www.fitbezcasu.cz/sitemaps/funnel/7447417/sitemap.xml` | obsahuje **obě** adresy → je v hlavní sitemapě `www` |
| Trychtýř | Systeme.io, funnel **7447417**, 2 kroky | **Aktivní** |
| Prodejní web `web.fitbezcasu.cz` | 18 stránek | ✅ **čisto** — slovo „komunit" 0× |
| Blog | | ✅ čisto (úklid 19. 12.) |
| Fit Talíř | `app/`, `components/` | ✅ **žádný prodejní vstup** — jen FIT KOMPAS jako nástroj *pro členky* |

**b) Aktivní předplatná a budoucí automatické platby**

| Kontakt | Metoda | Od | Stav | Platby |
| --- | --- | --- | --- | --- |
| `hry@hravarium.cz` | Stripe | 14. 9. 2026 21:43 | **Zrušeno** / „Přístup odebrán" | — |
| **`krulich-t@seznam.cz`** | **Stripe** | 14. 9. 2026 11:15 | **Aktivní** | 14. 9. · 14. 10. · 16. 11. · **21. 12. 2026 10:16**, pokaždé 197 Kč |

* **Celkem strženo: 4 × 197 = 788 Kč.**
* Datum platby se posouvá (14. → 14. → 16. → 21.), takže **další platba vyjde
  zhruba na 21. 1. 2027** — to je tvoje lhůta.
* Oba kontakty jsou **tvoje vlastní** (David Krulich). V celém trychtýři jsou
  jen tyto dva prodeje → **Komunitu si nikdy nekoupila žádná skutečná
  zákaznice.** Zastavení prodeje tedy nikoho nepoškodí.

**c) Kampaně v Systeme.io**

Kampaň **1170580 „Komunita Fit bez času"**, 2 kroky, oba **aktivní**:

| Krok | Předmět | Zpoždění | Kontaktů | Odesílatel |
| --- | --- | ---: | ---: | --- |
| 5939662 | „Vítej v Komunitě Fit bez času 💙" | 0 s | 0 | `info@fitbezcasu.cz` |
| 6066237 | „🎁 Tvůj přístup do aplikace Fit Talíř" | 300 s | 2 | `info@fitbezcasu.cz` |

Žádný z nich neobsahuje odkaz na prodej. Druhý odkazuje na
`https://fittalir.fitbezcasu.cz/prihlaseni` a slibuje *„přístup do aplikace
Fit Talíř po celou dobu aktivního členství"*.

**d) Automatizační pravidla**

| Kde | Stav |
| --- | --- |
| Globální pravidlo „štítek `zakaznik-komunita-fit-bez-casu` → kampaň 1170580" | **Aktivní** |
| Pravidla na kroku trychtýře 24903376 | ✅ **žádná** |

**e) Štítky**

| Štítek | Prodeje celkem | Přidání | Odstranění |
| --- | ---: | ---: | ---: |
| `zakaznik-komunita-fit-bez-casu` | **813,00 Kč** | 2 | 1 |

Nejvyšší tržba na kontakt ze všech devíti štítků (406,50 Kč) — a celá z tvých
vlastních testů.

**f) Odkazy v ostatních e-mailech a produktech**

* **Všech 7 aktivních e-mailů mimo kampaň Komunity jsem přečetl** (kampaně
  1198852, 1195435, 1169939, 1169499 ×2, 1169498 ×2). Slovo „Komunit" se
  v každém z nich vyskytuje přesně 5×, pokaždé **jen ve slovníku rozhraní
  Systeme.io** („Vyhledejte nebo vyberte komunitu", „Otevřít komunitu"), nikdy
  v těle e-mailu. ✅ **Žádný aktivní e-mail Komunitu nepropaguje.**
* Neaktivních e-mailů je přes sto; ty jsem neprocházel. Riziko je v tom, že
  bys některý aktivoval a probudil tím odkaz na Komunitu. Před aktivací
  kterékoli sekvence ten jeden e-mail přečti.
* Stránky `/jidelnicek-pro-zdrave-hubnuti` a `/21dennivyzva` slovo „komunita"
  obsahují, ale jde o **jiné komunity** („komunita k jídelníčku", „komunita
  21denní výzva"). **Odkaz na trychtýř Komunity na nich není.** ✅
* Digitální produkt „Komunita Fit bez **časz**" (překlep) uděluje tři věci:
  štítek, komunitu „Komunita Fit bez času" a kurz **„Knihovna Fit bez času" ·
  Plný přístup**. Cenový plán: „Předplatné 197,00 Kč" (Systeme.io
  **3367080**, ve Stripu produkt `prod_Uz9wlTuXanJOmr`, cena
  `price_1TzBcrGJeOu12FxoT3BLqahP`).

### 3.3 Nález, který inventura odhalila navíc

U tvého aktivního předplatného `krulich-t@seznam.cz` stojí v kartě kontaktu:

* **Komunity: „Tento kontakt se nepřipojil k žádné komunitě."**
* **Kurzy: „Tento kontakt není zapsán do žádného kurzu."**

Přitom první e-mail slibuje *„Faktura, přístup do Komunity Fit bez času
a přístup do kurzu Fit bez času ti přijdou v samostatných e-mailech"* —
a v historii e-mailů toho kontaktu jsou jen **dva** e-maily, oba z 14. 9.
Tedy: **za 788 Kč dostal štítek a dva e-maily. Komunitu ani kurz nedostal.**

To je zároveň odpověď na otázku, co by se stalo cizí zákaznici: **zaplatila by
197 Kč měsíčně a nedostala by ani komunitu, ani kurz, ani (podle kódu vlny 2)
přístup do Fit Talíře.** Tohle je podle mě nejzávažnější zjištění celé
inventury a hlavní důvod stránku schovat.

### 3.4 Navrhovaný postup úklidu — ke schválení

Nic z toho jsem neudělal. Seřazeno podle naléhavosti; kroky 1–3 jsou vratné.

**Krok 1 — zastavit prodej (vratné, 5 minut).**
V Systeme.io u trychtýře 7447417 **deaktivovat cestu** objednávkového kroku.
Systeme.io má na to přímo volbu „Náhradní řešení → Neaktivní stránka"
(*„Tato stránka se zobrazí, když je cesta deaktivována"*). Nic se nemaže,
stačí přepnout zpět. Tím padne i zařazení v sitemapě.
*Nedoporučuju stránku jen přesměrovat ani dát `noindex`* — adresa by dál
přijímala objednávky.

**Krok 2 — rozhodnout o předplatném `krulich-t@seznam.cz` (do 21. 1. 2027).**
Tři možnosti, vyber jednu:

| | Co to udělá | Kdy to dává smysl |
| --- | --- | --- |
| **a)** Zrušit předplatné ve Stripu ke konci období | další platba 21. 1. už neproběhne, přístup doběhne do konce zaplaceného měsíce | Komunitu zatím neotvíráš |
| **b)** Nechat běžet | platí se dál 197 Kč/měsíc | Potřebuješ živé předplatné pro vývoj vlny 2 |
| **c)** Zrušit a vrátit poslední platbu | 197 Kč zpět | Chceš i peníze; vrácení řeš sám, já refundaci nedělám |

**Varianta (a) je podle mě správně** — vývoj vlny 2 se dá odzkoušet novým
testovacím předplatným, až na to přijde řada, a do té doby není důvod platit.
Rušit se musí **ve Stripu, ne v Systeme.io** — předplatné vzniklo přes Stripe
a v naší databázi vůbec není.

**Krok 3 — vypnout dva aktivní e-maily kampaně 1170580 (vratné, 2 minuty).**
Dokud produkt nic nedoručí, nemá smysl slibovat komunitu, kurz a Fit Talíř.
Pravidlo automatizace **nech aktivní** — bez e-mailů nic neodešle a až vlna 2
doběhne, zapneš jen e-maily.

**Krok 4 — před znovuotevřením (ne teď, ale ať to nezapadne).**
1. Dořešit vlnu 2 ve Fit Talíři, aby `SALE_NEW` cenového plánu **3367080**
   opravdu uděloval přístup (dnes odpovídá `ignored_unknown_product`).
2. Opravit, proč digitální produkt neudělil **komunitu ani kurz** (oddíl 3.3).
3. Opravit překlep „Komunita Fit bez **časz**".
4. Teprve pak znovu aktivovat cestu, e-maily a sitemapu.

**Co nedělat:** nemazat trychtýř, kampaň, štítek ani digitální produkt.
Je v nich historie dvou prodejů a 813 Kč tržby a po smazání je nedohledáš.
Deaktivace stačí.

---

## 4. Skutečné objednávky a měření

### 4.1 Původní konfigurace vs. dnešní — máš pravdu, že se liší

Všech devět ostrých nákupů padlo mezi 4. a 7. 12. Cesta nákupu se **hned
druhý den** změnila. Commity v `fit-bez-casu-web`:

| Datum | Commit | Co změnil na cestě nákupu |
| --- | --- | --- |
| **8. 12.** | `715aef9` | **spojení dokladu s atribucí podle UUID objednávky** |
| 8. 12. | `5f45808` | uložit UUID i procesu, který vzniká až beaconem |
| 8. 12. | `3148501` | zapisovat každý výsledek spoje podle UUID |
| 8. 12. | `7b35b7e` | hlídat poruchu měření, neukládat click ID bez souhlasu |
| 8. 12. | `de45e50` | ukládání UTM před souhlasem vedeno jako otevřený bod |
| 12. 12. | `b0bec61`, `bf51915`, `e2d5fbf`, `80818f7` | sdílená cookie `fbc_attr` na `.fitbezcasu.cz`, verze 2, relé odvolání souhlasu |
| 13. 12. | `da092fc` | číslo dokladu nesmí z děkovací stránky do měření |
| 19. 12. | `4a3d5fc` | **jednotný objednávkový systém pro všechny produkty** (vlastní stránky `/objednavka/<slug>`) |
| 20.–24. 12. | `42f857f`, `4a5ad52`, `1672d5b`, `b26218e`, `3a8c2d8`, `c759809` | texty, paleta, obnova s vlastním cílem měření, rozcestník |

Popis commitu `715aef9` říká příčinu přímo:

> *„Spojení už nestojí na tom, že se kupující vrátí na děkovací stránku a že jí
> cestou přežije `sessionStorage`. Ze sedmi skutečných objednávek 4. až 7. 12.
> to u tří neklaplo a konverze se neodeslala."*

**Devět ostrých nákupů tedy měří starou konfiguraci, ne dnešní.** To je
správná výhrada a v prvním reportu chyběla.

### 4.2 Upřesněná statistika devíti ostrých nákupů

Čteno dnes z `conversion_events` (`is_test = false`) a spárováno
s `checkout_attribution`.

> **Pseudonymy.** Devět skutečných zákaznických nákupů je vedeno jako
> **N1–N9** v pořadí, jak proběhly. Čísla dokladů v reportu nejsou;
> převodní tabulka není součástí repozitáře a dohledá se ve SimpleShopu
> podle data a času.

| Nákup | Datum | GA4 | Meta | Proces atribuce | Souhlas A / M | `ga_client_id` | `fbp` / `fbc` |
| --- | --- | --- | --- | --- | --- | --- | --- |
| N1 | 4. 12. | ❌ `skipped_no_attribution` | ❌ `skipped_no_attribution` | **žádný nenavázán** | — | — | — |
| N2 | 4. 12. | ❌ `skipped_no_attribution` | ✅ **`sent`** | navázán | ano / ano | **ne** | ne / ne |
| N3 | 5. 12. | ✅ **`sent`** | ✅ **`sent`** | navázán | ano / ano | ano | ano / ano |
| N4 | 5. 12. | ✅ **`sent`** | ✅ **`sent`** | navázán | ano / ano | ano | ano / ne |
| N5 | 5. 12. | ❌ `skipped_no_attribution` | ❌ `skipped_no_attribution` | **žádný nenavázán** | — | — | — |
| N6 | 5. 12. | ❌ `skipped_no_attribution` | ❌ `skipped_no_attribution` | **žádný nenavázán** | — | — | — |
| N7 | 6. 12. | ❌ `skipped_no_consent` | ❌ `skipped_no_consent` | navázán | **ne / ne** | ne | ne / ne |
| N8 | 6. 12. | ❌ `skipped_no_attribution` | ❌ `skipped_no_attribution` | **žádný nenavázán** | — | — | — |
| N9 | 7. 12. | ✅ **`sent`** | ✅ **`sent`** | navázán | ano / ano | ano | ano / ano |

**Odpovědi na tvoje čtyři otázky:**

| Otázka | Odpověď |
| --- | --- |
| Kolik doručeno do **GA4** | **3 z 9 = 33,3 %** (N3, N4, N9) |
| Kolik doručeno do **Meta Ads** | **4 z 9 = 44,4 %** (N2, N3, N4, N9) |
| Kolik **ani do jednoho** | **5 z 9 = 55,6 %** (N1, N5, N6, N7, N8) |
| Kolik alespoň do jednoho | 4 z 9 = 44,4 % |

**Konkrétní důvod u každého neodeslaného nákupu:**

| Nákup | Důvod | Dalo se to změřit? |
| --- | --- | --- |
| N1 | **Spoj dokladu s nákupním procesem se nepodařil.** Proces existoval, vznikl **04. 12. ve 13:07**, měl **oba souhlasy i `ga_client_id`**. Nákup byl ve 13:09. | **Ano.** Ztraceno spojením přes děkovací stránku. |
| N5 | Totéž. Proces **05. 12. v 10:58**, oba souhlasy, `ga_client_id`, `utm_source = facebook`. Nákup v 11:00. | **Ano.** |
| N6 | Totéž. Proces **05. 12. v 18:00**, oba souhlasy, `ga_client_id`, `utm_source = social`. Nákup v 18:02. | **Ano.** |
| N8 | Totéž. Proces **06. 12. v 06:27**, oba souhlasy, `ga_client_id`, `utm_source = facebook`. Nákup v 06:30. | **Ano.** |
| N7 | **Zákaznice souhlas odmítla.** Proces 06. 12. v 05:00 má `consent_analytics = false` i `consent_marketing = false`. | **Ne, a správně.** Zákonné chování, nemá se měnit. |
| N2 *(jen Meta)* | Proces navázán a souhlasy byly, ale **neobsahoval `ga_client_id`** — beacon odešel dřív, než značka GA4 stihla založit cookii. Measurement Protocol bez `client_id` odeslat nejde. Meta si vystačila s hashovaným e-mailem, proto u ní `sent`. | **Částečně.** |

Ke každému ze čtyř ztracených nákupů **existuje nákupní proces založený 2–3
minuty předtím, se souhlasem i identifikátory.** Čtyři z pěti nezměřených
nákupů tedy nebyly nezměřitelné — jen se nespojily. To potvrzuje, že příčinou
byla stará vazba přes děkovací stránku, a vyvrací moje původní vysvětlení
o banneru souhlasu.

Ještě dvě věci z dat:

* **`ga4_attempts` i `meta_attempts` jsou u všech devíti `0`.** Žádný nákup
  nebyl nikdy znovu odesílán — stavy `skipped_*` jsou koncové a denní sweep
  s nimi nic nedělá. Zpětně je tedy už nedoženeš.
* Mezi procesy ze 4. 12. jsou dva s `utm_source = test-claude` — to jsou
  tehdejší kontrolní běhy, ne zákaznice.

### 4.3 Co z toho platí pro dnešní konfiguraci

| Příčina | Platí i dnes? |
| --- | --- |
| Ztracený spoj dokladu a procesu (4 nákupy) | **Ne.** Od 8. 12. se spojuje serverově podle UUID objednávky z ověřeného dokladu (`X_vfjcssoid`); děkovací stránka je jen záloha. |
| Proces bez `ga_client_id` (1 nákup částečně) | **Částečně.** Řeší to `5f45808`, ale úplně vyloučit to nejde — beacon může odejít dřív, než GA4 založí cookii. |
| Odmítnutý souhlas (1 nákup) | **Ano, a je to v pořádku.** Dnes ověřeno živě: po odmítnutí nevznikne `_ga` ani `_fbp` a z `fbc_attr` zmizí `utm` i `fbclid`. |
| Bez rozhodnutí o banneru nevznikne proces | **Ano.** `checkout-attribution.tsx:147`: `if (status !== "decided") return;`. Není to příčina těch čtyř ztrát, ale je to strop měřitelnosti. |

**Pravdivé shrnutí:** o dnešní úspěšnosti měření nevíme nic — od poslední
změny objednávkového systému (19. 12.) neproběhl ani jeden ostrý nákup.
Předchozích 55,6 % je údaj o konfiguraci, která už neběží.

### 4.4 Postup porovnání SimpleShopu s databází od 7. 12. — bez nových objednávek

Produkční API klíč je jen na Vercelu; lokální klíč vrací proti produkčnímu API
**HTTP 401**, takže export přečíst nemůžu. Postup je proto takový, abys
tajemství nikam nekopíroval.

**Krok 1 — export ze SimpleShopu (ty, 2 minuty).**
Administrace SimpleShopu → produkt **164538 (Vánoční kuchařka)** → *Kdo koupil*
→ export CSV za období **7. 12. 2026 – dnes**. Totéž u 153110, 153111 a 153112.
Potřebuju jen sloupce **číslo dokladu, datum úhrady, částka, testovací režim**
— **ne** jméno a ne e-mail. Ulož do `~/prace/` a dej mi cestu; porovnání
dopočítám.

**Krok 2 — co má databáze (můžu kdykoli, jen čtení).**

```sql
select transaction_id, to_char(paid_at,'DD.MM.YYYY') as zaplaceno,
       product_key, value, currency, is_test,
       ga4_status, meta_status,
       (attribution_checkout_id is not null) as ma_proces
from public.conversion_events
where paid_at >= date '2026-12-07'
order by paid_at, transaction_id;
```

A druhá strana řetězu, pro produkty osobní podpory:

```sql
select p.external_document_id, p.external_product_id, p.amount, p.currency,
       p.is_test, e.status, e.last_error_code
from public.service_purchases p
left join public.integration_webhook_events e on e.id = p.integration_event_id
where p.created_at >= date '2026-12-07'
order by p.created_at;
```

**Krok 3 — vyhodnocení.** Doklad z exportu, který **není** v `conversion_events`,
znamená jedno ze tří:

| Co se stalo | Jak to poznáš |
| --- | --- |
| Webhook nikdy nedorazil | doklad chybí i v `webhook_deliveries` |
| Webhook dorazil a byl odmítnut | doklad je ve `webhook_deliveries` s `outcome` začínajícím `rejected` |
| Webhook dorazil, ale zpracování selhalo | u produktů podpory je událost v `integration_webhook_events` se `status <> 'completed'` |

**Krok 4 — kontrola druhým směrem.** Doklad v databázi, který není v exportu,
by znamenal podvržený webhook. Zatím se nestal (všech 14 odmítnutí byly naše
vlastní sondy), ale v porovnání to vyjde najevo.

**Co porovnání nepotřebuje:** žádnou novou objednávku, žádný přístup k tajemství
a žádnou změnu v kódu.

---

## 5. Úklid dvou auditních řádků — hotovo

Provedeno podle tvého schválení. Nejdřív ověření, pak smazání.

**Ověření původu.** Na 24. 12. byly v `checkout_attribution` **tři** řádky,
ne dva:

| Čas | `checkout_id` | `utm_source` | `utm_campaign` | Původ |
| --- | --- | --- | --- | --- |
| **00:20:49** | `12385d3b60…` | `chatgpt.com` | — | **skutečná návštěvnice — NESMAZÁNO** |
| 17:41:18 | `93a1eaa2da…` | — | — | audit |
| 17:41:56 | `6acd0596e8…` | `audit` | `kontrola` | audit |

* Řádek **17:41:56** se identifikuje sám: `utm_source = audit`
  a `utm_campaign = kontrola` jsou **přesně hodnoty, které do adresy vložil můj
  skript** `souhlas2.mjs` (`?utm_source=audit&utm_campaign=kontrola&fbclid=SMYSLENE`).
  Jeho vlastní výstup navíc zaznamenal čas rozhodnutí o souhlasu
  `2026-12-24T17:41:52.908Z`, tedy 4 sekundy před vznikem řádku. Jednoznačné.
* Řádek **17:41:18** vlastní značku nenese. Jeho původ stojí na tom, že
  **dotaz provedený před spuštěním skriptů nenašel za předchozí 3 hodiny
  jediný řádek**, oba sporné řádky přibyly až po dvou mých bězích a jsou 38
  sekund od sebe, což odpovídá odstupu těch dvou běhů. Je to silná, ale
  nepřímá indicie — **nikoli důkaz**. Kdyby šlo přesto o návštěvnici, ztratil
  se smazáním jeden anonymní údaj „někdo si otevřel objednávku a odmítl
  souhlas"; na měření ani na objednávky to nemá vliv, protože řádek neobsahoval
  žádný identifikátor a nikdy by k němu nemohl přibýt doklad.

**Ověření absence vazeb.** Oba řádky měly:
`document_id` prázdné · 0 odkazů z `conversion_events` ·
`ga_client_id`, `fbp`, `fbc` prázdné · `client_ip` a `client_user_agent`
prázdné · `consent_analytics = false`, `consent_marketing = false`.

**Smazání.** Příkaz měl všechny tyhle podmínky jako pojistku, takže nemohl
zasáhnout nic jiného:

```sql
delete from public.checkout_attribution a
where a.checkout_id in ('93a1eaa2…','6acd0596…')
  and a.created_at::date = '2026-12-24'
  and a.product_key = 'vanocni-kucharka'
  and a.document_id is null
  and a.ga_client_id is null and a.fbp is null and a.fbc is null
  and a.client_ip is null and a.client_user_agent is null
  and not exists (select 1 from public.conversion_events e
                  where e.attribution_checkout_id = a.checkout_id)
returning ...;
```

**Výsledek:** smazány právě 2 řádky (`93a1eaa2da | 17:41:18 | bez utm`
a `6acd0596e8 | 17:41:56 | audit`).

**Stav po úklidu — ověřeno:**

| Tabulka | Před auditem | Teď |
| --- | ---: | ---: |
| `checkout_attribution` | 41 | **41** ✅ |
| z toho s dokladem | 10 | **10** ✅ |
| `conversion_events` | 14 | **14** ✅ |
| `integration_webhook_events` | 12 | **12** ✅ |
| `service_purchases` | 4 | **4** ✅ |
| `lead_magnet_deliveries` | 0 | **0** ✅ |
| `webhook_deliveries` | 49 | **50** ⚠️ (viz oddíl 0) |

Řádek skutečné návštěvnice z 00:20:49 zůstal nedotčený.

---

## 6. Plán oprav podle priorit

Nic z toho jsem neprovedl. Záměrně bez kosmetiky a bez nových funkcí — jen to,
co je skutečné funkční riziko. Kosmetické body P3 z prvního reportu nechávám
stranou.

### Nejdřív ruční kroky, které nemůžu udělat za tebe

| # | Krok | Kde | Proč teď |
| --- | --- | --- | --- |
| **R1** | TEST režim u 164538, 153110, 153111, 153112 — potvrdit, že je vypnutý | SimpleShop | Jediná věc, která brání říct „prodej běží ostře". Zvenčí se nepozná. |
| **R2** | Deaktivovat cestu objednávkového kroku trychtýře 7447417 | Systeme.io | Dokud Komunita nic nedoručuje, nemá být veřejně prodejná (oddíl 3.3) |
| **R3** | Rozhodnout o předplatném `krulich-t@seznam.cz` | Stripe | Další platba kolem **21. 1. 2027** |
| **R4** | Vypnout 2 aktivní e-maily kampaně 1170580 | Systeme.io | Slibují komunitu, kurz a Fit Talíř, které se nedoručí |
| **R5** | **Scénář T6** — ručně odebrat a znovu přidat štítek vlastnímu kontaktu | Systeme.io | **Bez něj nelze opravu opakovaných nákupů dokončit** (oddíl 2.6) |
| **R6** | Export „Kdo koupil" od 7. 12. u všech 4 produktů | SimpleShop | Rozhodne, jestli se od 7. 12. neprodalo, nebo nedorazil webhook |

### Opravy v kódu — čekají na tvoje schválení

| # | Priorita | Oprava | Rozsah | Závisí na |
| --- | --- | --- | --- | --- |
| **O1** | **P1** | **Opakovaný legitimní nákup 153110 / 153111** — sjednotit se chováním obnovy (odebrat a znovu přidat štítek), zrušit pojistku `systeme_tag_already_present` | `lib/integrations/processor.ts` + úprava jednoho stávajícího testu + 8 nových testů (T1–T5, T7–T9) | **R5** |
| **O2** | **P1** | **Spouštěč opakování událostí** — `retryIntegrationEvent` nemá odkud běžet, takže `retryable_error` se nikdy nezopakuje. Buď denní cron, nebo tlačítko v administraci. U `permanent_error` zvážit, jestli má jít opakovat ručně. | `app/api/cron/…` v administraci + `vercel.json`; `claim_systeme_webhook_retry` případně rozšířit | — |
| **O3** | P2 | **Retence osobních údajů** — doplnit výmaz řádků `checkout_attribution` a `webhook_deliveries` starších 180 dní do stávajícího cronu `purchase-sweep` (`pg_cron` v projektu není) | `lib/purchases/sweep.ts` | — |
| **O4** | P2 | **Zálohy databáze** — buď PITR na Supabase, nebo pravidelný `pg_dump` ven. Platí pro oba projekty. | mimo repozitář | tvoje rozhodnutí o plánu |
| **O5** | P2 | **Bezpečnostní hlavičky** — `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`. CSP až v druhém kroku, musí povolit GTM, GA4, Metu, Clarity a rámec `form.simpleshop.cz`. | `next.config.ts` | — |
| **O6** | P2 | **Tři kampaně bez aktivního e-mailu** (Lead magnet 0/24, Jídelníček 0/26, 21denní výzva 0/20). Fit Talíř přístup u Jídelníčku a 21denní výzvy **doručen je** (webhook Systeme.io, cenové plány 3361711 a 3360748) — chybí jen e-maily. Buď aktivovat první e-mail, nebo zastavit prodej. | Systeme.io | tvoje rozhodnutí |
| **O7** | P2 | **Věta „Osobní vedení spouštíme 1. ledna 2027."** na živém rozcestníku — do 31. 12. buď spustit, nebo přepsat | `lib/support-offer-copy.ts` | — |
| **O8** | P3 | **`lead_magnet_deliveries`** dává roli `anon` plnou sadu včetně `TRUNCATE` — jediná ze 48 tabulek bez `revoke` | nová migrace | — |

### Co z prvního reportu odpadá nebo se mění

| Původní nález | Nový stav |
| --- | --- |
| **P0-1** TEST režim „prokazatelně zapnutý" | → **⏳ neověřitelné zvenčí**, ruční kontrola R1. Formulář dnes znovu přečten, žádná stopa po testovacím režimu. |
| **P1-1** „Ukončená Komunita je dál prodejná" | → **přeformulováno**: rozpracovaný produkt vlny 2 s živou veřejnou prodejní stránkou, která nic nedoručí (oddíl 3) |
| **P2-1** „5 z 9 se nezměřilo, o 44 %, příčina banner souhlasu" | → **opraveno**: 55,6 %, příčina u 4 z 5 byla **stará vazba přes děkovací stránku**, nahrazená 8. 12. (oddíl 4) |
| **P2-7** „Jídelníček a 21denní výzva slibují Fit Talíř, který nedostanou" | → **neplatí.** Přístup se uděluje webhookem Systeme.io podle cenového plánu. Chybí jen e-maily (O6). |
| **P2-12** zbytky v administraci | beze změny; **žádná skutečná platící zákaznice v administraci není** |

### Co doporučuju udělat v jakém pořadí

1. **R1** (TEST režim) — bez toho nejde spustit prodej podpory.
2. **R2 + R4** (zastavit prodej Komunity, vypnout její e-maily) — 7 minut, vratné.
3. **R6** (export ze SimpleShopu) — dej mi ho a dopočítám porovnání.
4. **R5** (scénář T6) — odemkne O1.
5. **O1** (opakované nákupy) — po R5 a tvém schválení.
6. **R3** (předplatné) — do 21. 1. 2027.
7. **O2** (spouštěč opakování) — další v pořadí; dnes nic zaseknutého není, ale při prvním výpadku to zabolí.
8. Zbytek O3–O8 podle tvého uvážení.

Čekám na pokyn. Bez schválení neměním ani řádek.
