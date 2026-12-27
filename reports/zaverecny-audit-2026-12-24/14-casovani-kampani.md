# Časování tří kampaní po nasazení

**Datum:** 26. 12. 2026
**K čemu:** podklad pro ruční aktivaci připravených e-mailů, aby nevznikla
duplicitní uvítací zpráva
**Stav:** odečteno z produkce **jen čtením**, nic v Systeme.io nezměněno

---

## 0. Dvě věci, na které si dát pozor při aktivaci

**(a) Nikdy nezapínej krok „NOVÝ NÁVRH 01".** V každé ze tří sekvencí je
to kopie uvítací zprávy, kterou po nasazení posílá automatizační pravidlo.
Týká se kroků **6438075**, **6438222** a **6438232**.

**(b) Krok 6438223 je doslovná duplicita aktivního kroku 6093822.**
Oba mají předmět „💙 Přidej se k nám na WhatsApp" a oba jdou pět minut po
přihlášení. **Když zapneš 6438223 a nevypneš 6093822, přijde zákaznici
pozvánka na WhatsApp dvakrát za sebou.** Tohle je jediná duplicita, kterou
pravidlo (a) nepokrývá, protože nejde o uvítací zprávu — a právě proto se
snadno přehlédne.

---

## 1. Jedno pravidlo, které musí platit vždycky

> **První aktivní krok kampaně nesmí být uvítací zpráva.**

Po nasazení posílá uvítací zprávu přímá akce „Poslat e-mail" v automatizačním
pravidle. Každá ze tří připravených sekvencí přitom začíná **vlastní kopií
uvítací zprávy** (krok „NOVÝ NÁVRH 01"). Kdyby se zapnul i ten, dostane
zákaznice uvítací zprávu dvakrát.

## 2. Co jsem zjistil o připravených krocích

**Připravené kroky nemají nastavenou žádnou prodlevu** — `delayFromPreviousStep`
je u všech dvanácti `null`. Den v názvu („NOVÝ NÁVRH 03 · Den 7") je jen
poznámka, ne nastavení. Při aktivaci tedy musíš prodlevu u každého kroku
zadat ručně.

A pozor na to, jak se prodleva v Systeme.io počítá: **od předchozího kroku**,
ne ode dne nula. Čísla, která se mají zadat, se proto od dnů v názvech liší.
Když je první krok neaktivní, běží prodleva dalšího kroku **od přihlášení do
kampaně** — to je změřené v testu T8 (dokument 13, oddíl 2.3).

---

## 3. Osobní rozbor jídelníčku — kampaň 1169498

**Hned po nasazení** (etapa 4) zůstane aktivní jediný krok:

| Krok | Předmět | Prodleva | Výsledný den |
|---|---|---|---|
| 6093250 | Jak ti jde zapisování do Fit Talíře 💙 | 3 dny od přihlášení | 3 |

Uvítací zprávu posílá akce v pravidle 2355450. Krok 5933997 je deaktivovaný.

**Až budeš aktivovat připravenou sekvenci**, zadej tyhle prodlevy:

| Krok | Předmět | Zamýšlený den | **Prodleva k zadání** |
|---|---|---|---|
| 6438075 | (uvítací kopie) | 0 | **NEAKTIVOVAT** |
| 6438076 | Nemusíš nám ukazovat dokonalý jídelníček | 2 | **2 dny** (od přihlášení) |
| 6438077 | Máš už zapsaných pět dní? Tady je kontrolní seznam | 7 | **5 dní** |
| 6438078 | Je něco, s čím ti můžeme pomoct? 💙 | 14 | **7 dní** |
| 6438079 | Krátká připomínka k tvému osobnímu rozboru | 25 | **11 dní** |

**Ke zvážení:** starý krok 6093250 (den 3) nemá v nové sekvenci přesný
protějšek — nejblíž je mu 6438077 „Máš už zapsaných pět dní" (den 7). Není
to doslovná duplicita, ale dvě zprávy na stejné téma pár dní po sobě.
Doporučuju starý krok při aktivaci nové sekvence deaktivovat. Je to
redakční rozhodnutí, ne technická nutnost.

---

## 4. 4týdenní podpora — kampaň 1169499

**Hned po nasazení** zůstane aktivní jediný krok:

| Krok | Předmět | Prodleva | Výsledný den |
|---|---|---|---|
| 6093822 | 💙 Přidej se k nám na WhatsApp | 5 minut od přihlášení | 0 |

**Až budeš aktivovat připravenou sekvenci:**

| Krok | Předmět | Zamýšlený den | **Prodleva k zadání** |
|---|---|---|---|
| 6438222 | (uvítací kopie) | 0 | **NEAKTIVOVAT** |
| 6438223 | 💙 Přidej se k nám na WhatsApp | 0 (+5 min) | **5 minut** (od přihlášení) |
| 6438224 | Jaký byl tvůj první týden? 💙 | 7 | **7 dní** |
| 6438225 | (04) | 14 | **7 dní** |
| 6438226 | (05) | 21 | **7 dní** |
| 6438227 | (06) | 28 | **7 dní** |

> **Druhá duplicita, tentokrát doslovná.** Krok **6438223 má úplně stejný
> předmět jako aktivní krok 6093822** — „💙 Přidej se k nám na WhatsApp", oba
> pět minut po přihlášení. **Když zapneš 6438223 a nevypneš 6093822, přijde
> zákaznici pozvánka na WhatsApp dvakrát za sebou.** Při aktivaci nové
> sekvence proto krok **6093822 deaktivuj**.

(Prodleva u 6438224 je v tabulce zaokrouhlená: 7 dní po kroku, který šel
pět minut po přihlášení, znamená den 7 a 5 minut. Na nic to nemá vliv.)

---

## 5. Obnova 4týdenní podpory — kampaň 1169939

**Hned po nasazení bude kampaň bez jediného aktivního kroku.** Je to
správný stav: uvítací zprávu posílá akce v pravidle 2356528 a kampaň už
nemá co doručit. Proto se z toho pravidla odebírá i akce „Přihlásit
k odběru kampaně" — jinak by přihlašovala do prázdné kampaně.

| Krok | Předmět | Co s ním |
|---|---|---|
| 5936354 | 💙 Pokračujeme další 4 týdny | deaktivovat při nasazení |
| 6438232 | (uvítací kopie, „Ihned po") | **NEAKTIVOVAT** |

Kdybys někdy chtěl do obnovy přidat další zprávy, vrať pravidlu akci
„Přihlásit k odběru kampaně" a nech „NOVÝ NÁVRH 01" neaktivní.

---

## 6. Souhrn míst, kde by vznikla duplicita

| # | Kde | Co by se stalo |
|---|---|---|
| 1 | 1169498, krok 6438075 | druhá uvítací zpráva rozboru |
| 2 | 1169499, krok 6438222 | druhá uvítací zpráva podpory |
| 3 | 1169939, krok 6438232 | druhá uvítací zpráva obnovy |
| 4 | **1169499, krok 6438223 vedle aktivního 6093822** | **dvakrát pozvánka na WhatsApp** |

První tři řeší jediné pravidlo z oddílu 1. Čtvrtá je samostatná a snadno
přehlédnutelná — stejný předmět, stejná prodleva, dva různé kroky.

---

## 7. Jak si po aktivaci ověřit, že je to dobře

V kampani se podívej na seznam kroků a projdi ho odshora:

1. **První aktivní krok není uvítací zpráva.**
2. Žádné dva aktivní kroky nemají stejný předmět.
3. Součet prodlev odpovídá dnům v názvech.

Připravené kroky vznikly později než ty dnešní, takže jsou v pořadí kampaně
až za nimi. Pořadí proto při aktivaci zkontroluj očima v Systeme.io —
prodlevy v tabulkách výše počítají s tím, že nová sekvence běží sama za
sebou, tedy že staré zbylé kroky jsou vypnuté.
