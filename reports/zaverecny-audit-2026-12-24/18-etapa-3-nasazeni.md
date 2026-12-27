# Etapa 3 — nasazení administrace (27. 12. 2026)

Navazuje na dokument 17 (etapa 2) a na pořadí z dokumentu 13, oddíl 5.
Všechny časy jsou pražské.

## 1. Co se nasadilo

| Položka | Hodnota |
|---|---|
| Commit | `ea344ac83b0162e03733642993b7d16bb7902a27` |
| Zpráva | `feat(integrations): doruceni uvitaciho e-mailu primou akci a planovac oprav` |
| Rozsah | 22 souborů, +2639 / −94 |
| Push | `55c99a1..ea344ac  main -> main`, 10:24 |
| Nasazení živé | 10:25:26 (do minuty od pushe) |
| Předchozí produkční commit | `55c99a1 feat(mereni): predavat konverze obnovy 4tydenni podpory` |

Proměnná `CRON_SECRET` byla v prostředí Production ověřena majitelem **před**
pushem (krok 2 pořadí), takže ji sestavení zapeklo. Hodnota se neměnila —
stejnou používá už nasazený cron `meta-sync`.

## 2. Důkaz, který commit skutečně běží

Aplikace nikde nevystavuje číslo verze ani commit, takže se nasazený commit
dokazuje nepřímo, zato jednoznačně:

1. Cesta `app/api/cron/integrations/sweep/route.ts` **neexistuje v žádném
   dřívějším commitu** (`git log --all -- …` vrací jediný commit `ea344ac`;
   v `55c99a1` soubor není).
2. Vercel staví větev `main`, jejíž `origin/main` je po pushi `ea344ac`.
3. Endpoint `/api/cron/integrations/sweep` na produkci **odpovídá**
   (před pushem 404, po nasazení 401).

Z toho plyne, že živé sestavení obsahuje kód commitu `ea344ac`. Potvrzuje to
i vzhled administrace (oddíl 4) — nová karta i nové pole v detailu se
vykreslují.

## 3. Ochrana endpointu plánovače

Pět odečtů zvenčí, bez znalosti tajemství:

| Požadavek | Výsledek | Hodnocení |
|---|---|---|
| `GET` bez tokenu | `401 {"status":"unauthorized"}` | zavřeno |
| `GET` s cizím tokenem v `Authorization: Bearer` | `401` | zavřeno |
| `GET` s cizím tokenem v hlavičce `x-cron-secret` | `401` | zavřeno |
| `GET` s tokenem v query (`?secret=…`) | `401` | query cesta neexistuje |
| `POST` bez tokenu | `405` | route exportuje jen `GET` |

Hlavičky odpovědi: `cache-control: no-store`,
`x-robots-tag: noindex, nofollow, noarchive`, tělo 25 B bez jakéhokoli detailu.
Odpověď je **stejná** pro chybný token i pro nenastavené tajemství, takže
zvenčí neprozradí nic o konfiguraci — proto se také `CRON_SECRET` nedá ověřit
odečtem a musel ho potvrdit majitel ve Vercelu.

## 4. Stávající integrace po nasazení

| Co | Jak ověřeno | Výsledek |
|---|---|---|
| Webhook SimpleShopu | `GET` i `POST` bez tokenu → `401` | **Konfigurace je celá.** Handler volá `getIntegrationEnv()` **dřív** než kontrolu tokenu; chybějící nebo neplatná proměnná by vrátila `500`. Z `401` tedy plyne, že prošla validace Supabase URL, `SUPABASE_SECRET_KEY`, obou klíčů SimpleShopu, webhookového tajemství, klíče Systeme.io i podmíněných dvojic pro fan-out do Fit Talíře a pro měření. |
| Systeme.io | Karta „Konfigurace systeme.io" v administraci, živé volání API v 10:26 | Všechny tři štítky nalezeny pod přesnými názvy (`zakaznik-osobni-rozbor`, `zakaznik-4-tydny-podpory`, `zakaznik-obnova-4-tydny-podpory`). |
| Administrace — přehled | Přihlášený odečet stránky `/integrations/simpleshop-systeme` | Vykresluje se. **12 událostí**, všechny `Dokončeno` — sedí s počtem ze zálohy. |
| Administrace — nová karta | Tamtéž | „Nic nečeká na zásah — žádná objednávka není rozpracovaná a žádná uvítací zpráva nečeká na dořešení." |
| Administrace — detail | Událost testovací obnovy z 22. 12. (TEST00007) | Nové pole **UVÍTACÍ E-MAIL: „Mimo evidenci (před přímým doručováním)"** = stav `legacy`. Časová osa i ostatní pole beze změny. |
| Nepřihlášený přístup | `/` a `/integrations/simpleshop-systeme` | `307 → /login`, tedy beze změny. |
| Cron `meta-sync` | `GET` bez tokenu | `401` jako dřív, `POST` → `405`. Denní synchronizace Mety nedotčena. |

Karta upozornění čte nové sloupce a nehlásí chybu, takže **migrace z etapy 2
a nasazený kód spolu v produkci fungují**. To je zároveň první živé ověření
obojího najednou.

## 5. Co se tímhle pro zákaznice změnilo

**Nic viditelného.** Uvítací zprávy doručuje dál první krok kampaně, protože
v Systeme.io zatím žádná přímá akce „Poslat e-mail" není. Nasazením se změnilo
jen tohle:

* Opakovaný nákup už neskončí chybou. Podle testu T6 **nedoručí nic a nic
  nerozbije** — ale nově to nezablokuje zbytek zpracování objednávky.
* Každá nová událost si vede stav doručení: `unverified` od chvíle, kdy se
  štítek začne přidávat, `triggered` po potvrzeném přidání. `triggered`
  znamená „automatizace se spustila" — dnes tedy přihlášení do kampaně,
  která uvítací e-mail pošle. Žádná mezera v doručování nevzniká.
* Objednávka, která selže, se objeví v kartě upozornění. Dnes se tam nic
  neobjeví, dokud něco skutečně neselže.

## 6. Oprava předpokladu v dokumentu 13

Dokument 13 počítá v kroku 4 s tím, že se tři e-maily akce dají „vytvořit,
zkontrolovat odkazy, nikam nepřipojovat". **Tohle je potřeba upřesnit.**

Z testu T7 je doložené, že e-mail akce **musel vzniknout nový** a že nabídka
akce žádný existující e-mail neukazovala (kampaňové e-maily se v ní
nenabízejí). Samostatná stránka pro e-maily akce v Systeme.io není —
`/dashboard/emails` vrací 404 a menu „E-maily" obsahuje kampaně a newslettery.
Všechno tedy nasvědčuje tomu, že se e-mail akce zakládá **zevnitř dialogu
akce**, tedy ve chvíli, kdy akce do pravidla přibývá.

Prakticky to znamená, že se **kroky 4 a 5 u každého produktu slévají do
jednoho sezení**: založit e-mail v akci → uložit → hned deaktivovat uvítací
krok kampaně. Okno, ve kterém by nový nákup dostal uvítací zprávu dvakrát, se
tím nezvětšuje nad rámec toho, s čím plán počítá — jen se nedá zmenšit
přípravou e-mailů předem. Text se má brát z **dnešního aktivního kroku**
kampaně, ne z nového návrhu.

Nemám to ověřené klikáním v produkčním pravidle — ověřovat to by znamenalo
tu změnu rovnou udělat.

## 7. Stav etap

| Etapa | Stav |
|---|---|
| 1. Záloha | hotovo (dokument 15, uzavřeno transitivně přes otisk C1) |
| 2. Migrace a ověření | hotovo, 20/20 (dokument 17), zápis do registru: verze `20261225090000`, celkem 43 migrací |
| 3. Nasazení administrace | **hotovo, ověřeno tímhle dokumentem** |
| 4. + 5. Tři e-maily akce a přepnutí kampaní | čeká na rozhodnutí, kdo to provede |
| 6. Časovač na VPS | čeká (až po etapě 5) |
| 7. Závěrečné ověření | čeká |

Časovač na VPS se podle pokynu majitele aktivuje **až po dokončení a ověření
souvisejících změn**, tedy po etapě 5. Do té doby se objednávky, které by
selhaly, opakují ručním tlačítkem v administraci — a dnes žádná taková není.
