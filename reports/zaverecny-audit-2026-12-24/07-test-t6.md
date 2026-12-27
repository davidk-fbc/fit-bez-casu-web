# Test T6 — spustí opakované přidání štítku kampaň znovu?

**Datum přípravy:** 24. 12. 2026
**Stav:** PROVEDENO 24. 12. 2026 — výsledky v [08-vysledky-t6.md](08-vysledky-t6.md)
**Pozor:** oddíl 2 volí kampaň „4týdenní podpora" pro obě části; část B nakonec musela proběhnout na kampani Osobní rozbor jídelníčku. Důvod je v 08 oddílu 4.
**Navazuje na:** [03-plan-oprav.md](03-plan-oprav.md) oddíl 2, [06-komunita-uzavreni.md](06-komunita-uzavreni.md).

---

## 1. Co test rozhoduje

Celá oprava opakovaných nákupů stojí na jediné otázce, kterou nejde zjistit čtením:

> **Když se štítek odebere a znovu přidá, spustí Systeme.io kampaň znovu?**

Dnes to nikdo neví. Kód administrace tuhle větev u obnovy podpory má, ale štítek
`zakaznik-obnova-4-tydny-podpory` má v Systeme.io **4 přidání a 0 odstranění** — v ostrém
provozu neproběhla ani jednou. API Systeme.io přihlášení ke kampani nepřečte, takže
z venku se to zjistit nedá.

Podle výsledku se rozhodne mezi dvěma opravami:

| Výsledek | Oprava |
|---|---|
| kampaň se spustí znovu | zrušit výjimku `systeme_tag_already_present` a dělat „odebrat → přidat" u všech produktů |
| kampaň se nespustí | štítek nestačí; bude potřeba jiný návrh — **a ten ti předložím dřív, než cokoli změním** |

Druhou možnost neřeším automatickým zakládáním dalších štítků. Pokud test dopadne
špatně, napíšu návrh, který musí obstát pro **libovolný počet opakovaných nákupů**,
ne jen pro druhý.

---

## 2. Na čem se testuje a proč

**Kampaň: „4týdenní podpora" (1169499), štítek `zakaznik-4-tydny-podpory`.**

| Krok | ID | Zpoždění | Předmět |
|---|---|---|---|
| 1. | 5933995 | **0 s** (ihned) | 💙 Tvoje 4 týdny osobní podpory… |
| 2. | 6093822 | **300 s = 5 minut** | 💙 Přidej se k nám na WhatsApp |

*(kampaň má navíc 6 neaktivních kroků — ty se spustit nesmějí a budu to hlídat)*

Proč právě tahle kampaň:

1. **Je to přesně ten případ, kde chyba bije.** 4týdenní podpora je produkt
   „na první nákup" (153111), takže opakovaný nákup dnes skončí na
   `systeme_tag_already_present`.
2. **Má pětiminutové okno mezi e-maily.** Bez něj nejde otestovat chování během
   probíhající kampaně — kampaň obnovy má jediný krok se zpožděním 0 s a doběhne dřív,
   než by se dalo zasáhnout.
3. **Pravidlo dělá jen jednu věc.** Ověřeno dnes ve všech 9 pravidlech automatizace:
   `Štítek přidán zakaznik-4-tydny-podpory → Přihlásit k odběru kampaně 4týdenní
   podpora`. Žádný kurz, žádná komunita, žádný přístup. Testovací kontakt tedy nemůže
   nic nečekaného získat.

### Výchozí stav (zaznamenáno před testem)

| Štítek | Přidání | Odstranění |
|---|---|---|
| **`zakaznik-4-tydny-podpory`** | **5** | **0** |
| `zakaznik-obnova-4-tydny-podpory` | 4 | 0 |
| `zakaznik-osobni-rozbor` | 3 | 1 |

| Krok kampaně | Kontaktů dnes |
|---|---|
| 5933995 (1. e-mail) | 0 |
| 6093822 (2. e-mail) | 3 |

---

## 3. Co máš připravit — jediná věc

**Jeden testovací kontakt v Systeme.io** (CRM → Kontakty):

| Požadavek | Proč |
|---|---|
| E-mailová adresa, do které vidíš | ať můžeš potvrdit, že zpráva opravdu dorazila |
| **Žádný štítek `zakaznik-*`**, hlavně ne `zakaznik-4-tydny-podpory` | jinak se nezměří první přiřazení a test ztratí smysl |
| Není to zákaznice ani QA účet Fit Talíře | `krulichd@seznam.cz`, `davidkrulisek@gmail.com` ani `davidkrulich@gmail.com` použít nesmíme |
| Stačí, že existuje v CRM | nic se nekupuje, žádná objednávka ani platba nevzniká |

**Napiš mi tu adresu** a test spustím. Nic jiného připravovat nemusíš — průběh si
přečtu přímo v Systeme.io (detail kontaktu vede seznam odeslaných e-mailů s časem),
tvoje schránka slouží jako nezávislá kontrola.

---

## 4. Průběh — krok za krokem

Celé to trvá **zhruba 35 minut**. U každého kroku píšu, co čekám; pokud se stane něco
jiného, je to samo o sobě výsledek a zapíšu ho.

### Část A — tři spuštění po dokončení kampaně

| Čas | Krok | Co udělám | Co čekám |
|---|---|---|---|
| T+0 | **A1** | přidám štítek | 1. e-mail ihned |
| T+5 | — | čekám | 2. e-mail; kampaň doběhla |
| T+7 | **A2** | odeberu štítek, počkám 60 s, přidám znovu | 1. e-mail **podruhé** |
| T+12 | — | čekám | 2. e-mail podruhé |
| T+14 | **A3** | odeberu, počkám 60 s, přidám **potřetí** | 1. e-mail **potřetí** |
| T+19 | — | čekám | 2. e-mail potřetí |

Tři kola, ne dvě — protože tvůj požadavek zní, že řešení musí fungovat i při třetím
a každém dalším nákupu. Kdyby se druhé kolo povedlo a třetí ne, znamenalo by to, že
Systeme.io si pamatuje historii, a oprava by musela vypadat jinak.

### Část B — zásah do běžící kampaně

| Čas | Krok | Co udělám | Co sleduju |
|---|---|---|---|
| T+21 | **B1** | odeberu štítek, počkám, přidám | 1. e-mail dorazí, běží pětiminutové okno |
| T+23 | **B2** | **uvnitř okna** odeberu štítek a hned ho přidám | — |
| T+28 | **B3** | čekám a odečítám | dorazí 2. e-mail jednou, dvakrát, nebo vůbec? |

### Úklid

| Krok | Co |
|---|---|
| C1 | odeberu štítek z testovacího kontaktu |
| C2 | zapíšu konečný stav počtů přidání/odstranění u štítku |
| C3 | zkontroluju, že se nespustil žádný z 6 neaktivních kroků kampaně |

---

## 5. Co z výsledků vyplyne

### Část A

| Výsledek | Závěr | Oprava |
|---|---|---|
| e-maily dorazí ve všech třech kolech | přidání štítku je samostatná událost bez ohledu na historii | **sjednotit chování**: „odebrat → přidat" u všech produktů, zrušit výjimku |
| dorazí v 1. kole, v dalších ne | pravidlo se spustí jen při prvním přiřazení | **štítek nestačí** — předložím návrh (oddíl 6) |
| dorazí v 1. a 2., ve 3. ne | Systeme.io si pamatuje historii | totéž, a o důvod naléhavěji |

### Část B

| Výsledek | Co to znamená pro opravu |
|---|---|
| 2. e-mail dorazí jednou | nejlepší případ — opakovaný nákup během běžící kampaně nic nerozbije |
| dorazí dvakrát | zákaznice dostane zprávu dvakrát; nepříjemné, ne nebezpečné — ošetří se tím, že se odebrání odloží, dokud kampaň běží |
| nedorazí vůbec | **zásah ruší naplánované kroky** — oprava musí před odebráním zjistit, jestli kampaň běží, a pokud ano, počkat |

---

## 6. Pokud štítky nestačí (připravuju předem, ne až potom)

Kdyby část A dopadla špatně, nebudu zakládat další štítky „protože to jinak nejde".
Návrh bude muset splnit tři podmínky, jinak ho nepředložím:

1. **funguje pro n-tý nákup**, ne jen pro druhý — žádné `…-opakovany`, `…-opakovany-2`;
2. **nevyžaduje ruční práci** při každém dalším nákupu;
3. **nepošle zákaznici nic navíc**, když se webhook doručí dvakrát.

Reálné cesty jsou dvě: doručovat opakovaný nákup jinou automatizací než štítkem
(např. workflow Systeme.io, které umí spouštět vícekrát), nebo poslat e-mail přímo
z administrace místo přes kampaň Systeme.io. Kterou z nich doporučím, se ukáže podle
toho, **proč** se kampaň nespustila. Rozhodovat to teď by bylo hádání.

---

## 7. Vedlejší účinky, které test zanechá

Říkám je dopředu, ať tě za měsíc nepřekvapí čísla:

* testovacímu kontaktu přijde **až 8 e-mailů** (4 kola × 2 zprávy), pokud opakování
  funguje; pokud ne, tak jen 2;
* u štítku `zakaznik-4-tydny-podpory` vyskočí **počet přidání o 4 a odstranění o 4**;
* u obou kroků kampaně vyskočí **počet kontaktů**;
* v detailu testovacího kontaktu zůstane historie odeslaných e-mailů.

Nic z toho se netýká zákaznic ani ostrých objednávek. Žádná objednávka, platba ani
zakázka v administraci nevznikne.
