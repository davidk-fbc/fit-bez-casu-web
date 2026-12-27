# Test T7 — opakované doručení e-mailů (výsledky)

**Stav:** PROVEDENO 24.–25. 12. 2026
**Kontakt:** David Test T6, `davidkrulisek+t62412@gmail.com`, ID 460498363
**Časy:** středoevropský čas (CET), tak jak je zobrazuje Systeme.io

Test proběhl výhradně na testovacím kontaktu. Nevznikla žádná objednávka
ani platba. Produkční kampaně a pravidla zákaznic zůstaly nedotčené —
před testem i po něm je v účtu **9 pravidel, 9 kampaní a 9 štítků**.

---

## 1. Odchylka od schváleného plánu

Plán počítal s pěti testovacími objekty, mezi nimi se **dvěma** štítky
(`TEST-T7-a-kampan` a `TEST-T7-b-email`). Při zakládání druhého štítku
Systeme.io odmítlo zápis hláškou:

> Váš plán vám neumožňuje vytvářet další štítky

Účet je na **stropu 10 štítků** a devět z nich je produkčních. Dialog jsem
zrušil, druhý štítek nevznikl.

Test jsem proto upravil: obě varianty běžely **postupně na jediném štítku**
`TEST-T7-a-kampan`. Nejdřív varianta A, pak jsem témuž pravidlu vyměnil akce
za variantu B. Výsledky to nijak neznehodnocuje — každá varianta má vlastní
sadu spuštění — ale je to **zásadní architektonické zjištění**: zakládat
další štítek pro každý opakovaný nákup není jen nevhodné, na současném
tarifu to **není technicky možné**.

---

## 2. Testovací objekty

| Objekt | ID | Popis |
|---|---|---|
| Štítek | — | `TEST-T7-a-kampan` |
| Kampaň | 1263969 | `TEST-T7 kampan` |
| Krok 1 | 6462523 | „TEST-T7 krok 1", prodleva **0 s** |
| Krok 2 | 6462525 | „TEST-T7 krok 2", prodleva **300 s** |
| Pravidlo | 2609599 | spouštěč „Štítek přidán `TEST-T7-a-kampan`" |
| E-mail | 23791916 | „TEST-T7 primy e-mail" (pro variantu B) |

---

## 3. Varianta A — odhlásit z kampaně a znovu přihlásit

Pravidlo mělo dvě akce: **Odhlásit z kampaně** `TEST-T7 kampan`
a **Přihlásit k odběru kampaně** `TEST-T7 kampan`, uložené v tomto pořadí
(ověřeno čtením uloženého pravidla: `unsubscribe_from_campaign` na pozici 0,
`subscribe_to_campaign` na pozici 1).

| Běh | Štítek přidán | Pravidlo se spustilo | krok 1 | krok 2 | Výsledek |
|---|---|---|---|---|---|
| A1 — první spuštění | 23:48 | ✅ obě akce 23:48 | ❌ nic | ❌ nic | **selhal** |
| A2 — druhé spuštění | 23:54 | ✅ obě akce 23:54 | ✅ 23:54 | ✅ 00:01 | v pořádku |
| A3 — třetí spuštění | 00:03 | ✅ obě akce 00:03 | ✅ 00:04 | — (přerušil A4) | v pořádku |
| A4 — zásah **uvnitř** běžící kampaně | 00:07 | ✅ obě akce 00:07 | ❌ nic | ❌ **zanikl** | **selhal** |

### Co se stalo v běhu A1

Kontakt v kampani nebyl, odhlášení tedy mělo být bez účinku a přihlášení
mělo kampaň rozběhnout. Místo toho skončil kontakt **mimo kampaň**: oba
kroky hlásily 0 kontaktů a nepřišel žádný e-mail. Po čtyřech minutách čekání
se nic nezměnilo. Odhlášení se provedlo **až po** přihlášení, přestože je
v pravidle uložené jako první.

### Co se stalo v běhu A4

Kampaň běžela (krok 1 odeslán 00:04, krok 2 naplánovaný na ~00:09).
Odebrání a opětovné přidání štítku v 00:06–00:07 vedlo ke stejnému
převrácení pořadí. Výsledek po zásahu:

* nepřišel žádný nový krok 1,
* kontakt nebyl v kampani vůbec (oba kroky 0 kontaktů),
* **naplánovaný krok 2 beze stopy zanikl**.

### Závěr varianty A

**Nepoužitelná.** Dvě ze čtyř spuštění selhala. Pořadí akcí uvnitř jednoho
pravidla Systeme.io nezaručuje — odhlášení může doběhnout až po přihlášení
a tím kampaň tiše zruší. U skutečné zákaznice by to znamenalo, že při druhém
nákupu nejen nedostane uvítací e-mail, ale **přijde i o zbývající naplánované
zprávy z prvního nákupu**. To je horší než dnešní stav.

Rozdělit akce do dvou pravidel problém neřeší — pořadí by bylo stejně
nezaručené, jen hůř viditelné.

---

## 4. Varianta B — přímá akce „Poslat e-mail"

Témuž pravidlu jsem odebral obě kampaňové akce a nahradil je jedinou akcí
**Poslat e-mail** → „TEST-T7 primy e-mail". E-mail musel vzniknout nový;
v nabídce akce nebyl žádný existující (kampaňové e-maily se tu nenabízejí).

| Běh | Štítek přidán | E-mail odeslán | Poznámka |
|---|---|---|---|
| B1 — první spuštění | 00:14 | ✅ 00:14 | okamžitě |
| B2 — druhé spuštění | 00:17 | ✅ 00:17 | okamžitě |
| B3 — třetí spuštění | 00:22 | ✅ 00:22 | **uvnitř běžící kampaně** |

### Chování během běžící kampaně

Před během B3 jsem kontakt ručně přihlásil do `TEST-T7 kampan` (00:20,
krok 1 odeslán 00:20, krok 2 naplánovaný na ~00:25). Pak proběhl běh B3.

* 00:22 — přímý e-mail odeslán,
* 00:25 — **krok 2 kampaně dorazil v pořádku a včas**.

Přímá akce se kampaně nedotkla.

### Duplicity

Tři přidání štítku → **přesně tři e-maily**. Historie pravidla eviduje tři
spuštění akce „Poslat e-mail" (00:14, 00:17, 00:22) a žádné navíc.

### Závěr varianty B

**Funguje spolehlivě.** 3 ze 3 spuštění doručila, bez duplicit, bez vlivu na
běžící kampaň a bez zániku naplánovaných zpráv.

---

## 5. Co varianta B neřeší sama o sobě

Spouštěč je **„Štítek přidán"**. Přidání štítku, který kontakt už má, není
změna, takže pravidlo nespustí. Platí to i pro volání API `POST
/api/contacts/<id>/tags` — přesně proto původní kód házel
`systeme_tag_already_present`.

Varianta B tedy vyžaduje, aby naše strana při každém zaplaceném nákupu
provedla **odebrání a opětovné přidání** cílového štítku. To je stejný
cyklus, jaký měl starý kód, ale s jiným následkem: místo neúčinného
přihlášení do kampaně se spustí přímé odeslání, které měřitelně funguje.

Odebrání štítku je dnes bezpečné: všech devět produkčních pravidel má
spouštěč „Štítek přidán", žádné nereaguje na „Štítek odebrán".

---

## 6. Doporučená architektura doručování

### 6.1 Co udělá naše strana

Pro **každý** zaplacený nákup (první i opakovaný) stejný postup:

1. najdi kontakt (nebo ho založ),
2. **odeber** cílový štítek produktu, pokud ho kontakt má,
3. **přidej** cílový štítek,
4. předej přístup do Fit Talíře nezávisle na kroku 2–3.

Kroky 2 a 3 se zapisují do `mutation_phase` (`removal_started` → `removed`
→ `addition_started` → `added`), aby pád uprostřed cyklu nenechal zákaznici
bez štítku. Tyhle fáze už v databázi existují.

### 6.2 Jak odlišit nový nákup od opakovaného webhooku

Tohle je už vyřešené a **nepotřebuje nic nového**:

* tabulka `integration_webhook_events` má unikátní klíč
  `(provider, event_type, external_document_id, external_product_id)`,
* zpracování si událost zamyká přes `claim_systeme_webhook_event` s leasem,
* opakované doručení téhož webhooku skončí na `already_processed`
  a k cyklu se štítkem se vůbec nedostane.

**Nový nákup = nové `external_document_id` ze SimpleShopu.** Cyklus
odebrat/přidat tedy proběhne právě jednou na zaplacený doklad, a to i když
SimpleShop webhook pošle víckrát nebo se zpracování opakuje po chybě.

### 6.3 Co je potřeba nastavit v Systeme.io

Pro každý ze tří produktů jedno pravidlo:

> Štítek přidán `<štítek produktu>` → **Poslat e-mail** `<uvítací e-mail produktu>`

Uvítací e-maily musí vzniknout jako samostatné e-maily akce (kampaňové
e-maily akce „Poslat e-mail" nenabízí). Text lze převzít z prvního kroku
příslušné kampaně.

**Nové štítky nejsou potřeba** — a na současném tarifu ani nejdou založit.

### 6.4 Dvě rozhodnutí, která jsou na tobě

Obě pravidlo níž mění a obě mají dopad na zákaznici.

**(a) Co s prvním krokem kampaně.** Dnes posílá uvítací e-mail krok 1
kampaně. Po zapnutí přímého pravidla by při **prvním** nákupu dorazily dva
stejné e-maily. Možnosti:

* **(a1)** vyjmout krok 1 z kampaně a nechat uvítací e-mail výhradně na
  přímém pravidle — první i opakovaný nákup se pak chovají stejně;
* **(a2)** nechat kampaň beze změny a přímé pravidlo omezit jen na opakované
  nákupy — to ale Systeme.io neumí rozlišit, musela by to řídit naše strana
  přes zvláštní „opakovací" štítek na produkt, a ty na tarifu nejsou.

Prakticky použitelná je **(a1)**.

**(b) Zda se má při opakovaném nákupu znovu rozběhnout celá sekvence.**
Přímé pravidlo doručí jen uvítací zprávu. Navazující kroky kampaně
(u 4týdenní podpory jich je osm) se při opakovaném nákupu nespustí znovu —
kontakt v kampani zůstává tam, kde skončil. Pokud má obnova podpory projít
celou sekvenci znovu, je to samostatný úkol a varianta A pro něj použitelná
není.

### 6.5 Dopad na už hotovou opravu objednávkového systému

Oprava z 24. 12. (soubor `10-oprava-opakovaneho-nakupu.md`, zatím
nenasazená) cyklus odebrat/přidat **odstranila** jako neúčinný — což podle
T6 platilo, dokud akcí bylo přihlášení do kampaně. S variantou B přestává
platit: cyklus je naopak jediný způsob, jak přímé odeslání spustit.

Oprava proto bude potřebovat **jednu navazující změnu**: vrátit
bezfázový cyklus odebrat → přidat, nově **bezpodmínečně pro každý nákup**
(ne jen pro `renewal`), se zápisem do `mutation_phase`. Ostatní části
opravy — nezávislé předání přístupu do Fit Talíře, odstranění chyby
`systeme_tag_already_present`, nezkreslené hlášení neúspěchu, testy —
zůstávají platné beze změny.

---

## 7. Evidence ručně odeslaného uvítacího e-mailu

Ptal ses, jak administrace eviduje uvítací e-mail odeslaný dodatečně ručně.

**Odpověď: neeviduje ho vůbec.** Upozornění „Uvítací e-mail neodešel" se
na detailu události odvozuje čistě z hodnoty `tag_was_present` a nedá se
zavřít. Jakmile se jednou zobrazí, zůstane tam navždy.

Po nasazení varianty B **toto upozornění ztrácí smysl** a patří pryč —
uvítací e-mail bude chodit automaticky i při opakovaném nákupu.

Kdyby mělo zbýt místo pro ruční dořešení (například když Systeme.io selže
úplně), správné řešení je sloupec `welcome_email_resolved_at` (případně
`welcome_email_resolved_note`) na řádku události a tlačítko „Označit uvítací
e-mail za odeslaný", podle vzoru už existující akce
`retryIntegrationEventAction` (`requireAdminContext` + validace + 
`revalidatePath`). Nic z toho jsem neimplementoval — čeká to na tvoje
rozhodnutí.

---

## 8. Úklid testovacích objektů

| Objekt | Stav |
|---|---|
| Pravidlo 2609599 | ✅ smazáno (pravidel 10 → 9) |
| Kampaň 1263969 včetně obou kroků | ✅ smazána (kampaní 10 → 9) |
| Štítek `TEST-T7-a-kampan` | ✅ smazán (štítků 10 → 9) |
| E-mail 23791916 „TEST-T7 primy e-mail" | ⚠️ **nelze smazat** |
| Testovací kontakt 460498363 | ✅ zachován podle pokynu |

**K e-mailu 23791916:** Systeme.io nenabízí pro samostatný e-mail akce
žádné mazání — ani v seznamu Newslettery (ten ho vůbec nevede), ani v jeho
editoru, kde jsou pouze tlačítka „Zavřít" a „Uložit". Zkoušet neveřejné
API pro mazání v produkčním účtu jsem nepovažoval za bezpečné.

E-mail **nemůže nic odeslat** — neodkazuje na něj žádné pravidlo a kampaň
to není. Zůstává v účtu jako neaktivní koncept s názvem `TEST-T7 primy
e-mail`. Při zavádění varianty B ho lze buď přepsat na skutečný uvítací
e-mail jednoho z produktů, nebo nechat být.

**Stav testovacího kontaktu po úklidu:** má pouze dva produkční štítky
(`zakaznik-osobni-rozbor`, `zakaznik-4-tydny-podpory`), je veden už jen
u kampaně „4týdenní podpora" (zbytek po testu T6, dokončená) a nemá nic
naplánovaného. Historie odeslaných e-mailů si testovací zprávy ponechává —
to je log, nejde a nemá smysl ho mazat.

---

## 9. Co čeká na schválení

1. Rozhodnutí (a) a (b) z oddílu 6.4.
2. Navazující změna opravy objednávkového systému podle 6.5.
3. Založení tří pravidel a tří uvítacích e-mailů v Systeme.io podle 6.3.
4. Případná evidence ručního doručení podle oddílu 7.
5. Teprve pak sweep endpoint, systémový timer na VPS a společné nasazení.

Nic z toho není nasazené ani zapsané do Gitu.
