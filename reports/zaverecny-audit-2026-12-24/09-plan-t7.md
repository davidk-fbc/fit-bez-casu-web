# Plán testu T7 — jak doručit e-mail při opakovaném nákupu

**Datum:** 24. 12. 2026
**Stav:** **PROVEDENO 24.–25. 12. 2026.** Výsledky: [11-vysledky-t7.md](11-vysledky-t7.md).
Oproti plánu vznikl jen **jeden** testovací štítek místo dvou — tarif Systeme.io
další štítek nepovolil (strop 10). Varianty A a B proto běžely postupně na témže
štítku. Všechny nově vytvořené objekty jsou uklizené kromě e-mailu akce, který
Systeme.io mazat neumí (viz oddíl 8 výsledků).
**Navazuje na:** [08-vysledky-t6.md](08-vysledky-t6.md)

---

## 1. Co se změnilo od zadání

Při přípravě plánu jsem si otevřel katalog akcí pravidel automatizace v Systeme.io
(formulář pro nové pravidlo, **nic jsem neuložil** — seznam pravidel má dál 9 položek).
Zjistil jsem dvě věci, které plán zjednodušují:

| Akce v katalogu | Co umí |
|---|---|
| Přihlásit k odběru kampaně | to, co dnes dělají všechna pravidla — a co u opakování selhalo |
| **Odhlásit z kampaně** | varianta A je automatizovatelná **bez zásahu do API** |
| **Poslat e-mail** | „Pošlete e-mail kontaktu" — **přímé odeslání, kampaň k tomu není potřeba** |

**Workflow tedy není potřeba.** Obě varianty se dají otestovat i nasadit pravidlem
automatizace, což je výrazně menší zásah než nový typ automatizace. Varianta B
v původním zadání počítala s workflow; testovat budu místo toho **přímou akci
„Poslat e-mail" v pravidle**, protože dělá totéž jednodušeji.

Druhá věc: kontakt jsem podle tvého pokynu **odhlásil z kampaně Osobní rozbor**
(Akce → Odhlásit z kampaně). Naplánovaný e-mail na 27. 12. je tím zrušený — počet
kontaktů na prvním kroku kampaně klesl z 1 na 0 a kampaň zmizela ze seznamu
v detailu kontaktu. Štítky jsem mu ponechal, kontakt je zachovaný pro T7.

---

## 2. Proč je „Poslat e-mail" nadějná

T6 ukázal, že pravidlo se spustí **pokaždé** — třikrát za sebou, spolehlivě. Selhala
až jeho akce, protože „přihlásit" nemá u už přihlášeného kontaktu co udělat.
U akce „poslat e-mail" žádný takový důvod k nečinnosti není.

Pokud se to potvrdí, otevírá se řešení, které **nepotřebuje žádný nový štítek**:

> Pravidlo u produktu posílá uvítací e-mail **přímo** (akce „Poslat e-mail"), a kampaň
> si ponechá jen **odložené** navazující kroky. Při prvním nákupu dorazí e-mail a kontakt
> se zapíše do kampaně kvůli pokračování; při druhém a dalším dorazí e-mail znovu,
> zatímco odložené kroky se už neopakují — což je správně, pozvánku na WhatsApp
> nikdo nepotřebuje dvakrát.

Tohle **není** další zákaznický štítek na každý nákup, který jsi zakázal. Je to změna
toho, čím se e-mail doručuje. Rozhodovat o něm ale nebudu dřív, než to T7 změří.

---

## 3. Izolovaná konfigurace pro test

Nic z toho se nedotkne existujících kampaní ani pravidel zákaznic.

| # | Co založím | K čemu | Smazat po testu |
|---|---|---|---|
| 1 | štítek **`test-t7-a`** | spouštěč varianty A | ano |
| 2 | štítek **`test-t7-b`** | spouštěč varianty B | ano |
| 3 | kampaň **`TEST T7`**, 2 kroky: zpoždění 0 a 5 minut | cíl varianty A | ano |
| 4 | pravidlo **`TEST T7 A`**: štítek `test-t7-a` přidán → *Odhlásit z kampaně TEST T7* → *Přihlásit k odběru kampaně TEST T7* | varianta A | ano |
| 5 | pravidlo **`TEST T7 B`**: štítek `test-t7-b` přidán → *Poslat e-mail* (jednoduchý testovací text) | varianta B | ano |

Dva štítky, ne jeden, aby se výsledky obou variant nepletly. Oba jsou **testovací
artefakty se zřetelným názvem**, ne řešení opakovaných nákupů — ten jsi zakázal
a nenavrhuju ho.

Jediný kontakt, který kdy tyhle štítky dostane, je **David Test T6**
(`davidkrulisek+t62412@gmail.com`, ID 460498363).

---

## 4. Průběh

Obě varianty projdou stejnými čtyřmi otázkami. Celkem **zhruba 45 minut**.

### Varianta A — odhlásit a znovu přihlásit

| Krok | Co udělám | Co čekám, když A funguje |
|---|---|---|
| A1 | přidám `test-t7-a` | e-mail 1 ihned, e-mail 2 za 5 minut |
| A2 | po doběhnutí odeberu a přidám znovu | **oba e-maily znovu** |
| A3 | totéž potřetí | **oba e-maily potřetí** |
| A4 | přidám počtvrté **uvnitř pětiminutového okna** | tady se měří duplicita: přijde e-mail 2 jednou, dvakrát, nebo se zruší? |

### Varianta B — přímé odeslání e-mailu

| Krok | Co udělám | Co čekám, když B funguje |
|---|---|---|
| B1 | přidám `test-t7-b` | testovací e-mail ihned |
| B2 | odeberu a přidám znovu | **e-mail podruhé** |
| B3 | totéž potřetí | **e-mail potřetí** |
| B4 | dvě přidání rychle po sobě | kolik e-mailů dorazí — dva, nebo jeden? |

U obou variant odečítám z detailu kontaktu: seznam odeslaných e-mailů s časem,
počet úloh automatizace a zápis kampaně. Tvoje schránka slouží jako nezávislá kontrola.

---

## 5. Co z toho vyplyne

| Výsledek | Důsledek |
|---|---|
| **B funguje** | doporučím přímé odeslání z pravidla. Žádný nový štítek, žádný vlastní odesílatel, kampaň si ponechá jen odložené kroky. |
| **B nefunguje, A ano** | doporučím odhlášení + přihlášení v pravidle — ale s výhradou níže. |
| **ani jedno** | zbývá vlastní transakční odesílatel v administraci. Předložím návrh zvlášť. |

### Výhrada u varianty A, kterou je potřeba změřit, ne odhadnout

Odhlášení z kampaně **ruší naplánované kroky**. Pokud zákaznice nakoupí podruhé
ve chvíli, kdy jí ještě běží kampaň z prvního nákupu, varianta A jí tu rozběhnutou
sekvenci utne a spustí ji od začátku. U kampaně Osobní rozbor, kde je druhý krok
odložený o tři dny, je to okno tři dny dlouhé. Proto je krok A4 v plánu povinný —
a proto A nedoporučím, dokud neuvidím, co přesně v tom okně udělá.

---

## 6. Úklid

Po testu smažu obě pravidla, kampaň i oba štítky a stav zaznamenám. Testovací kontakt
nechám — mazat ho budeš chtít až po závěrečném ověření. Zůstanou mu odeslané
testovací e-maily v historii; ty se smazat nedají.

---

## 7. Co potřebuju od tebe

**Jen souhlas se založením pěti testovacích objektů z oddílu 3.** Nic jiného
připravovat nemusíš — kontakt je ve správném stavu a průběh si přečtu v Systeme.io.
