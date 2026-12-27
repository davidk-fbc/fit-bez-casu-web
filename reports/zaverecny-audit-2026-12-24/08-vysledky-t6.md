# Výsledky testu T6 — opakovaný štítek kampaň nespustí

**Provedeno:** 24. 12. 2026, 22:42–23:07 (časy Systeme.io, středoevropský čas)
**Kontakt:** David Test T6, `davidkrulisek+t62412@gmail.com`, ID 460498363
**Plán testu:** [07-test-t6.md](07-test-t6.md)
**Zásah do produkce:** žádný. Nevznikla objednávka, platba, zakázka ani záznam v administraci.

---

## 1. Výsledek jednou větou

**Opakované přidání štítku kampaň znovu nespustí.** Pravidlo automatizace se spustí
pokaždé, ale jeho akce „Přihlásit k odběru kampaně" je pro už přihlášený kontakt
prázdná operace — a odebrání štítku kontakt z kampaně neodhlásí.

Tím padá oprava, kterou jsem navrhoval v [03-plan-oprav.md](03-plan-oprav.md): sjednotit
chování na „odebrat → přidat" u všech produktů. **Nefungovalo by to.** Zároveň to
znamená, že **současná větev pro obnovu podpory v administraci je neúčinná** —
`processTagMutation` ji pro `product.renewal` provádí, ale e-mail z ní nevzejde.
V ostrém provozu se nikdy nespustila (štítek obnovy měl 4 přidání, 0 odstranění),
takže se to nemělo jak projevit.

---

## 2. Výchozí stav kontaktu (ověřeno před testem)

| Položka | Hodnota |
|---|---|
| Štítky | **žádné** |
| E-maily | 0 |
| Kampaně | žádné |
| Úlohy automatizace | 0 |
| Předplatná, platby, kurzy, komunity | žádné |

---

## 3. Část A — tři spuštění po dokončení kampaně

Kampaň **4týdenní podpora** (1169499), štítek `zakaznik-4-tydny-podpory`.

| Kolo | Štítek odebrán | Štítek přidán | Pravidlo se spustilo | E-mail 1 | E-mail 2 |
|---|---|---|---|---|---|
| **A1** | — | 22:42 | ✅ 22:42 | ✅ 22:43 | ✅ 22:47 |
| **A2** | 22:49 | 22:51 | ✅ 22:51 | ❌ **nic** | ❌ **nic** |
| **A3** | 22:56 | 22:57 | ✅ 22:57 | ❌ **nic** | ❌ **nic** |

Stav po části A: **3 úlohy automatizace, 2 odeslané e-maily** — oba z prvního kola.
Po A2 jsem čekal ještě čtyři a půl minuty, aby se vyloučilo zpoždění. Nepřišlo nic.

Žádný ze **6 neaktivních kroků** kampaně se nespustil.

### Proč

Kontakt zůstává v kampani přihlášený i po odebrání štítku — sekce „Kampaně" v jeho
detailu ho ukazuje nepřetržitě. Sedí zaparkovaný na posledním kroku kampaně
(počet kontaktů u kroku 6093822 se po A1 zvedl z 3 na 4 a dál se nehýbal). Akce
„Přihlásit k odběru kampaně" pak nemá co udělat: kontakt už přihlášený je.

V kampani ani není co přepnout. Dialog „Upravit kampaň" nabízí **jen Název a Popis**
— žádnou volbu typu „umožnit opakované přihlášení". (Dialog jsem otevřel a zavřel
tlačítkem Zrušit, nic jsem neuložil.)

---

## 4. Část B — zásah do probíhající kampaně

Část A zaparkovala kontakt na konci kampaně 4týdenní podpory, takže běžící kampaň
už z ní nešlo udělat. Použil jsem proto kampaň **Osobní rozbor jídelníčku** (1169498),
jejíž druhý krok má zpoždění **3 dny** — tedy skutečně běžící kampaň s čekajícím krokem.

| Čas | Co | Výsledek |
|---|---|---|
| 23:02 | přidán štítek `zakaznik-osobni-rozbor` | pravidlo spuštěno, kontakt zaparkován na kroku 1 |
| 23:03 | — | ✅ e-mail „Teď se podíváme na tvůj jídelníček…" |
| 23:04 | **uvnitř okna** štítek odebrán | kontakt zůstává v kampani |
| 23:05 | **uvnitř okna** štítek přidán zpět | pravidlo spuštěno podruhé |
| 23:07 | odečet | **žádný další e-mail**, kontakt stále na kroku 1, čekající krok nezrušen |

Zásah do běžící kampaně tedy **nic nezdvojí ani nezruší** — chová se stejně jako
v části A: pravidlo proběhne, kampaň se nehne.

**Co test neověřil:** druhý krok kampaně odejde až 27. 12. kolem 23:03. Že je
naplánovaný, plyne z toho, že kontakt dál sedí na kroku 1 a počty u kroků se
nezměnily; že skutečně dorazí, se dá potvrdit teprve ten den. Netvrdím to jako fakt.

---

## 5. Co se tím změnilo na popisu škody

Tohle je důležitější než samotný e-mail. Při opakovaném nákupu se zpracování
v administraci zastaví uprostřed řetězce — `processTagMutation` vyhodí
`systeme_tag_already_present` jako **trvalou** chybu. V kódu je to ale **dřív**,
než se stihnou tři další věci:

| Pořadí v `processClaimedEvent` | Při opakovaném nákupu |
|---|---|
| ověření platby, `provisionPurchase` (zakázka + záznam nákupu) | ✅ proběhne |
| **`processTagMutation`** | ❌ **vyhodí trvalou chybu** |
| `fitTalir.grantAccess()` | ❌ **nikdy se nezavolá** |
| `finish(completed)` | ❌ událost skončí jako `permanent_error` |
| `runMeasurement()` | ❌ **konverze se neodešle do GA4 ani Meta** |

Tlačítko pro ruční opakování se přitom v administraci zobrazuje **jen u stavu
`retryable_error`**, takže u trvalé chyby není čím událost dohnat.

Jinými slovy: **chybějící e-mail je ta menší část problému.** Zákaznice při
opakovaném nákupu nedostane přístup do Fit Talíře a nákup se vůbec nezměří.
To se dá opravit hned a nezávisle na tom, jak se vyřeší e-mail.

---

## 6. Doporučená implementace

### Krok 1 — opravit řetězec (doporučuji udělat jako první, samostatně)

Nezávisí to na ničem v Systeme.io a vrací to opakovanému nákupu přístup i měření.

1. **Zrušit `systeme_tag_already_present` jako chybu.** Už přítomný štítek je
   korektní cílový stav, ne důvod k zastavení. Zajistit štítek idempotentně a pokračovat.
2. **Zrušit i větev „odebrat → přidat" pro `product.renewal`.** Test ukázal, že
   nedělá nic užitečného, jen zbytečně mění stav kontaktu.
3. **Přesunout `fitTalir.grantAccess()` před zpracování štítku** — to jsi už schválil
   v předchozím kole. Po opravě podle bodu 1 je to pojistka pro případ, že by
   Systeme.io selhalo z jiného důvodu.
4. **Upravit `invalid_mutation_phase`**, aby opakovaný nákup nebyl neplatný stav.
5. Dopsat testy: opakovaný nákup téhož produktu musí skončit `completed`, udělit
   přístup a odeslat měření; dvojí doručení téhož webhooku nesmí udělat nic dvakrát.

Dotčené soubory: `lib/integrations/processor.ts` a `lib/integrations/processor.test.ts`
(dnešní test na řádku 267 bude po změně tvrdit opak toho, co má).

### Krok 2 — e-mail při opakovaném nákupu

Tady **nemám hotové řešení a nebudu nic zakládat bez tvého svolení.** Jsou dvě cesty
a obě mají cenu:

| Cesta | Jak by fungovala | Co to stojí | Riziko |
|---|---|---|---|
| **Workflow v Systeme.io** | spouštěč „štítek přidán" → akce „odeslat e-mail" přímo, ne přes přihlášení ke kampani | jedno workflow na produkt; dnes jich máš **0** | **neověřeno**, že se workflow pro stejný kontakt spustí opakovaně — to je přesně ta vlastnost, která selhala u kampaní |
| **Odeslat e-mail z administrace** | administrace o nákupu ví, je idempotentní na událost a bude mít opakování běhů | nový odesílatel transakčních e-mailů (dnes v projektu **žádný není**) + napsat text | žádné cizí chování, ale je to kus práce navíc |

**Doporučuji napřed ověřit, jestli jde e-mail poslat jinak než kampaní.** Plán je
v [09-plan-t7.md](09-plan-t7.md). Při jeho přípravě se ukázalo, že workflow není
potřeba: pravidlo automatizace umí jako akci i **„Poslat e-mail"** a **„Odhlásit
z kampaně"**. Založení testovacích objektů je ale změna konfigurace Systeme.io,
takže čekám na souhlas.

Pokud workflow neuspěje, zbývá odesílání z administrace — a to je stejně
dlouhodobě lepší: transakční e-mail o nákupu nemá viset na marketingovém nástroji.

### Co nedoporučuji

**Zakládat druhý štítek** typu `zakaznik-4-tydny-podpory-opakovany`. U druhého nákupu
by to fungovalo, u třetího znovu ne — narazilo by to na úplně stejnou zeď. To je
přesně ten druh řešení, které jsi odmítl.

---

## 7. Stav testovacího kontaktu a co s ním

Nechal jsem ho tak, jak test skončil — mazat jsi ho zatím nechtěl.

| Položka | Stav |
|---|---|
| Štítky | `zakaznik-osobni-rozbor`, `zakaznik-4-tydny-podpory` |
| Odeslané e-maily | 3 (22:43, 22:47, 23:03) |
| Úlohy automatizace | 5 |
| Kampaně | obě, v obou zaparkovaný |

**Naplánovaný e-mail je zastavený.** Kontakt měl na 27. 12. kolem 23:03 čekat druhý
e-mail kampaně Osobní rozbor. Odebrání štítku ho nezastaví — to je právě ten
mechanismus, který test odhalil — takže jsem 24. 12. ve 23:20 použil
**Akce → Odhlásit z kampaně**. Ověřeno: počet kontaktů na prvním kroku kampaně
klesl z 1 na 0 a kampaň zmizela ze seznamu v detailu kontaktu. Štítky i kontakt
zůstávají zachované pro T7.

### Změny v číslech, které test zanechal

| Štítek | Přidání | Odstranění |
|---|---|---|
| `zakaznik-4-tydny-podpory` | 5 → **8** | 0 → **2** |
| `zakaznik-osobni-rozbor` | 3 → **5** | 1 → **2** |

| Krok kampaně | Kontaktů |
|---|---|
| Podpora4T 6093822 | 3 → **4** |
| Rozbor 5933997 | 0 → **1** |

U obou kroků kampaně 4týdenní podpory stoupl počet odeslaných e-mailů shodně
o jeden — tedy jedno doručení na tři přihlášení.
