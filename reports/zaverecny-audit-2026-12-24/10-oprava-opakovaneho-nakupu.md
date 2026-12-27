# Oprava opakovaného nákupu — rozsah změn ke schválení

**Datum:** 24. 12. 2026
**Repozitář:** `admin-fit-bez-casu` (administrace), větev `main`
**Stav:** **hotovo, necommitnuto, nenasazeno.** Čeká na tvoje schválení.
**Podklad:** [08-vysledky-t6.md](08-vysledky-t6.md)

---

## 1. Co se změnilo, v jedné tabulce

| Soubor | Změna |
|---|---|
| `lib/integrations/processor.ts` | jádro opravy: zrušená chyba `systeme_tag_already_present`, zrušená větev pro obnovu, obě integrace nezávisle |
| `lib/integrations/processor.test.ts` | 11 nových testů, 3 upravené |
| `lib/integrations/products.ts` | komentář, proč `renewal` už neřídí zacházení se štítkem |
| `components/integrations/integration-event-detail.tsx` | upozornění „Uvítací e-mail neodešel" u dotčených událostí |

Celkem **250 přidaných a 76 odebraných řádků ve čtyřech souborech**. Žádná migrace,
žádná změna databáze, žádná změna konfigurace.

---

## 2. Jednotlivé body tvého zadání

### „Odstraň blokování legitimního opakovaného nákupu"

Chyba `systeme_tag_already_present` je pryč. Už přítomný štítek je teď správný
cílový stav: zpracování ho ověří, nepřidává ho podruhé a pokračuje dál.

### „Odstraň neúčinnou logiku opakovaného přidávání štítku"

Větev `product.renewal && tagWasPresent` (odebrat → přidat) je pryč. T6 ukázal,
že nic nedoručí. Příznak `renewal` v `products.ts` zůstal — pravdivě popisuje
produkt 153112 — ale **neřídí už zacházení se štítkem** a je to u něj napsané.

Fáze `removal_started` a `removed` už nikdy nevzniknou. Události rozpracované
dřív je ale v databázi mít můžou, takže je kód **dál umí dočíst**: štítek jen
přidá zpátky. Na to je samostatný test.

### „Přidělení přístupu do Fit Talíře nesmí být blokováno selháním Systeme.io"

Pořadí se obrátilo a hlavně se **rozpojilo**. Dřív běžely za sebou a Systeme.io
bylo první, takže cokoli v něm selhalo, vzalo s sebou i přístup. Teď se obě části
spustí samostatně a chyba jedné nebrání druhé:

| Situace | Dřív | Teď |
|---|---|---|
| Systeme.io nedostupné | přístup se vůbec nezavolal | **přístup se udělí**, událost čeká na opakování kvůli štítku |
| Fit Talíř nedostupný | štítek přiřazen, přístup chybí | **štítek přiřazen**, událost čeká na opakování kvůli přístupu |
| opakovaný nákup | trvalá chyba, žádný přístup, žádná konverze | **vše proběhne** |

Opakovat je bezpečné u obou: Fit Talíř drží nákup podle dokladu SimpleShopu
a na druhé doručení odpoví `duplicate`, štítek se přidává jen tehdy, když na
kontaktu není.

### „Zajisti vznik správné zakázky, nákupu, workflow a nákupní konverze"

Zakázka, nákup a workflow vznikaly i dřív — `provisionPurchase` běží před místem,
kde se to lámalo. Co se opravdu ztrácelo, byl **přístup a konverze**, protože
trvalá chyba padla dřív než obojí. Teď událost u opakovaného nákupu dojde až do
`completed`, takže se odešle i měření. Test to ověřuje pro druhý, třetí i čtvrtý nákup.

### „Zachovej všechny kontroly plateb, souhlasů, testovacích objednávek a idempotence"

Nedotčené. `verifyPaidOrder`, kontrola částky, měny a režimu TEST, převzetí události
přes databázové RPC s pronájmem, `admin_provisioned_at`, kontrola shody kontaktu
i identity štítku — všechno zůstalo tak, jak bylo.

### „Nedokončené doručení e-mailu nesmí být nesprávně označeno za úspěšné"

Tohle byla nejcitlivější část. Objednávka je zpracovaná **celá**, ale uvítací e-mail
při opakovaném nákupu neodejde — a událost `completed` by to zakrývala.

Řešení bez migrace: `tag_was_present` se v databázi ukládalo už dřív a nese přesně
tu informaci. Administrace u takové události teď vypíše žluté upozornění:

> **Uvítací e-mail neodešel.** Kontakt měl cílový štítek už před touhle objednávkou.
> Pravidlo automatizace se spustilo, ale kampaň v systeme.io se podruhé nerozběhne,
> takže zákaznici žádný e-mail nepřišel. Zbytek objednávky je v pořádku: zakázka,
> nákup i přístup vznikly a konverze odešla. Dokud nebude opakované doručení
> vyřešené, pošli uvítací zprávu ručně.

Do té doby, než T7 rozhodne, čím e-mail posílat, je tohle maximum, které nelže.

### „Zachovej možnost bezpečného dokončení neúspěšných částí objednávky"

Ruční opakování zůstalo beze změny. Navíc jsou teď obě integrace samostatně
opakovatelné: opakování dožene jen tu část, která chybí, a na té hotové nic nezmění.

Když selžou **obě**, událost se uzavře pod kódem té **opakovatelné** — opakování je
bezpečné a může ji vyřešit, zatímco trvalá chyba opakováním nezmizí. Ta druhá se
nesmí ztratit, takže se připíše do zprávy („Zároveň selhala druhá část: …").
Obě zprávy jsou z bezpečného výčtu, nemůžou nést URL ani token.

---

## 3. Testy

Přibylo **11 testů**, 3 jsem upravil (tvrdily opak toho, co teď platí).

| Sada | Co pokrývá |
|---|---|
| opakovaný nákup téhož produktu | první nákup; druhý, třetí i čtvrtý; zápis `tagWasPresent`; vznik zakázky a nákupu |
| výpadky jednotlivých integrací | výpadek Systeme.io nezadrží přístup; výpadek Fit Talíře nezadrží štítek; selhání obou; trvalá chyba v obou |
| opakované doručení a souběh | dokončená fáze se nespustí podruhé; štítek přidaný mezitím jiným během; zastaralá fáze z dřívější větve |

Upravené: „už přítomný štítek je cílový stav" (dřív „fails closed"), „obnova podpory
štítek neodebírá" (dřív „removes and re-adds"), „přístup se předává dřív než štítek"
(dřív opačné pořadí).

### Výsledky

| Kontrola | Výsledek |
|---|---|
| `tsc --noEmit` | **0** |
| `eslint .` | **0** |
| `vitest run` | **2933 testů v 188 souborech, vše prošlo** |
| `next build` | **0** |

Všechno přes `narocna-uloha`, nejvyšší špička paměti 1 G.

---

## 4. Co tahle oprava neřeší

**Uvítací e-mail při opakovaném nákupu pořád neodejde.** Oprava zařizuje, že se
kvůli tomu neztratí přístup, zakázka ani konverze, a že to administrace nezamlčí.
Samotné doručení e-mailu rozhodne až T7 ([09-plan-t7.md](09-plan-t7.md)).

Druhá věc: pokud Systeme.io nebo Fit Talíř vypadne, událost zůstane ve stavu
`retryable_error` a čeká na opakování. **Dnes ho musí spustit člověk tlačítkem.**
Automatické opakování každých pět minut je bod 3 tvého zadání a zatím hotové není.

---

## 5. Co doporučuju dál

1. **Schválit tenhle rozsah** a nasadit ho — sám o sobě vrací opakovanému nákupu
   přístup i měření a nic nerozbíjí.
2. **Schválit T7** a změřit, čím doručit e-mail.
3. Teprve potom **sweep endpoint a timer**, s kontrolními body podle toho, co
   vyjde z T7. Ty dvě části spolu souvisejí: co se bude opakovat, závisí na tom,
   jak bude doručení e-mailu vypadat.

---

## Dodatek 25. 12. 2026 — potřebná navazující změna

Test T7 ukázal, že přímá akce **Poslat e-mail** v pravidle automatizace
Systeme.io funguje spolehlivě i při druhém a třetím spuštění
([11-vysledky-t7.md](11-vysledky-t7.md)), ale spouští ji jedině **přidání**
štítku. Cyklus odebrat → přidat, který tahle oprava odstranila jako
neúčinný, bude proto potřeba vrátit — nově **bezpodmínečně pro každý
zaplacený nákup**, ne jen pro `renewal`, a se zápisem do `mutation_phase`.

Zbytek rozsahu téhle opravy zůstává v platnosti beze změny.

**Nenasazovat samostatně.** Oprava a navazující změna patří do jednoho
nasazení spolu s pravidly v Systeme.io.
