# Test obnovy 4týdenní podpory — výsledek

**22. 12. 2026**, produkce. Testovací klient **David Test Obnova**,
`davidkrulisek+obnova1222@gmail.com`. Obě objednávky na stejnou adresu,
obě v TEST režimu SimpleShopu, bez skutečné platby.

| | první podpora | obnova |
| --- | --- | --- |
| Produkt SimpleShop | 153111 | **153112** |
| Formulář | `KbKeK` | **`AaQ83`** |
| Doklad | TEST00005 / **13654122** | TEST00007 / **13654780** |
| Variabilní symbol | 9900005 | 9900007 |
| Cena | 990 Kč | 990 Kč |
| Objednávková stránka | `/objednavka/4tydenni-podpora` | `/objednavka/obnova-4tydenni-podpory` |

**Cíl testu:** ověřit, že obnova naváže na předchozí období, přiřadí se ke
stejné klientce, správně překlopí stav předchozího workflow a projde měřením
bez duplicit.

**Výsledek: prošlo bez jediné chyby a bez jediného opakovaného pokusu.**

---

## Průběh

| Čas (Praha) | Co se stalo |
| --- | --- |
| 12:22:29 | souhlasy a měřicí identifikátory uložené při vstupu na objednávkovou stránku |
| 12:22:30 | vznikla atribuce nákupního procesu `c92454f1…` |
| 12:42 | e-mail „Nová objednávka" |
| 12:47:35 | děkovací stránka spárovala doklad 13654122 s atribucí |
| 12:52:06 | webhook po označení dokladu za uhrazený |
| 12:52:08 | založen klient, zakázka a workflow prvního období |
| 12:52:17 | měření předáno webu |
| 12:52 / 13:02 / 13:05 | e-maily: potvrzení platby, start 4 týdnů, WhatsApp |
| 13:36:23 | vznikla **samostatná** atribuce obnovy `686ea983…` |
| 13:54 | e-mail „Nová objednávka" (obnova) |
| 14:02:14 | děkovací stránka obnovy spárovala doklad 13654780 |
| 14:18:06 | webhook obnovy |
| 14:18:07 | založena zakázka a workflow druhého období, první překlopeno na `continued` |
| 14:18:17 | měření obnovy předáno webu |
| 14:18 | e-maily: potvrzení platby, „Pokračujeme další 4 týdny" |

**Sedm e-mailů celkem**, čtyři k první podpoře a tři k obnově. Všechny
dorazily, majitel je ověřil ve schránce.

---

## Navázání období — jádro testu

| | od | do | dní | týdnů |
| --- | --- | --- | --- | --- |
| 1. období | 22. 12. 2026 | 18. 1. 2027 | 28 | 4 |
| **2. období** | **19. 1. 2027** | **15. 2. 2027** | **28** | **4** |

**Mezera 0 dní, žádný překryv.** Druhé období začíná den po konci prvního.
Všech osm týdnů má přesně sedm dní.

| Kontrola | Výsledek |
| --- | --- |
| `continuation_status` 1. workflow | **`continued`** |
| `continuation_case_id` 1. workflow | ukazuje na zakázku obnovy `82a47a6b…` |
| `continuation_decided_at` | 22. 12. 2026 14:18:07 |
| `continuation_status` 2. workflow | `not_offered`, `continuation_case_id` prázdné |
| nabídka pokračování u 2. období | 16. 2. 2027 — den po jeho konci |

Druhé workflow je připravené na vlastní obnovu. Řetězení tedy není
jednorázové.

---

## Žádné duplicity

| Tabulka | Před obnovou | Po obnově | Změna |
| --- | --- | --- | --- |
| **klienti** | 12 | **12** | **0** |
| zakázky | 10 | 11 | +1 |
| workflow | 6 | 7 | +1 |
| konverze | 13 | 14 | +1 |
| události webhooku | 11 | 12 | +1 |
| atribuce | 36 | 37 | +1 |

Klientů nepřibylo — obnova se přiřadila ke stejné klientce. Právě proto se
obě objednávky dělaly na stejnou e-mailovou adresu.

Stejný kontakt i v Systeme.io: `460161348` dostal druhý štítek, nevznikl
druhý kontakt.

---

## Měření

| | první | obnova |
| --- | --- | --- |
| `product_key` konverze | `4tydenni-podpora` | **`obnova-4tydenni-podpory`** |
| hodnota | 990 CZK | **990 CZK** |
| `is_test` | **true** | **true** |
| GA4 | `skipped_test`, 0 pokusů | **`skipped_test`, 0 pokusů** |
| Meta | `skipped_test`, 0 pokusů | **`skipped_test`, 0 pokusů** |
| štítek Systeme.io | 2114132 | **2115355** |
| stav webhooku | `completed`, 1 pokus | `completed`, 1 pokus |
| `measurement_status` | `sent` | **`sent`** |

`measurement_status = sent` je zároveň první tvrdý důkaz, že se token
administrace shoduje s tokenem webu. Do té doby to bylo ověřené jen
nepřímo.

**Do GA4 ani do Mety neodešlo nic** — `sent_at` je u obou měření u obou
objednávek prázdné. To je u testovací objednávky správné chování, ne výpadek.

### Dvě pozorování, která nejsou chyba

* Atribuce obnovy nese `utm_source = chatgpt.com`. Je to poslední zdroj
  uložený v relaci prohlížeče z dřívější návštěvy. `referrer` i
  `landing_path` ukazují správně na prodejní a objednávkovou stránku obnovy.
* Obnova dostala nové GA4 `session_id` při stejném `client_id`. Mezi
  objednávkami uplynula víc než hodina, takže první relace skončila.

---

## Fit Talíř

**0 uživatelů, 0 oprávnění** po první objednávce i po obnově. Ani 4týdenní
podpora, ani její obnova nezakládá přístup do aplikace. Potvrzeno zadáním
a ověřeno v databázi.

---

## Co tímto testem ověřené NENÍ

Tohle je úplný seznam. Žádná z těchto věcí se testem neprokázala a nesmí se
za prokázanou považovat:

1. **Skutečná platba přes Comgate.** Oba doklady se označily za uhrazené
   ručně v SimpleShopu. Platební brána se vůbec nespustila, karta se
   nezadávala, žádné peníze neproběhly.
2. **Automatický návrat z platební brány.** Děkovací stránka se v obou
   případech otevírala ručně vložením adresy s parametrem `doklad`.
   Přesměrování, které po skutečné platbě provede Comgate, otestované není.
3. **Doručení ostrých konverzí do GA4 a do Mety.** Obě objednávky mají
   `is_test = true`, takže obě měření skončila na `skipped_test` s nula
   pokusy a nic se neodeslalo. Že konverze doopravdy dorazí do GA4 a do
   Meta Ads, prokáže až jedna skutečná placená objednávka.
4. **Obnova databáze ze zálohy.** Záloha je pořízená, úplná a ověřená proti
   produkčnímu schématu, ale **prakticky obnovená nebyla**. Projekt běží na
   Supabase Free, kam ji nelze zkusmo nahrát, a heslo k databázi není
   k dispozici. Ověřená je shoda se schématem a s hodnotami, ne průchod
   `INSERT` přes cizí klíče v okamžiku obnovy.

K bodům 1–3 vede jediná cesta: jedna skutečná placená objednávka s ostrou
kartou. Zatím zadaná nebyla.

---

## Co majitel ověřil ručně

Tyhle věci databáze ani kód neprokážou. Majitel je ověřil vlastníma očima
a potvrdil 22. 12. 2026:

| Co | Výsledek |
| --- | --- |
| **Doručení všech sedmi e-mailů** z obou objednávek | ✅ všech sedm dorazilo |
| **Oba správné štítky na jediném kontaktu** v Systeme.io | ✅ jeden kontakt, dva štítky |
| **Správné zobrazení obou období** v administraci | ✅ první má vytvořené pokračování, druhé čeká na začátek |
| **Potvrzení platby na děkovací stránce obnovy** | ✅ zobrazilo se správně |
| **Následné smazání klienta a kontaktu** v Systeme.io | ✅ provedeno |

### Sedm e-mailů, časy pražské

**První podpora — TEST00005 / 13654122**

| Čas | E-mail |
| --- | --- |
| 12:42 | Nová objednávka |
| 12:52 | Potvrzení platby |
| 13:02 | Tvoje 4 týdny osobní podpory začínají |
| 13:05 | Přidej se k nám na WhatsApp |

**Obnova — TEST00007 / 13654780**

| Čas | E-mail |
| --- | --- |
| 13:54 | Nová objednávka |
| 14:18 | Potvrzení platby |
| 14:18 | Pokračujeme další 4 týdny |

Obnova má o jeden e-mail méně, a je to správně: uvítací sekvence a pozvánka
na WhatsApp patří k začátku spolupráce, ne k jejímu pokračování.

---

## Úklid — dokončeno 22. 12. 2026

Postup je zapsaný v **[POSTUP-UKLIDU-OBNOVY.md](POSTUP-UKLIDU-OBNOVY.md)**
včetně výsledků. Shrnutí:

| Krok | Kdo | Výsledek |
| --- | --- | --- |
| Smazání klienta a obou zakázek v administraci | majitel, 19:39 | ✅ jedním krokem, `test_client_cleanup` |
| Smazání kontaktu v Systeme.io | majitel | ✅ |
| Odstranění identifikátorů z měřicích záznamů | automaticky, 2 + 2 řádky | ✅ |
| Doklady ve SimpleShopu | ponechány | ✅ záměr |

**Nezůstalo nic, co mělo zmizet.** Plošné hledání přes 48 tabulek
administrace a webu a 35 tabulek Fit Talíře na testovací e-mail, jméno,
id kontaktu, hash e-mailu, GA4 i Meta identifikátor nenašlo ani jeden výskyt.

Zůstaly technické záznamy přesně podle zadání: dvě konverze, dvě události
webhooku, dva nákupní procesy a šest řádků doručovacího logu — bez jediného
identifikátoru osoby.
