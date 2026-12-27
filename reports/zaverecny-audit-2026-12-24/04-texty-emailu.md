# Nová znění e-mailů + odpovědi k T6, plánovači a oddělení integrací

**Datum:** 24. 12. 2026, 21:00–21:50
**Režim:** pouze čtení. Nic jsem nedeaktivoval, neodeslal ani nenasadil; v kódu
ani v Systeme.io jsem nezměnil ani znak. Tenhle dokument je návrh ke schválení.
**Navazuje na:** [03-plan-oprav.md](03-plan-oprav.md).

---

## 0. Oprava: dva ze tří e-mailů se měnit nemají

V minulém kole jsem napsal, že zmínky o komunitě ve dvou uvítacích e-mailech
„přestanou platit" a je potřeba je přeformulovat. **To byl můj omyl** a beru ho zpět.

V Systeme.io jsou **tři samostatné komunity**, ne jedna:

| Komunita | Adresa | Vytvořeno |
|---|---|---|
| **Komunita Fit bez času** (ukončovaný produkt za 197 Kč/měsíc) | `www.fitbezcasu.cz/community/komunita-fit-bez-casu` | 29. 7. 2026 |
| Jídelníček pro zdravé hubnutí – komunita | `www.fitbezcasu.cz/community/jidelnicek-komunita` | 27. 7. 2026 |
| 21denní výzva: Začni a vydrž | `www.fitbezcasu.cz/community/21dennivyzva-komunita` | 27. 7. 2026 |

Obě uvítací zprávy mluví o **komunitě vlastního kurzu**, ne o ukončovaném produktu:

* „Vítej! Tohle je začátek něčeho dobrého 💙" (21denní výzva, den 0) — *„Přístupy do
  kurzu a komunity dostaneš samostatně e-mailem."*
* „Vítej! Tvoje cesta právě začíná" (Jídelníček, den 0) — *„Přístup do kurzu, komunity
  a fakturu dostaneš samostatně."*

Obě věty zůstávají pravdivé i po ukončení Komunity Fit bez času. **Doporučuju je
nechat být** — každá změna by tu jen zhoršila srozumitelnost.

**Zbývá tedy jediný text k přepsání.** (Co jsem neověřil: že kurz 21denní výzvy
a Jídelníčku svou komunitu skutečně uděluje při nákupu. Vyplývá to z názvů a z data
vzniku, ale produktové nastavení trychtýře jsem nečetl. Až budeš v Systeme.io, stojí
to za jeden pohled.)

---

## 1. „Nemusíš na to být sama" — návrh nového znění

### Kam e-mail patří a co ho obklopuje

| Pořadí | Den | Předmět |
|---|---|---|
| 17/20 | 21 | Co se za těch 21 dní změnilo? |
| 18/20 | 23 | Jak pokračovat, aby pohyb zůstal součástí života? |
| **19/20** | **25** | **Nemusíš na to být sama** ← tenhle |
| 20/20 | 28 | Jaká pro tebe výzva byla? |

Předchozí zpráva (den 23) říká „výzva může pokračovat po tvém" a nabízí zopakování
lekcí. Následující (den 28) si říká o zpětnou vazbu. Mezi nimi je tedy místo pro
jedinou nabídku celé kampaně — a ta dosud zněla „vstup do komunity".

### Co musí nový text respektovat

Výzva je o **pohybu**, 4týdenní podpora je o **jídle a hubnutí**. Nejde je slepit
větou „pokračuj stejně, jen za 990 Kč" — byla by to nepravda. Most, který tu navrhuju,
je upřímný: cvičení už rozjeté máš, ale otázky kolem jídla se tím nevyřeší, a právě
v nich na to nemusíš být sama.

Všechna tvrzení níž jsou doslova převzatá z prodejní stránky
(`lib/support-offer-copy.ts`), žádné jsem si nevymyslel. Vědomě tam **není**: že
dostaneš jídelníček na míru (nedostaneš), ani žádný termín odpovědi (nikde ho
neslibujeme).

### Návrh — blok po bloku

Struktura i vizuální styl zůstávají přesně jako dnes: stejná hlavička, stejné „Ahoj!",
tři odrážky, jedno tlačítko, stejný podpis i patička. Mění se jen texty v blocích.

| Blok | Dnes | **Návrh** |
|---|---|---|
| **Předmět** | Nemusíš na to být sama | **Nemusíš na to být sama** *(beze změny — sedí na podporu ještě líp)* |
| **Náhledový text** | Objev komunitu pro ženy, které chtějí pokračovat vlastním tempem. | **Čtyři týdny, kdy na svoje otázky nemusíš odpovídat sama.** |
| **Hlavička** | FIT BEZ ČASU · 21DENNÍ VÝZVA | *beze změny* |
| **Nadpis** | Pokračuj s Fit bez času | **Pokračuj s Fit bez času** *(beze změny)* |
| **Oslovení** | Ahoj! | *beze změny* |

**Odstavec 1** (dnes: *„Možná se ti líbilo, že sis v kurzu nemusela každý den sama
vymýšlet, co cvičit…"*):

> Možná se ti líbilo, že sis v kurzu nemusela každý den sama vymýšlet, co cvičit.
> Pohyb teď máš rozjetý — jenže otázky kolem jídla tím nezmizí. Co s chutěmi večer,
> jak zvládnout víkend, jestli vůbec postupuješ správně.

**Odstavec 2** (dnes: *„Právě proto jsme vytvořili komunitu Fit bez času…"*):

> Na tohle je 4týdenní podpora. Čtyři týdny ti každý týden napíšeme osobní zpětnou
> vazbu na to, co právě řešíš, a společně vybereme jednu věc, na kterou se máš zaměřit
> dál. Nový jídelníček ti nevytváříme — pracujeme s tím, co opravdu jíš.

**Podnadpis** (dnes: *„Co ti může komunita přinést"*):

> **Co ti 4 týdny podpory přinesou**

**Tři odrážky** (dnes: inspirace na pohyb / nápady bez tlaku / Fit Talíř jako bonus):

> * Každý týden osobní zpětnou vazbu e-mailem podle tvojí situace.
> * Jednu jasnou prioritu na další týden místo deseti změn najednou.
> * Možnost napsat si o radu přes WhatsApp — do skupiny i soukromě.

**Tlačítko** (dnes: *„Prohlédnout komunitu"*):

> **Prohlédnout 4týdenní podporu**
> odkaz: `https://web.fitbezcasu.cz/nabidka-podpory/emailova-konzultace`

> ⚠️ **Adresa musí být přesně tahle, včetně `web.`** Ověřil jsem dnes:
> `fitbezcasu.cz/nabidka-podpory/emailova-konzultace` se přesměruje na
> `www.fitbezcasu.cz/…`, což je doména Systeme.io, a ta na téhle cestě vrací **404**.
> Stará verze e-mailu odkazovala na `www.fitbezcasu.cz/komunita-fit-bez-casu`, a to
> fungovalo právě proto, že Komunita na Systeme.io je.

**Řádek s cenou** (nový, dnes tam žádný není — doporučuju doplnit, ať cena není
překvapením až na stránce; znění je doslova z prodejní stránky):

> 4 týdny osobní podpory za 990 Kč. Jednorázová platba.

**Závěrečný odstavec** (dnes: *„Vstup je tvoje volba. Stejně dobře můžeš začít tím, že
si zopakuješ svou oblíbenou lekci z výzvy."*):

> Je to tvoje volba. Stejně dobře můžeš začít tím, že si zopakuješ svou oblíbenou lekci
> z výzvy — podpora tu bude, až ji budeš chtít.

**Podpis a patička** (*„Držíme ti palce, Klárka a David"*, `Fit bez času ·
podpora@fitbezcasu.cz`, makra `%ATTACHMENT_LINKS%`, `%FOOTER%`, `%UNSUBSCRIBE_LINK%`,
`%AFFILIATE_BADGE%`): **beze změny.**

### Varianta, pokud se ti nadpis zdá málo konkrétní

Místo „Pokračuj s Fit bez času" se dá použít **„Na jídlo nemusíš být sama"** — víc
to navazuje na předmět a jasněji odděluje pohyb od jídla. Nechávám na tobě; výchozí
návrh je beze změny, protože nadpis sdílí celá kampaň.

### Co je potřeba udělat navíc

E-mail je v **novém editoru** Systeme.io, takže se texty mění po blocích přímo
v editoru — nejde o vložení HTML. Jediný strukturální zásah: tlačítku se musí přepsat
cílová adresa, jinak by vedlo na deaktivovanou Komunitu.

---

## 2. T6 — jaký kontakt připravit

**Připrav jeden kontakt v Systeme.io**, který není ničí zákaznický:

| Co | Jak |
|---|---|
| E-mail | adresa, kam se dostaneš (např. `test-t6@fitbezcasu.cz` nebo tvoje osobní) |
| **Nesmí to být** | `krulichd@seznam.cz`, `davidkrulisek@gmail.com` (QA účty Fit Talíře), `davidkrulich@gmail.com` (ostrý účet vlastníka) ani kontakt skutečné zákaznice |
| Štítky | **žádný** štítek `zakaznik-*` — kontakt musí začínat čistý, jinak se neměří první přiřazení |
| Stav | stačí, že existuje v CRM; nic si nekupuje, žádná objednávka nevzniká |

Napiš mi tu adresu a já test provedu podle postupu v
[03-plan-oprav.md, oddíl 2](03-plan-oprav.md).

**K tvému požadavku „rozliš původní aktivní e-maily a nově připravené neaktivní":**
test poběží na kampani **„Obnova 4týdenní podpora"** (1 aktivní + 1 neaktivní e-mail).
Dorazit smí jen ten aktivní. Pokud by dorazil i neaktivní, znamenalo by to, že
Systeme.io při opakovaném spuštění posílá i neaktivní kroky — a to bych musel vědět
dřív, než se cokoli opraví. Zapíšu proto obojí: co dorazilo a co ne.

**K požadavku „musí fungovat i při třetím a každém dalším nákupu":** proto test
proběhne **třikrát za sebou** (přidat → odebrat/přidat → odebrat/přidat), ne dvakrát.
Teprve když se e-mail pošle i potřetí, je chování ověřené pro libovolný počet nákupů.
Původní postup počítal se dvěma koly, tohle je jeho rozšíření podle tvého zadání.

---

## 3. Plánovač na VPS — co jsem zjistil

**Ano, jde to, a je to lepší než cron na Vercelu** (ten na tarifu Hobby umí nejvýš
jednou denně). Ale je tu jedna překážka a jedno rozhodnutí pro tebe.

### Zjištěný stav serveru

| Zjištění | Dopad |
|---|---|
| `Linger=no` pro uživatele `ubuntu` | **Uživatelský timer (`systemctl --user`) by se zastavil po odhlášení.** Pro plánovač běžící nonstop je nepoužitelný, dokud se linger nezapne. |
| Na serveru už běží **systémové** timery pro produkci (`go-platinum-zaloha/-hlidka/-pripominka`, `moje-recepty-zaloha`, `hravarium-kontrola`) | Zavedený vzor pro pravidelné produkční úlohy je systémový timer. Nový bych ale podle pravidel VPS nezakládal bez tvého výslovného souhlasu. |
| Uživatel nemá žádný `crontab` | Žádná kolize. |
| Úloha je jeden HTTPS požadavek za 5 minut | Zanedbatelná zátěž, **nepatří pod `narocna-uloha`**. |

**Rozhodni prosím jedno z:**
**(a)** zapnout linger (`sudo loginctl enable-linger ubuntu`) a dát timer pod uživatele —
méně zásahů do systému; nebo
**(b)** založit systémový timer jako u ostatních produkčních úloh — konzistentní se
zbytkem serveru, ale je to nová systémová služba.

### Intervaly podle tvého zadání

Tvoje schéma přepsané do kódu — tabulka odstupů podle počtu dosavadních pokusů:

| Pokus | Kdy | Odstup od předchozího | Od zaplacení |
|---|---|---|---|
| 1. | ihned (samotný webhook) | — | 0 |
| 2. | +5 min | 300 s | 5 min |
| 3. | +15 min | 900 s | 20 min |
| 4. | +30 min | 1 800 s | 50 min |
| 5. | +1 h | 3 600 s | 1 h 50 min |
| 6. | +3 h | 10 800 s | 4 h 50 min |

Po šestém neúspěchu se událost uzavře jako `permanent_error` s kódem
`retry_budget_exhausted` a objeví se v administraci. `Retry-After` od Systeme.io má
přednost, pokud je delší — jinak bychom jejich limit porušovali.

Timer běží každých 5 minut, ale **neurčuje, kdy se co zopakuje** — jen se ptá, co je
splatné. O samotné pořadí se stará `next_retry_at` v databázi.

### Autentizace, souběh a výpadek plánovače

| Požadavek | Řešení | Co už existuje |
|---|---|---|
| Autentizace | `Authorization: Bearer <CRON_SECRET>` porovnané `timingSafeEqual`; bez tajemství 503, při špatném tokenu 404 | hotový vzor `app/api/cron/purchase-sweep/route.ts` na webu |
| Tajemství na serveru | soubor s právy `0600`, načtený přes `EnvironmentFile=` — **nikdy na příkazové řádce**, kde ho vidí každý `ps` | — |
| Dva běhy naráz | systemd nespustí druhou instanci, dokud běží první; a i kdyby, RPC `claim_systeme_webhook_retry` převezme událost atomicky a nastaví zámek na 2 minuty | **hotové** |
| Dvojí zpracování téže objednávky | kontrolní bod `admin_provisioned_at`, fáze štítku, `duplicate` z Fit Talíře, `document_id` jako primární klíč u konverze | **hotové** |
| **Výpadek plánovače** | endpoint si při každém běhu zapíše čas; administrace ukáže varování, když poslední sweep proběhl před víc než ~20 minutami | nové, pár řádků |

Ten poslední bod je důležitý a stojí za zdůraznění: **výpadek plánovače nepozná
plánovač, ale server.** Kdyby timer umřel, nikdo se to z VPS nedozví — zatímco
administrace to pozná tím, že se jí nikdo neozval.

---

## 4. Oddělení integrací — jeden řádek

Dnešní pořadí je: zakázka → **štítek (Systeme.io)** → **přístup do Fit Talíře** →
uzavření → konverze. Dočasná chyba v Systeme.io tedy zákaznici připraví i o zaplacený
přístup.

**Návrh: prohodit ty dva kroky.** Přístup do Fit Talíře udělit **před** štítkem.

Proč to stačí a proč to nic nerozbije: oba kroky jsou idempotentní, takže na pořadí
nezáleží z hlediska bezpečnosti opakování — Fit Talíř klíčuje nákup na doklad
SimpleShopu a na druhé doručení odpoví `duplicate`, štítek si pamatuje fázi
v `mutation_phase`. Mění se jen to, **co zbyde k dokončení**, když jedna strana
vypadne:

| | dnes | po změně |
|---|---|---|
| vypadne Systeme.io | zákaznice nemá e-mail **ani přístup** | zákaznice **má přístup**, chybí e-mail |
| vypadne Fit Talíř | zákaznice má e-mail, chybí přístup | totéž |

V kódu je u dnešního pořadí komentář, že Fit Talíř je schválně poslední, aby jeho
výpadek nechal práci administrace nedotčenou. Ten důvod platí dál — jen je potřeba ho
přepsat, protože teď víme, že opačné pořadí chrání to důležitější: zaplacený přístup.

**Konverze** zůstává tam, kde je (po uzavření události). Když zpracování selže,
vykáže se, jakmile ho sweep dokončí — vykazovat nákup u objednávky, která se ještě
nedoručila, by měření jen zašumělo.

Rozsah změny: **přesun jednoho volání a přepsání komentáře.** Žádný nový systém.

---

## 5. Co potřebuju od tebe, abych mohl pokračovat

1. **Schválení textu** e-mailu „Nemusíš na to být sama" (oddíl 1) — a jestli chceš
   výchozí nadpis, nebo variantu „Na jídlo nemusíš být sama".
2. **E-mailová adresa testovacího kontaktu** pro T6 (oddíl 2).
3. **Volba (a) nebo (b)** u plánovače na VPS (oddíl 3).

Na deaktivaci Komunity (trychtýř, dva e-maily, předplatné) čekám — až ji uděláš,
zkontroluju obě veřejné adresy a zapíšu výsledek.
