# Etapy 4 a 5 — e-maily akce a přepnutí doručování (27. 12. 2026)

Navazuje na dokument 18 (etapa 3). Pořadí podle dokumentu 13, oddíl 5.
Časy jsou pražské.

## 1. Jak se podařilo zachovat obsah beze ztráty

Dokument 18 předpokládal, že se e-mail akce zakládá jen zevnitř dialogu akce.
Ve skutečnosti **existují jako samostatná knihovna** — v nabídce se objevil
i `TEST-T7 primy e-mail` z testu T7. Kroky 4 a 5 tedy šlo oddělit tak, jak
původně počítal dokument 13.

Horší zjištění bylo u editoru. Editor e-mailu akce je **TipTap
(ProseMirror)**, který cizí HTML přeparsuje podle vlastního schématu — po
napsání jediného znaku uložil tělo jako `<p dir="auto" extra-spacing="false"
style=…>`. Zdrojové uvítací e-maily přitom mají 43–96 inline stylů, a ty
nesou barvy a velikosti písma, tedy přesně tu „grafiku", která se má
zachovat. Přes editor by se obsah nepřenesl doslova.

Proto se obsah nepřenášel přes editor, ale **přímo přes rozhraní, které
používá sama aplikace**: `PUT /api/dashboard/customer/automation/email/<id>`
s poli `subject`, `previewText`, `body`, `fromName`, `fromEmail`. Tělo se
přitom četlo ze zdrojového kroku kampaně a zapisovalo beze změny — nikdy
neprošlo žádným zpracováním ani se nikde nevypisovalo.

**Co je na tom dobré:** kopie je bajtově shodná, včetně odkazů a stylů.
**Co je na tom křehké:** kdyby se e-mail akce někdy otevřel v editoru a
uložil, TipTap by si značkování přepsal po svém. Otevřít a jen se podívat
nevadí; uložit ano. Proměnné kontaktu se toho netýkají — ani jeden ze tří
zdrojů žádnou neobsahuje (0 výskytů `{{`, `[[` i `%%`).

## 2. Etapa 4 — tři e-maily akce

Zdroj obsahu je vždy **dnešní aktivní krok kampaně**, ne nový návrh.

| Produkt | Zdrojový krok | Nový e-mail akce | Tělo | Otisk SHA-256 (16 znaků) |
|---|---|---|---|---|
| Obnova 4týdenní podpory | 5936354 | **23829574** | 5 197 zn. | `88836ea444d5f12b` |
| 4týdenní podpora | 5933995 | **23829583** | 11 669 zn. | `a09c95e96d39f0c0` |
| Osobní rozbor jídelníčku | 5933997 | **23829586** | 7 528 zn. | `ad279c062aeaa4d9` |

U všech tří se shoduje **tělo, předmět, náhledový text, jméno i adresa
odesílatele** (`Fit bez času` / `info@fitbezcasu.cz`, vlastní doména),
počet příloh je 0 a příznak editoru `useNewEditor` zůstal `false` jako
u zdroje. Otisky jsou shodné se zdrojovými kroky, ne jen podobné.

## 3. Etapa 5 — přepnutí po produktech

### Obnova 4týdenní podpory — bez jakéhokoli okna

U tohohle produktu se **obě změny vešly do jednoho uložení**: přidání akce
„Poslat e-mail" a odebrání akce „Přihlásit k odběru kampaně". Před uložením
posílala uvítací zprávu kampaň, po uložení ji posílá přímá akce. **Nevzniklo
okno na duplicitu ani na nedoručení** — na rozdíl od toho, s čím plán
počítal. Deaktivace jediného kroku kampaně (5936354) pak už jen uklidila
prázdnou kampaň.

### 4týdenní podpora a Osobní rozbor — okno pod dvě vteřiny

Tady musí přihlášení do kampaně zůstat kvůli navazujícím zprávám, takže
okno vzniká. Uložení pravidla a deaktivace uvítacího kroku proběhly
**v jednom volání za sebou**, s odstupem asi dvou vteřin a v pořadí, které
plán určil (nejdřív akce, pak deaktivace — horší možností je e-mail navíc,
ne chybějící).

| Produkt | Pravidlo | Akce po změně | Deaktivovaný krok | Čas deaktivace |
|---|---|---|---|---|
| Obnova | 2356528 | `send_email` → 23829574 | 5936354 | 10:47 |
| 4týdenní podpora | 2355451 | `subscribe_to_campaign` + `send_email` → 23829583 | 5933995 | 10:48:38 |
| Osobní rozbor | 2355450 | `subscribe_to_campaign` + `send_email` → 23829586 | 5933997 | 10:49:27 |

### Stav kampaní po přepnutí

| Kampaň | Aktivní kroky | Neaktivní |
|---|---|---|
| 1169939 Obnova | **žádné** | 5936354, 6438232 |
| 1169499 4týdenní podpora | 6093822 (WhatsApp, 5 min) | 5933995, 6438222–6438227 |
| 1169498 Osobní rozbor | 6093250 (3 dny) | 5933997, 6438075–6438079 |

Navazující aktivní e-maily zůstaly beze změny a **všechny připravené návrhy
zůstaly neaktivní**, včetně kroku 6438223, který je doslovnou duplicitou
aktivní WhatsApp zprávy (dokument 14, oddíl 0).

Z devíti automatizačních pravidel se změnila jen tahle tři. Zbylých šest
má dál jedinou akci „Přihlásit k odběru kampaně" a je aktivních.

## 4. Řízené ověření prvního a opakovaného nákupu

Výhradně na testovacím kontaktu **David Test T6**
(`davidkrulisek+t62412@gmail.com`, id 460498363). Žádná objednávka, žádná
platba. Opakovaný nákup se napodobil přesně tím, co dělá nasazená
administrace: **odebrání štítku a jeho opětovné přidání**.

| Čas | Co se dělalo | Co se stalo |
|---|---|---|
| 10:52:23 | přidán štítek obnovy, který kontakt **neměl** = první nákup | odešel **jeden** e-mail „💙 Pokračujeme další 4 týdny" |
| 10:54:24 | štítek obnovy odebrán a znovu přidán = opakovaný nákup | odešel **další jeden** tentýž e-mail |
| 10:55:52 | totéž se štítkem 4týdenní podpory | odešel **jeden** e-mail „💙 Tvoje 4 týdny osobní podpory začínají" |
| 10:57:23 | totéž se štítkem osobního rozboru | odešel **jeden** e-mail „Teď se podíváme na tvůj jídelníček…" |

Nejde o záznam „úloha proběhla", ale o **skutečná odeslání** z evidence
e-mailů kontaktu. Čtyři přidání štítku = čtyři e-maily, ani jeden navíc,
ani jeden chybějící.

**Tím je doložené i to, co bylo původní chybou z testu T6:** opakovaný
nákup dřív nedoručil nic, protože kampaň už kontakt měla. Přímá akce
doručí pokaždé.

### Běžící kampaň se nenarušila

U 4týdenní podpory pravidlo při opakovaném nákupu spustilo **obě** akce
(10:55:51 `subscribe_to_campaign` i `send_email`). Přihlášení do kampaně,
ve které kontakt už byl, **nic nerestartovalo**: zůstala tatáž registrace
i původní plán z 24. 12. 22:47, žádná další WhatsApp zpráva se
nenaplánovala. Opakovaný nákup tedy nerozešle navazující zprávy znovu.

Testovací kontakt má zpátky původní dvojici štítků. Přibyla mu registrace
v kampani Osobního rozboru — důsledek posledního kroku testu, bez dopadu
mimo testovací adresu.

## 5. Co zůstává otevřené

* **Zbytek z testu T7.** V knihovně e-mailů akce je `TEST-T7 primy e-mail`
  (id 23791916). Není napojený na žádné pravidlo a nic neodesílá, ale podle
  zadání testu T7 měl být odstraněn. Smazat ho můžu na pokyn.
* **Etapa 6 — časovač na VPS** se podle pokynu nezapíná dřív než po
  schválení výsledků etap 4 a 5.
* **Editor e-mailů akce** — viz oddíl 1: otevřít a uložit ho v editoru
  znamená, že si TipTap přepíše značkování.
