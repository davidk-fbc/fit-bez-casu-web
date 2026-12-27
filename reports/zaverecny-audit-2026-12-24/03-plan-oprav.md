# Plán oprav a ručních kroků — Fit bez času

**Datum:** 24. 12. 2026, 19:20–20:40
**Režim:** pouze čtení. V produkci nevznikl ani jeden zápis, nic se nedeaktivovalo,
neodeslalo ani nenasadilo. V repozitářích není změněný ani jeden řádek kódu.
**Navazuje na:** [README.md](README.md) (závěrečný audit) a
[02-navazna-analyza.md](02-navazna-analyza.md) (analýza rizik).
**Pokračování:** [04-texty-emailu.md](04-texty-emailu.md) — nová znění e-mailů, upřesnění T6,
plánovač na VPS a oddělení integrací. Opravuje oddíl 1: dva uvítací e-maily se měnit nemají.

---

## 0. Oprava z minulého kola

**Opravuji vlastní tvrzení z 24. 12. 19:05.** Napsal jsem, že `retryIntegrationEvent`
nikdo nevolá — „žádná routa, žádný cron, žádné tlačítko". **Tlačítko existuje.**

| Co | Kde |
|---|---|
| Tlačítko „Zopakovat zpracování" | [`components/integrations/integration-retry-button.tsx`](../../../admin-fit-bez-casu/components/integrations/integration-retry-button.tsx) |
| Server action | [`app/actions/integrations.ts`](../../../admin-fit-bez-casu/app/actions/integrations.ts) — za `requireAdminContext()` |
| Kde se vykresluje | `components/integrations/integration-event-detail.tsx:42` — **jen když `event.status === "retryable_error"`** |

Hledal jsem `retryIntegrationEvent` a přehlédl, že se volá přes mezivrstvu
`retryIntegrationEventAction`. Na závěru to **nic nemění**, jen posouvá, co chybí:
ruční opakování je hotové, automatické a opakování trvalých chyb ne.

Zároveň existuje **druhá, samostatná cesta opakování**, kterou jsem dřív nezmínil:
`retryMeasurement`. Volá ji sama webhooková routa, když SimpleShop doručí objednávku,
která je už `completed` — dosílá jen konverzi, do systeme.io ani Fit Talíře nesahá.

---

## 1. Komunita Fit bez času — postup deaktivace

Beru tvoje rozhodnutí: **Komunita za 197 Kč měsíčně je ukončený produkt.** Označení
„wave 2" v kódu Fit Talíře je poznámka vývojáře o nedokončené integraci, ne obchodní
rozhodnutí — a rozhodně není důvod produkt dál prodávat. Postup níž je proto postavený
na zastavení prodeje, ne na dokončení integrace.

### Co je živé (stav k 24. 12. 2026, ověřeno dnes)

| Co | Stav | Kde |
|---|---|---|
| Trychtýř „Komunita Fit bez času" (7447417) | **Aktivní**, 2 kroky | Weby → Konverzní trychtýře |
| Objednávková stránka | `www.fitbezcasu.cz/komunita-fit-bez-casu` — HTTP 200, bez `noindex`, v sitemapě | krok trychtýře |
| Děkovací stránka | `www.fitbezcasu.cz/dekujeme-komunita` — HTTP 200, bez `noindex` | krok trychtýře |
| Kampaň „Komunita Fit bez času" (1170580) | 2 **aktivní** e-maily | E-maily → Kampaně |
| Štítek `zakaznik-komunita-fit-bez-casu` | 2 přidání, 1 odebrání, 813 Kč | CRM → Štítky |
| Pravidlo automatizace | štítek → kampaň, Active | Automatizace → Pravidla |
| Předplatná | 2, obě Stripe: 1 Zrušeno, **1 Aktivní** | Prodej → Předplatná |
| Prodeje trychtýře | přesně 2, obě 14. 9. 2026, obě tvoje vlastní kontakty | krok trychtýře → Prodej |

### K1 — Deaktivovat trychtýř (zastaví prodej, zachová historii)

```
Weby → Konverzní trychtýře → řádek „Komunita Fit bez času" → „…" → Deaktivovat
```

Nabídku „…" jsem dnes otevřel a přečetl: **Náhled, Duplikovat, Sdílet, Deaktivovat,
Nastavení, Odstranit**. Klikni na **Deaktivovat**, ne na „Odstranit" — to je červená
položka a smazala by i historii prodejů a dokladů.

Co to udělá: konfigurace kroku má v levém sloupci „Náhradní řešení → **Neaktivní
stránka** — Tato stránka se zobrazí, když je cesta deaktivována." Obě veřejné adresy
tedy po deaktivaci místo objednávky zobrazí neaktivní stránku. Seznam trychtýřů má
filtr stavu, takže se trychtýř kdykoli vrátí zpět stejnou cestou.

**Neověřeno:** jak přesně neaktivní stránka vypadá a jaký vrací HTTP kód. Zjistí se
to jediným způsobem — deaktivovat a načíst adresu. Až to uděláš, zkontroluju obě
adresy a doplním to do reportu.

### K2 — Deaktivovat dva aktivní e-maily kampaně

```
E-maily → Kampaně → „Komunita Fit bez času" → u každého e-mailu „…" → Deaktivovat
```

Nabídku jsem dnes také přečetl: **Statistiky, Deaktivovat, Duplikovat, Přesunout,
Upravit komentář, Odstranit**. Týká se dvou e-mailů:

| Předmět | Zpoždění | Kontaktů |
|---|---|---|
| „Vítej v Komunitě Fit bez času 💙" | — (ihned) | 0 |
| „🎁 Tvůj přístup do aplikace Fit Talíř" | 5 minut | 2 |

Druhý z nich slibuje přístup do Fit Talíře, který se u Komunity **neuděluje** — cenový
plán 3367080 je v integraci Fit Talíře vynechaný. I kdyby zítra někdo Komunitu koupil,
tenhle e-mail by mu lhal. To je sám o sobě důvod ho vypnout.

### K3 — Tři neaktivní e-maily, které o Komunitě mluví

Tohle je nový nález. Prošel jsem **všech 120 e-mailů ve všech 9 kampaních**, aktivní
i neaktivní, včetně těla zprávy (nejen předmětu). Zmínku o komunitě má pět, dva z nich
jsou samotná kampaň Komunity. Zbývají tři neaktivní:

| Kampaň | E-mail | Co v něm je | Riziko |
|---|---|---|---|
| **21denní výzva** | **„Nemusíš na to být sama"** (NÁVRH 19/20 · den 25, krok 6437031) | **Celý prodejní e-mail na Komunitu.** Tlačítko „Prohlédnout komunitu" vede na `https://www.fitbezcasu.cz/komunita-fit-bez-casu` a text slibuje „Základní aplikaci Fit Talíř jako bonus po dobu členství". | **Vysoké.** Až kampaň 21denní výzvy zapneš, začne tenhle e-mail prodávat ukončený produkt — a slibovat bonus, který se nedoručuje. |
| 21denní výzva | „Vítej! Tohle je začátek něčeho dobrého" (krok 6437013) | věta „Přístupy do kurzu a komunity dostaneš samostatně e-mailem" | Nízké — žádný odkaz, ale věta přestane platit. |
| Jídelníček pro zdravé hubnutí | „Vítej! Tvoje cesta právě začíná" (krok 6436904) | věta „Přístup do kurzu, komunity a fakturu dostaneš samostatně" | Nízké — totéž. |

**Doporučení:** e-mail „Nemusíš na to být sama" buď smaž, nebo přepiš dřív, než
zapneš kampaň 21denní výzvy. Druhé dva stačí přeformulovat při jejich aktivaci.
Zbylých 115 e-mailů Komunitu nezmiňuje vůbec.

### K4 — Co nechat být

* **Štítek `zakaznik-komunita-fit-bez-casu`** nemaž. Nese historii (813 Kč, 2 přidání)
  a po deaktivaci kampaně už nic nespouští.
* **Pravidlo automatizace** nech aktivní. Bez aktivních e-mailů v kampani nemá co
  doručit a jeho smazání by jen zahodilo stopu.
* **Prodeje a doklady** se deaktivací trychtýře nemažou. Proto Deaktivovat, ne Odstranit.

### K5 — Aktivní předplatné (řešíš ručně)

```
Prodej → Předplatná → řádek „krulich-t@seznam.cz · Komunita Fit bez času · Aktivní"
```

Fakta pro rozhodnutí: platby 14. 9., 14. 10., 16. 11. a **21. 12. 2026**, vždy 197 Kč,
celkem **788 Kč**. Datum se posouvá, další platba tedy vyjde přibližně na **21. 1. 2027**
— do té doby je čas. Kontakt má v Systeme.io napsáno „Tento kontakt se nepřipojil
k žádné komunitě" a „není zapsán do žádného kurzu" a za celou dobu mu přišly dva
e-maily, oba 14. 9.

Je to tvůj vlastní kontakt, ne zákaznice, takže tu nehrozí nic vůči třetí osobě.
Deaktivace trychtýře na běžící předplatné **nemá vliv** — to se ruší zvlášť, tady
nebo ve Stripu.

### Čeho se deaktivací nedotkneš

Fit Talíř zůstává beze změny — Komunita se ho z pohledu kódu netýká (cenový plán
3367080 jeho integrace ignoruje a odpovídá `ignored_unknown_product`). Do projektu
Fit Talíř tahle etapa nesahá ani čtením nad rámec téhle věty.

---

## 2. Test T6 — opravdu restartuje odebrání a přidání štítku kampaň?

### Proč se to musí změřit, a ne odvodit

Celá oprava opakovaných nákupů stojí na předpokladu, že **odebrání a opětovné přidání
štítku spustí kampaň znovu**. Ten předpoklad dnes nic nedokládá:

* štítek `zakaznik-obnova-4-tydny-podpory` má v Systeme.io **4 přidání a 0 odebrání** —
  větev „odebrat a znovu přidat" v produkci nikdy neproběhla;
* dokumentace Systeme.io o chování pravidla při opakovaném přidání štítku mlčí;
* API Systeme.io přihlášení ke kampani nepřečte, takže z venku to nezjistím.

### Co test potřebuje

**Kontakt.** Musí to být tvůj testovací kontakt, ne zákaznický. Buď mi napiš, který
použít, nebo schvalte vytvoření nového (např. `test-t6@fitbezcasu.cz`) — vytvoření
kontaktu je zápis do produkce a bez tvého pokynu ho neudělám.

**Kampaň.** Doporučuju **„Obnova 4týdenní podpora"** (1169939, štítek
`zakaznik-obnova-4-tydny-podpory`, 1 aktivní e-mail). Je to přesně ta kampaň, kde
odebrání a přidání v ostrém provozu poběží, a má jediný aktivní e-mail, takže test
pošle jednu zprávu, ne osm.

**Žádná platba.** Štítek se přidává ručně v CRM. Objednávka ve SimpleShopu nevzniká,
peníze se nehýbou, zakázka v administraci nevzniká.

### Postup

| Krok | Co udělat | Co si zapsat |
|---|---|---|
| T6-0 | E-maily → Kampaně → „Obnova 4týdenní podpora" → zjistit zpoždění aktivního kroku | za jak dlouho se smí čekat e-mail |
| T6-1 | CRM → Kontakty → testovací kontakt → přidat štítek `zakaznik-obnova-4-tydny-podpory` | čas přidání |
| T6-2 | Počkat, až e-mail dorazí | čas doručení, počet kontaktů u kroku kampaně |
| T6-3 | **Varianta A (kampaň doběhla):** odebrat štítek, počkat ~1 minutu, přidat znovu | čas obou úkonů |
| T6-4 | Sledovat, zda e-mail dorazí **podruhé** | čas, nebo „nedorazil do X minut" |
| T6-5 | **Varianta B (kampaň ještě běží):** u kampaně s delším zpožděním zopakovat T6-3 dřív, než první e-mail odejde | co se stane s naplánovaným krokem |
| T6-6 | Uklidit: odebrat štítek z testovacího kontaktu | — |

Variantu B dělám jen tehdy, pokud varianta A dopadne dobře — jinak nemá co měřit.
Na variantu B je vhodnější kampaň s delším zpožděním prvního kroku (třeba Komunita
má druhý krok po 5 minutách), aby bylo okno, do kterého se dá zasáhnout.

### Očekávaný výsledek a co z něj plyne

| Výsledek A | Co to znamená | Finální implementace |
|---|---|---|
| **E-mail dorazí podruhé** | Systeme.io bere přidání štítku jako novou událost bez ohledu na historii. | **Varianta A:** zrušit výjimku a dělat „odebrat → přidat" u všech produktů, ne jen u obnovy. |
| **E-mail nedorazí** | Pravidlo se spustí jen při prvním přiřazení. | **Varianta B:** štítek na opakovaný nákup musí být **jiný** — pro každý produkt druhý štítek (např. `zakaznik-osobni-rozbor-opakovany`) s vlastním pravidlem a vlastní kampaní. Dražší, ale jediné, co pak funguje. |

| Výsledek B | Co to znamená |
|---|---|
| Naplánovaný krok se zruší a naplánuje znovu | Opakovaný nákup během běžící kampaně **přepíše** rozeslání. Pak musí oprava kontrolovat, jestli kampaň neběží, a odebrání odložit. |
| Naplánovaný krok zůstane a přibude druhý | Zákaznice dostane e-mail dvakrát. Nepříjemné, ale ne nebezpečné. |
| Nestane se nic | Jako výsledek A „nedorazí" — platí varianta B. |

**Co test neprokáže:** jak se Systeme.io zachová při třetím a dalším kole, a jak při
souběhu dvou nákupů ve stejné minutě. Obojí je natolik okrajové, že bych to neměřil —
ale nebudu předstírat, že to test pokryl.

**Napiš mi, který kontakt použít (nebo jestli mám nějaký vytvořit), a já T6 provedu
a výsledek sem doplním.**

---

## 3. Odolnost objednávkového systému — co blokuje co

### Pořadí zpracování

Zpracování zaplacené objednávky je v
[`lib/integrations/processor.ts`](../../../admin-fit-bez-casu/lib/integrations/processor.ts)
**striktně sekvenční**. Jakákoli chyba vyhodí výjimku a všechno za ní se neprovede:

```
1. ověření platby ve SimpleShopu     (verifyPaidOrder)
2. zápis čísla objednávky            (setVerifiedOrderNumber)
3. kontrola částky, měny, TEST režimu
4. ZAKÁZKA + NÁKUP + WORKFLOW        (provisionPurchase → trigger založí workflow)
5. dohledání štítku a kontaktu       (findExactTag, getContact/createContact)
6. ŠTÍTEK → E-MAILY                  (processTagMutation → pravidlo → kampaň)
7. PŘÍSTUP DO FIT TALÍŘE             (fitTalir.grantAccess)
8. uzavření události                 (finish → completed)
9. KONVERZE                          (runMeasurement — nikdy nevyhazuje)
```

### Odpověď na otázku: ano, blokuje

| Selže krok | Zakázka + nákup | Workflow | Štítek a e-maily | Fit Talíř | Konverze | Stav události | Lze dokončit zbytek? |
|---|---|---|---|---|---|---|---|
| 1 ověření platby | ✗ | ✗ | ✗ | ✗ | ✗ | podle chyby | jen u dočasné |
| 4 zakázka a nákup | ✗ | ✗ | ✗ | ✗ | ✗ | podle chyby | jen u dočasné |
| **6 štítek** | **✓** | **✓** | ✗ | ✗ | ✗ | **permanent_error** u `systeme_tag_already_present` | **NE** |
| 7 Fit Talíř | ✓ | ✓ | ✓ | ✗ | ✗ | retryable_error | **ano, bezpečně** |
| 8 uzavření | ✓ | ✓ | ✓ | ✓ | ✗ | zůstane `processing` | až po vypršení lease (2 min) dalším doručením |
| 9 měření | ✓ | ✓ | ✓ | ✓ | ✗ | **completed** | ano, dalším doručením webhooku |

**Měření je jediná část, která nic neblokuje** — a je to tak schválně, komentář v kódu
to říká výslovně: doručení zákaznici má absolutní přednost.

**Nejhorší případ je řádek 6.** Zakázka i nákup v administraci vzniknou, workflow se
založí — a zákaznici nepřijde nic, přístup do Fit Talíře nedostane a konverze se
nevykáže. A protože je chyba označená jako trvalá, **nedá se to dokončit ani ručně**:
RPC `claim_systeme_webhook_retry` propouští jen `status = 'retryable_error'` a tlačítko
v administraci se u trvalé chyby vůbec nevykreslí.

### Dobrá zpráva: bezpečné opakování už je hotové

Otázku „jak dokončit jen neúspěšnou část bez druhé zakázky, druhého přístupu, druhé
konverze nebo druhého e-mailu" má systém vyřešenou — každý krok si pamatuje, že
proběhl:

| Krok | Čím je chráněný proti zopakování |
|---|---|
| ověření platby | jen čte |
| zakázka a nákup | kontrolní bod `admin_provisioned_at` — druhé volání vrátí existující ID |
| štítek | `mutation_phase` v databázi; ve fázi `added` se přeskočí, žádný druhý e-mail |
| Fit Talíř | klíčuje nákup na doklad SimpleShopu a odpoví `duplicate` |
| konverze | web má `document_id` jako primární klíč a odpoví `repeat` |

Mechanika tedy existuje. Chybí jen cesta, jak ji u trvalé chyby spustit.

---

## 4. Opakování neúspěšného zpracování — minimální řešení

### Co už existuje a co se dá použít

| Hotové | Kde |
|---|---|
| ruční opakování dočasné chyby (tlačítko za `requireAdminContext`) | `integration-retry-button.tsx` |
| atomické převzetí se zámkem (`processing_token`, `processing_lease_until` 2 min) | `claim_systeme_webhook_retry` |
| počítadlo pokusů | `attempt_count`, zvyšuje se v RPC |
| čas dalšího pokusu + databázová záruka, že u dočasné chyby není NULL | `next_retry_at` + `check` |
| **index přesně pro vyhledání splatných pokusů** | `integration_webhook_events_retry_idx (next_retry_at) where status = 'retryable_error'` |
| index pro nedoslané konverze | `..._measurement_pending_idx (measurement_status, processed_at) where in ('pending','failed')` |
| dosílání konverze bez e-mailu navíc | `retryMeasurement` |
| vzor cronu chráněného tajemstvím | `app/api/cron/purchase-sweep/route.ts` na webu |

Infrastruktura je tedy z velké části hotová — oba indexy existují, jako by se na
sweep čekalo. **Nic nového stavět nemusíme.**

### Co chybí

| # | Chybí | Důsledek |
|---|---|---|
| R-A | cokoli, co spustí opakování samo | dočasná chyba čeká, až si jí někdo všimne |
| R-B | možnost zopakovat **trvalou** chybu po odstranění příčiny | `systeme_tag_already_present` je slepá ulička |
| R-C | strop počtu pokusů | událost by se mohla opakovat donekonečna |
| R-D | prodlužující se odstupy | dnes pevných 300 s (`retryDate`, minimum 60 s) |
| R-E | upozornění na nevyřešenou chybu | zjistí se jen tím, že se někdo podívá |
| R-F | opakování nedoslané konverze u `completed` události | `retryMeasurement` spustí jen další doručení webhooku |

### Návrh (nejmenší možný)

**O4-1 — jeden sweep cron v administraci.** Nová routa
`app/api/cron/integrations/sweep/route.ts` podle vzoru `purchase-sweep` na webu:
bearer `CRON_SECRET` přes `timingSafeEqual`, 503 bez tajemství, 404 při špatném tokenu.
Udělá dvě věci:

1. vybere události `status = 'retryable_error' and next_retry_at <= now()` (existující
   index) a na každou zavolá `retryIntegrationEvent` — o souběh se postará RPC, která
   atomicky přepne na `processing` a nastaví lease;
2. vybere `status = 'completed' and measurement_status in ('pending','failed')`
   (existující index) a zavolá `retryMeasurement` — tím se vyřeší R-F.

Dávka omezená (např. 10 událostí na běh), aby se vešla do `maxDuration`.

> **Omezení Vercelu, které je potřeba znát předem:** projekt běží na tarifu **Hobby**,
> kde cron může jet **nejvýš jednou denně**. Automatické opakování tedy reálně znamená
> „do 24 hodin", ne „do pěti minut". Pro dočasné výpadky systeme.io je to dost
> (zákaznice dostane svoje nejpozději druhý den), pro nic rychlejšího ne. Alternativy:
> Vercel Pro, nebo spouštět sweep externě (např. z tohohle serveru) proti téže routě.
> Rozhodni, co z toho chceš — kód je v obou případech stejný.

**O4-2 — prodlužující se odstupy a strop.** V `retryDate` nahradit pevných 300 s
výpočtem `min(300 × 2^(attempt_count − 1), 6 h)`, `Retry-After` od systeme.io má dál
přednost. Po překročení stropu (navrhuju **6 pokusů**) sweep událost uzavře jako
`permanent_error` s kódem `retry_budget_exhausted`. Řeší R-C i R-D.

**O4-3 — ruční opakování i u trvalé chyby.** Nová RPC
`claim_systeme_webhook_manual_retry(p_event_id uuid, p_processing_token uuid)` — stejná
jako dnešní retry, ale propustí i `permanent_error` a neřeší `next_retry_at`.
V migraci rovnou `revoke execute … from public, anon, authenticated` a
`grant execute … to service_role`. V administraci se tlačítko vykreslí i u trvalé
chyby, s jiným popisem („příčina musí být odstraněná"). Řeší R-B.

**O4-4 — upozornění.** Administrace dnes nemá čím poslat e-mail (žádný mailer
v závislostech, žádný klíč v proměnných). Nejlevnější poctivé řešení je **nepřidávat
nový kanál**: na nástěnce administrace ukázat červený pruh „N integračních událostí
čeká na vyřešení", když existuje událost ve stavu `retryable_error` nebo
`permanent_error` starší než 24 h, prokliknutelný na seznam. Pokud chceš e-mail, dá se
poslat z webu přes už existující `BREVO_API_KEY` — ale je to nová cesta mezi projekty
a nový bod, který může selhat. **Doporučuju pruh.** Řeší R-E.

### Co z toho je zbytečné, když se opraví opakované nákupy

Trvalých chyb, které stojí za zmínku, je dnes jediný druh:
`systeme_tag_already_present`. Když se opraví (oddíl 2), potřeba R-B zeslábne na
pojistku pro neznámé budoucí případy. Pořadí prací v oddílu 6 to respektuje.

---

## 5. SimpleShop — ruční kontrola a export

Do administrace SimpleShopu se nedostanu: vyžaduje heslo a to na produkci nezadávám.
Produkční API klíč nemám (ten v `.env.local` je jiný). Tohle jsou proto instrukce pro
tebe.

### S1 — TEST režim u čtyř produktů

| Produkt | ID | Cena | Formulář |
|---|---|---|---|
| Vánoční kuchařka | 164538 | 197 Kč | `LrpNl` |
| Osobní rozbor jídelníčku | 153110 | 490 Kč | `yXnNB` |
| 4týdenní podpora | 153111 | 990 Kč | `KbKeK` |
| Obnova 4týdenní podpory | 153112 | 990 Kč | `AaQ83` |

U každého otevři detail produktu a ověř, že **testovací režim je vypnutý**. Pak ještě
jednou, nezávisle, v seznamu objednávek: **od 22. 12. 2026 nesmí přibýt žádný doklad
s číslem začínajícím `TEST`.** Historické TEST00001/3/5/7 jsou v pořádku — vznikly při
schválených testech a režim se po nich ručně vypínal.

Ta druhá kontrola je důležitější než ta první: říká, co se skutečně dělo, ne co je
nastaveno. Dnes jsem načetl všechny čtyři veřejné formuláře zevnitř rámce (45–47 kB
i se skripty) a po testovacím režimu tam není ani stopa — jenže SimpleShop testovací
režim ve formuláři neoznačuje, takže z venku to nepotvrdím ani nevyvrátím.

### S2 — Export skutečných objednávek od 7. 12. 2026

V administraci SimpleShopu: **Objednávky → filtr od 7. 12. 2026 → export CSV.**
Potřebuju v něm číslo dokladu, datum, produkt, částku, stav platby a e-mail.
Pokud export umí vybrat produkt, stačí ty čtyři výše.

Soubor mi dej do `~/prace/` (ne do repozitáře — jsou v něm e-maily zákaznic).

### S3 — Porovnání s databází (udělám já, až bude export)

Bez jediné nové objednávky, čtením:

1. **Z exportu** vezmu každou **zaplacenou, netestovací** objednávku od 7. 12.
2. **Pro tři služby** (153110/111/112) ověřím v administraci
   `integration_webhook_events`: ke každému dokladu musí existovat řádek se stavem
   `completed`, a k němu řádek v `service_purchases`.
3. **Pro kuchařku** (164538) ověřím `conversion_events`: ke každému dokladu řádek
   s `document_id`, a u něj `ga4_status` a `meta_status`.
4. **Opačný směr**, který je stejně důležitý: žádný řádek v databázi nesmí odkazovat
   na doklad, který v exportu není.
5. Výsledek bude tabulka „doklad → zakázka → štítek → Fit Talíř → konverze" s jedním
   řádkem na objednávku a výslovným ⏳ tam, kde se nedá rozhodnout.

**Čekám, že vyjde nula chybějících objednávek** — od 19. 12. žádný ostrý nákup
neproběhl a devět prosincových je prověřených. Smysl kontroly je právě v tom nulu
doložit, ne předpokládat.

---

## 6. Plán oprav podle priorit

Nic z toho nezačnu bez tvého pokynu.

### Ruční kroky (ty, v administracích)

| # | Co | Proč teď | Blokuje? |
|---|---|---|---|
| **R1** | Ověřit TEST režim u 4 produktů (S1) | jediná věc, kterou zvenčí neověřím | — |
| **R2** | Deaktivovat trychtýř Komunity (K1) | zastaví prodej ukončeného produktu | — |
| **R3** | Deaktivovat 2 aktivní e-maily Komunity (K2) | druhý slibuje nedoručovaný přístup | — |
| **R4** | Rozhodnout o testovacím kontaktu pro T6 | bez něj test nespustím | **blokuje O1** |
| **R5** | Vyřešit aktivní předplatné (K5) | další platba ~21. 1. 2027 | — |
| **R6** | Export objednávek od 7. 12. (S2) | bez něj neporovnám | blokuje S3 |
| **R7** | Před aktivací 21denní výzvy smazat/přepsat „Nemusíš na to být sama" (K3) | prodával by ukončený produkt | — |

### Změny v kódu (já, po schválení)

| # | Co | Dopad | Závisí na |
|---|---|---|---|
| **O1** | Opakované nákupy: zrušit výjimku `systeme_tag_already_present`, sjednotit chování s obnovou (nebo varianta B podle výsledku) | **P0** — dnes opakovaný nákup nedoručí nic | **T6** |
| **O2** | Upravit test `processor.test.ts:267` („fails closed when a first-purchase tag already exists") a strážní podmínku `invalid_mutation_phase` | součást O1 | O1 |
| **O3** | Sweep cron (O4-1) pro dočasné chyby i nedoslané konverze | **P1** — bez něj čeká chyba na člověka | — |
| **O4** | Prodlužující se odstupy a strop pokusů (O4-2) | P1 | O3 |
| **O5** | Ruční opakování i u trvalé chyby (O4-3) | P2 — po O1 už jen pojistka | — |
| **O6** | Pruh s počtem nevyřešených událostí na nástěnce (O4-4) | P2 | — |

### Co vědomě nedělám

* **Měření, GA4, Meta Ads, GTM, atribuci** — podle tvého pokynu beze změny. Současné
  řešení se ověří při skutečných objednávkách.
* **Žádné nové funkce, kosmetiku ani redesign.**
* **Nic ve Fit Talíři.**
* **Chybějící bezpečnostní hlavičky** (`X-Content-Type-Options`, `X-Frame-Options`,
  `Referrer-Policy`, CSP) z prvního auditu — zůstávají jako P3 a nejsou funkční riziko.

---

## 7. Co od tebe potřebuju, abych mohl pokračovat

1. **Který testovací kontakt** použít pro T6 (nebo jestli mám vytvořit nový).
2. **Jestli mám začít s O1** hned po T6, nebo nejdřív s ručními kroky.
3. **Export objednávek** od 7. 12., až ho budeš mít.
4. U sweep cronu: **jednou denně na Hobby**, nebo spouštět externě z tohoto serveru.

---

## Dodatek 24. 12. 2026 — oddíl 2 a návrh O1/O2 jsou neplatné

Test T6 proběhl téhož večera a ukázal, že **opakované přidání štítku kampaň nespustí**.
Sjednocení na „odebrat → přidat", které tenhle dokument navrhuje, by nefungovalo —
a stejnou vadou trpí i existující větev pro obnovu podpory. Platný popis škody
i doporučená oprava jsou v [08-vysledky-t6.md](08-vysledky-t6.md).
