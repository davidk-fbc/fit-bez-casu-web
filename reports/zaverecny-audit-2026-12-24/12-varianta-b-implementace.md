# Varianta B — rozsah změn ke schválení

**Datum:** 25. 12. 2026
**Navazuje na:** [11-vysledky-t7.md](11-vysledky-t7.md), [10-oprava-opakovaneho-nakupu.md](10-oprava-opakovaneho-nakupu.md)
**Stav:** připraveno, **nic nenasazeno a nic v Systeme.io nezměněno**

> **Dvě tvrzení v tomhle dokumentu byla opravena měřením 25. 12. 2026.**
> Platí verze v [13-finalni-nasazeni.md](13-finalni-nasazeni.md):
>
> * **Oddíl 4, krok 5** tvrdil, že na krocích k deaktivaci nečeká nikdo.
>   U kampaně *Obnova 4týdenní podpory* na takovém kroku **stojí tři
>   kontakty** — bez dopadu, protože je to poslední krok kampaně, ale
>   tvrzení bylo nepřesné. Viz 13, oddíl 2.4.
> * **Oddíl 3.2** označoval časování za neověřené. Teď ověřené je:
>   prodleva prvního aktivního kroku se počítá od přihlášení. Deaktivace
>   kroku, na kterém kontakt právě stojí, ho ale posune dál **okamžitě**.
>   Viz 13, oddíl 2.3.

---

## 1. Co nese která zpráva ve třech kampaních

Prošel jsem všech pět **aktivních** e-mailů dotčených kampaní a roztřídil je
podle toho, jestli bez nich zákaznice službu využít nemůže, nebo jestli jen
připomínají a doprovázejí.

### Osobní rozbor jídelníčku (kampaň 1169498)

| Krok | Prodleva | Předmět | Zařazení |
|---|---|---|---|
| 5933997 | 0 s | „Teď se podíváme na tvůj jídelníček opravdu do hloubky 💙" | **provozní** |
| 6093250 | 3 dny | „Jak ti jde zapisování do Fit Talíře? 💙" | připomínka |

Krok 1 nese **všechno, bez čeho rozbor nelze začít**: odkaz ke stažení
dokumentu s podklady, odkaz na registraci i přihlášení do Fit Talíře,
upozornění použít stejný e-mail jako u objednávky (jinak se 30denní přístup
nepřiřadí), zadání zapsat pět běžných dní včetně víkendového, pokyn poslat
screenshoty i vyplněný dokument na `info@fitbezcasu.cz`, doporučený předmět
zprávy a lhůtu zpracování pět pracovních dnů.

Krok 2 je připomínka. Nic nového nepřidává, jen opakuje zadání a nabízí
pomoc. **Při opakovaném nákupu není potřeba.**

### 4týdenní podpora (kampaň 1169499)

| Krok | Prodleva | Předmět | Zařazení |
|---|---|---|---|
| 5933995 | 0 s | „💙 Tvoje 4 týdny osobní podpory začínají" | **provozní** |
| 6093822 | 5 minut | „💙 Přidej se k nám na WhatsApp" | částečně provozní |

Krok 1 je celý provozní: jak spolupráce probíhá, co poslat hned (tři
otázky), osmibodová struktura týdenního shrnutí, kdy poslat první shrnutí,
prosba nechávat v odpovědi předchozí komunikaci — a **také odkaz do
WhatsAppové skupiny**.

Krok 2 odkaz do skupiny opakuje. Navíc nese jedinou věc, která v kroku 1
není: **přímý odkaz na soukromý WhatsApp kontakt**. Rozhodnutí k tomu je
v oddílu 3.3.

### Obnova 4týdenní podpory (kampaň 1169939)

| Krok | Prodleva | Předmět | Zařazení |
|---|---|---|---|
| 5936354 | 0 s | „💙 Pokračujeme další 4 týdny" | **provozní** |

Jediný krok kampaně a celý provozní: potvrzení, že objednávka proběhla, jak
nové období navazuje na dobíhající, kdy poslat první shrnutí a že přístup do
WhatsAppové skupiny pokračuje.

### Závěr třídění

**Provozní je u všech tří produktů právě první krok.** Přesně ten se přesune
do přímé akce a bude chodit při každém zaplaceném nákupu. Zbylé kroky
(připomínka u rozboru, WhatsApp u podpory) jsou doprovodné a zůstanou
v kampani, kde se při opakovaném nákupu znovu nespustí — což je přesně to,
cos chtěl.

---

## 2. Změny v administraci

Soubory jsou v repozitáři `admin-fit-bez-casu`, **necommitnuté**.

### 2.1 Cyklus odebrat → přidat

`lib/integrations/processor.ts` — `processTagMutation` provádí při každém
zaplaceném nákupu přechod štítku z nepřítomného na přítomný:

```
štítek na kontaktu je     → removal_started → removed → addition_started → added
štítek na kontaktu není   →                   removed → addition_started → added
```

Když štítek na kontaktu není, neodebírá se nic — podle tvého pokynu. Fáze
`removed` tedy znamená „odebrání je vyřízené", ne nutně „něco se odebralo";
popisek v administraci je kvůli tomu přejmenovaný na *Odebrání vyřízeno*.

**Jakmile se jednou začne přidávat, cyklus se už nikdy nevrátí k odebírání.**
To je to nejdůležitější pravidlo celé opravy: nejistý výsledek jednoho
odeslání se díky němu nikdy nezmění na jisté druhé.

Před každým krokem se kontakt načte znovu. Ztracená odpověď se tak pozná
podle skutečného stavu štítku, ne podle toho, jestli odpověď dorazila.

### 2.2 Zámek na dvojici kontakt + štítek

Nová tabulka `integration_tag_mutation_locks` a funkce
`claim_systeme_tag_mutation` / `release_systeme_tag_mutation`.

Měl jsi pravdu, že samotný unikátní klíč dokladu nestačí. Zaručuje jedno
zpracování **jednoho dokladu** — ale dvě objednávky téže zákaznice na stejný
produkt jsou dva doklady, dvě události a dva nezávislé zábory. Bez zámku by
se jejich cykly proložily a výsledkem mohl být jeden e-mail místo dvou, tři
místo dvou, nebo kontakt bez štítku.

Vlastníkem zámku je **zábor události, ne její id**. Kdyby to bylo id, dva
běhy téže události (po vypršení záboru) by si zámek navzájem uznaly a běžely
by souběžně — tedy přesně ten případ, kvůli kterému zámek existuje. Lhůta
zámku je 300 s, delší než zábor události (120 s), aby mezi jejich vypršením
nevznikla mezera.

Událost, která zámek nedostane, skončí jako **opakovatelná chyba**
`systeme_tag_locked` s odstupem dvou minut. Přístup do Fit Talíře se přitom
zadržet nesmí a nezadrží se — běží nezávisle.

### 2.3 Evidence doručení

Nové sloupce `welcome_email_status`, `welcome_email_decided_at`,
`welcome_email_resolved_at`, `welcome_email_resolved_by`,
`welcome_email_resolution_note`.

| Stav | Co znamená | Upozornění v administraci |
|---|---|---|
| `triggered` | Přechod štítku byl potvrzen, pravidlo automatizace se spustilo | ne |
| `unverified` | Přidávání začalo, výsledek se nepodařilo potvrdit — e-mail mohl i nemusel odejít | **ano** |
| `not_triggered` | K přechodu nedošlo, automatizace neproběhla | **ano** |
| `resolved_manually` | Člověk to dořešil a zapsal jak | ne |
| `legacy` | Řádek z doby, kdy uvítací zprávu posílala kampaň | ne |

**Prokazatelné odeslání v tom seznamu není a nebude.** Veřejné API
systeme.io nemá žádný zdroj o odeslaných e-mailech — jen kontakty a štítky.
Administrace to proto netvrdí: nejlepší stav má popisek „Automatizace
spuštěna", ne „Odesláno", a text u něj říká, že jistotu dá jedině pohled na
kontakt přímo v systeme.io.

Stav se zapisuje na dvou místech: `unverified` ve chvíli, kdy se začne
přidávat (od té chvíle to nevíme), a `triggered`, jakmile je přidání
potvrzené. Když se selže dřív, než se začalo přidávat, je jisté, že se nic
nespustilo → `not_triggered`.

### 2.4 Ruční dořešení

`resolveWelcomeEmailAction` + RPC `resolve_systeme_welcome_email`
+ komponenta s povinnou poznámkou.

Upozornění u události **zůstává otevřené, dokud ho někdo nevyřeší**, a
vyřešení nese čas, uživatele i poznámku. Opakované zpracování ho už nikdy
nepřepíše zpátky na „čeká" — to hlídá přímo databáze.

Poznámka je povinná schválně. Stav „vyřešeno" bez vysvětlení by za půl roku
nikomu nic neřekl, a tohle je jediná evidence toho, co se s doručením
doopravdy stalo.

RPC si volajícího hlídá sama přes `is_active_admin()` a `auth.uid()`;
uživatele bere z relace a žádný parametr s identitou nepřijímá.

### 2.5 Automatické opakování a upozornění

* **Sweep endpoint** `GET /api/cron/integrations/sweep` — `Authorization:
  Bearer` proti `CRON_SECRET`, porovnání v konstantním čase, bez tajemství
  se chová jako zavřený. Jedno kolo bere nejvýš pět událostí a pět doslání
  měření. Jedna rozbitá objednávka kolo nezastaví.
* **Odstupy** 5 min → 15 min → 30 min → 1 h → 3 h, **nejvýš 6 pokusů**.
  `Retry-After` od protistrany plánovaný odstup prodlouží, nikdy nezkrátí.
  Událost, která rozpočet vyčerpá, se automaticky nebere a čeká na člověka;
  tlačítko „Zopakovat zpracování" u ní dál funguje.
* **Karta *Rozpracované objednávky*** na seznamu integrací ukazuje, co čeká:
  vyčerpaný rozpočet, trvalé chyby, uvítací zprávy k dořešení, co se ještě
  zkusí samo a nevykázané konverze.

### 2.6 Systémový časovač na VPS

Vzory jednotek jsou v `deploy/vps/` — `*.service`, `*.timer`,
`integrace-sweep.env.priklad` a návod v `README.md`. **Nic jsem
neinstaloval.**

Tajemství leží v `/etc/fit-bez-casu/integrace-sweep.env` (root, 0600), mimo
repozitář, a předává se hlavičkou z proměnné prostředí — nikdy na příkazové
řádce, kde by bylo v `ps` vidět všem uživatelům serveru. Jednotka má
`MemoryMax=128M` a `CPUQuota=25%`, takže vývojové ani produkční služby
neohrozí.

---

## 3. Změny v Systeme.io

Žádnou z nich jsem neprovedl. Nové e-maily budeš aktivovat ručně, jak sis
přál.

### 3.1 Co vytvořit

Pro každý produkt jeden **samostatný e-mail akce**. V nabídce akce
„Poslat e-mail" se kampaňové e-maily nenabízejí, takže musí vzniknout nový
— nejbezpečnější cesta je otevřít krok kampaně, zkopírovat obsah a vložit ho
do nového e-mailu, aby zůstala grafika, texty i odkazy.

| Produkt | Zdroj obsahu | Předmět |
|---|---|---|
| Osobní rozbor jídelníčku | krok 5933997 (e-mail 22108228) | „Teď se podíváme na tvůj jídelníček opravdu do hloubky 💙" |
| 4týdenní podpora | krok 5933995 (e-mail 22107862) | „💙 Tvoje 4 týdny osobní podpory začínají" |
| Obnova 4týdenní podpory | krok 5936354 (e-mail 22107919) | „💙 Pokračujeme další 4 týdny" |

Po vložení **zkontroluj všechny odkazy**, zvlášť tyhle: dokument s podklady
k rozboru, registrace a přihlášení do Fit Talíře, pozvánka do WhatsAppové
skupiny.

Zbylý objekt po testu T7 — e-mail „TEST-T7 primy e-mail" (ID 23791916),
který Systeme.io neumí smazat — lze přepsat na jeden z těchhle tří. Ušetří
to jeden nepoužitý koncept.

### 3.2 Co změnit u pravidel a kampaní

| Pravidlo | Štítek | Dnes | Nově |
|---|---|---|---|
| 2355450 | `zakaznik-osobni-rozbor` | Přihlásit k odběru kampaně *Osobní rozbor jídelníčku* | přidat druhou akci **Poslat e-mail** |
| 2355451 | `zakaznik-4-tydny-podpory` | Přihlásit k odběru kampaně *4týdenní podpora* | přidat druhou akci **Poslat e-mail** |
| 2356528 | `zakaznik-obnova-4-tydny-podpory` | Přihlásit k odběru kampaně *Obnova 4týdenní podpora* | **nahradit** akcí Poslat e-mail |

U obnovy je kampaň jednokroková a ten krok je právě uvítací zpráva. Po
přesunu by v ní nezbylo nic, takže přihlášení do kampaně v tom pravidle
nemá co dělat.

Dále:

| Kampaň | Krok | Akce |
|---|---|---|
| 1169498 Osobní rozbor jídelníčku | 5933997 | **deaktivovat** |
| 1169499 4týdenní podpora | 5933995 | **deaktivovat** |
| 1169939 Obnova 4týdenní podpora | 5936354 | **deaktivovat** |

Tím se zabrání dvojímu uvítacímu e-mailu při prvním nákupu.

**Časování zbylých kroků by se nemělo změnit, ale je to potřeba ověřit.**
Deaktivovaný krok má u obou vícekrokových kampaní prodlevu 0 s, takže druhý
krok se stane prvním a jeho prodleva (3 dny u rozboru, 5 minut u podpory)
poběží od přihlášení — celkově tedy stejně dlouho jako dnes. **Neměřil jsem
to**: prodleva je v Systeme.io vedená jako „od předchozího kroku" a jak se
chová, když předchozí krok zmizí, jsem nezkoušel. Ověř to na kroku podpory,
kde je prodleva pět minut a výsledek je vidět hned (oddíl 4, krok 5).

### 3.3 Rozhodnutí: soukromý WhatsApp u opakované podpory

Krok 6093822 („Přidej se k nám na WhatsApp") zůstává v kampani a při
opakovaném nákupu se nespustí. Odkaz **do skupiny** zákaznici nechybí — je
i v uvítací zprávě. Co jí při opakovaném nákupu nedorazí, je **přímý odkaz
na soukromý WhatsApp kontakt**, který je jen v tomhle kroku.

U obnovy podpory je to v praxi bez dopadu: zákaznice ten odkaz dostala při
prvním nákupu. Pokud chceš mít jistotu, je nejčistší cesta **přidat jednu
větu s odkazem do nové uvítací zprávy 4týdenní podpory**. Je to jediná
úprava textu, kterou doporučuji, a je na tvém rozhodnutí — bez ní nic
nerozbiješ.

### 3.4 Pozor na připravené neaktivní sekvence

Všechny tři kampaně mají připravené, zatím **neaktivní** delší sekvence
(kroky 6438075–79, 6438222–27 a 6438232). Každá z nich začíná **vlastní
kopií uvítací zprávy**:

* „Teď se společně podíváme na tvůj jídelníček do hloubky 💙"
* „💙 Tvoje 4 týdny osobní podpory začínají"
* „💙 Pokračujeme další 4 týdny"

Až je budeš aktivovat, platí stejné pravidlo: **první krok aktivní kampaně
nesmí být uvítací zpráva**, jinak se dvojí e-mail při prvním nákupu vrátí.
Buď ten krok nech neaktivní, nebo jím nahraď obsah e-mailu akce.

---

## 4. Bezpečné pořadí nasazení

Mezi změnou v administraci a změnou v Systeme.io nesmí vzniknout okno, kdy
zákaznici nepřijde nic. Dokonale bezešvé to být nemůže — aktivace pravidla
a deaktivace kroku jsou dvě ruční operace. **Proto je pořadí nastavené tak,
aby nejhorší možný výsledek byl e-mail navíc, ne chybějící e-mail.**

### Krok 1 — migrace databáze

Spustit migraci `20261225090000_simpleshop_welcome_email_delivery.sql`.
Je idempotentní a nová aplikace ještě neběží. Starý kód o nových sloupcích
neví a nevadí mu to.

### Krok 2 — nasazení administrace

Nasadit kód. Od téhle chvíle každý nákup provádí cyklus odebrat → přidat.

**Důsledek, se kterým je potřeba počítat:** dokud nejsou pravidla v
Systeme.io hotová, opakovaný nákup spustí u existujícího pravidla akci
„Přihlásit k odběru kampaně" u kontaktu, který v kampani už je. Podle testu
T6 to **nedoručí nic a nic nerozbije** — tedy stejný stav jako dnes, jen bez
chyby, která dřív blokovala zbytek objednávky.

### Krok 3 — vytvořit a aktivovat tři e-maily akce

Zatím je nikam nepřipojuj. Samotný e-mail bez pravidla nic neodešle.

### Krok 4 — pro každý produkt zvlášť, v tomhle pořadí

1. **Nejdřív** přidat do pravidla akci „Poslat e-mail" a uložit.
2. **Hned potom** deaktivovat první krok kampaně.

Mezi nimi je okno několika desítek vteřin. Když v něm přijde objednávka,
zákaznice dostane uvítací zprávu dvakrát. Při opačném pořadí by nedostala
žádnou — proto to takhle.

Dělej to po jednom produktu a mezi nimi si ověř výsledek. Nejmenší dopad má
**Obnova 4týdenní podpory** (nejméně objednávek), takže je dobrý první.

### Krok 5 — ověřit

Zkontroluj, že u každé kampaně sedí počty kontaktů na krocích a že žádná
běžící kampaň skutečné zákaznice nezmizela. K 25. 12. 2026 byly hodnoty
tyhle: rozbor krok 6093250 = 2 kontakty, podpora krok 6093822 = 4, obnova
krok 5936354 = 3. Na krocích, které se budou deaktivovat, **nečekal nikdo**
(0 kontaktů), takže deaktivace nikomu nic nevezme.

Pak ověř časování: u 4týdenní podpory má druhý krok prodlevu pět minut, což
se dá zkontrolovat hned. Přidej testovacímu kontaktu štítek
`zakaznik-4-tydny-podpory` (nejdřív ho odeber, jestli ho má) a sleduj, jestli
uvítací zpráva dorazí okamžitě a WhatsApp zpráva zhruba za pět minut. Když
místo pěti minut nedorazí nic, prodleva se od zmizelého kroku nepočítá tak,
jak čekáme, a krok 6093822 bude potřeba nastavit znovu.

### Krok 6 — časovač na VPS

Až úplně nakonec, podle `deploy/vps/README.md`. Nejdřív jedno kolo ručně,
teprve pak zapnout časovač. Bez něj nic nehoří: objednávky zůstanou ve stavu
„čeká na opakování" a jdou spustit ručně.

### Co dělat, když se něco pokazí

Zpětný krok je jednoduchý a nepotřebuje nasazení: **aktivovat zpátky první
krok kampaně a odebrat akci „Poslat e-mail" z pravidla.** Tím se chování
vrátí na dnešní stav. Kód v administraci přitom může zůstat — cyklus
odebrat → přidat sám o sobě nic nerozbije.

---

## 5. Co zůstává na tobě

1. Rozhodnout o soukromém odkazu na WhatsApp (oddíl 3.3).
2. Vytvořit tři e-maily akce a zkontrolovat v nich odkazy (3.1).
3. Projít pořadí nasazení (oddíl 4) a říct, kdy do toho jdeme.

Nic není nasazené, nic není v Gitu a v Systeme.io jsem po testu T7 nezměnil
nic dalšího.

---

## 6. Výsledky automatizovaných testů

Spuštěno 25. 12. 2026 v repozitáři `admin-fit-bez-casu`, vše přes `narocna-uloha`
(paměť 3500 M, špička 1,7 G, 3 min 14 s).

| Kontrola | Příkaz | Výsledek |
|---|---|---|
| Testy | `npx vitest run --no-file-parallelism` | **189 souborů, 2951 testů, 0 pádů** |
| Typová kontrola | `npx tsc --noEmit` | **bez chyb** |
| Lint | `npx eslint .` | **bez nálezů** |
| Sestavení | `npm run build` | **prošlo**, nová cesta `ƒ /api/cron/integrations/sweep` je v manifestu |

Testů k integraci je 63: 57 v `lib/integrations/processor.test.ts`
a 6 v novém `lib/integrations/sweep.test.ts`.

### Co konkrétně pokrývají scénáře z tvého zadání

| Scénář | Test |
|---|---|
| Opakované doručení stejného webhooku | „opakované doručení téhož webhooku na hotovou událost nic nepřidá" — hotová fáze `added` se podruhé nespustí, štítkem se nehýbe, stav doručení se nepřepíše |
| Dvě objednávky téže zákaznice krátce po sobě | „dva doklady za sebou vyrobí dva přechody štítku, ne jeden a ne tři" — druhý doklad štítek nejdřív odebere, zámek se mezi nimi pokaždé uvolní |
| Souběžné zpracování dvou dokladů pro stejný kontakt a štítek | „druhý doklad téže zákaznice počká, dokud první nedokončí cyklus" — druhý skončí jako `systeme_tag_locked` (opakovatelné), **se štítkem nehne** a přístup do Fit Talíře přitom dostane |
| Výpadek po odebrání štítku | „výpadek po odebrání štítku dokončí jen přidání" — z fáze `removal_started` se už jen přidává |
| Výpadek po přidání, ale před uložením výsledku | „rozpracované přidání se nikdy nevrací k odebírání" a „ztracená odpověď na odebrání se pozná ze skutečného stavu štítku" |
| Nejistý výsledek požadavku na systeme.io | „nepotvrzené přidání štítku skončí nejistým stavem doručení" → `unverified`; „selhání před přidáním štítku" → `not_triggered`; „štítek, který po odebrání nezmizí, cyklus zastaví místo slepého přidání" |
| První, druhý, třetí a každý další nákup | „první nákup: štítek se jen přidá", „druhý, třetí i každý další nákup vyrobí přesně jeden přechod štítku" |
| Výpadky jednotlivých integrací | čtyři testy: systeme.io nezadrží Fit Talíř, Fit Talíř nezadrží štítek, obě chyby se nesou dál, trvalá chyba zůstane trvalá |
| Automatické opakování | „odstup roste podle pořadí pokusu" (5 min → 3 h), `Retry-After` prodlouží, nikdy nezkrátí; šest testů sweepu včetně „jedna rozbitá objednávka nezastaví zbytek kola" |

### Jeden test jsem musel přepsat

Starý test „štítek přidaný mezitím jiným během se nepřidá podruhé" vycházel
z předpokladu, že štítek může mezi odečtem a zápisem přidat jiný běh. Zámek
na dvojici kontakt+štítek to vylučuje, takže ten předpoklad zanikl. Přepsal
jsem ho na to, co se v té situaci doopravdy hlídá: **když štítek po odebrání
nezmizí, cyklus se zastaví** místo slepého přidání (které by stejně nic
nespustilo, protože přidání už přítomného štítku není změna) a zapíše
`not_triggered`.

### Co testy ověřit nemohou

* **Odeslání e-mailu.** Žádný test ani API neprokáže, že zákaznici e-mail
  přišel. Ověřeno je jen to, že štítek prošel přechodem, který pravidlo
  spustí — a to je přesně to, co administrace tvrdí, nic víc.
* **Chování Systeme.io.** Testy pracují s dvojníkem. Skutečné chování změřil
  test T7 ([11-vysledky-t7.md](11-vysledky-t7.md)) na živém účtu.
* **Časování po deaktivaci prvního kroku kampaně.** Ověří se až při nasazení
  (oddíl 4, krok 5).
