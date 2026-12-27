# Jak ověříme, že je záloha obnovitelná

**Datum:** 26. 12. 2026
**Odpověď na:** „Ze samotných kontrolních otisků nelze obnovit původní data.
Preferuji řešení, při kterém nemusím sdílet osobní údaje zákaznic v chatu."

---

## 1. Máš pravdu a je to důležité rozlišení

| Co | K čemu to je | Dá se z toho obnovit? |
|---|---|---|
| **Export tabulky** (krok 2) | **tohle JE záloha** | **ano** |
| Kontrolní otisky (krok 3) | důkaz, že export je úplný; po migraci důkaz, že se nic nezměnilo | **ne, nikdy** |

Otisk je jednosměrný kontrolní součet. Kdyby se zálohou cokoli stalo,
z otisků se nedá složit ani jediný řádek. Proto je krok 2 ten, který musí
opravdu skončit uloženým souborem — krok 3 je jenom jeho pojistka.

Rozlišení platí i opačně: **bez otisků nevíme, jestli je export úplný.**
Soubor, který se stáhl jen zpoloviny, vypadá na první pohled stejně dobře
jako celý.

## 2. Osobní údaje: co v té tabulce vlastně je

Prošel jsem sloupce `integration_webhook_events` jeden po druhém:

* **Není tam jediná e-mailová adresa ani jméno.** E-mail tabulka nese
  výhradně jako otisk (`customer_email_hash`).
* Jsou tam čísla dokladů a objednávek SimpleShopu, ID kontaktu a štítku
  v systeme.io, kódy chyb a časy.

Soubor tedy **nepatří do repozitáře ani do chatu** — je to provozní
evidence objednávek a ID kontaktů jdou u vás spárovat se zákaznicí. Ale
otevřené osobní údaje v něm nejsou, takže ho stačí držet mimo git
a neposílat ho nikam ven.

(Dřív jsem napsal, že v něm e-maily jsou. Nejsou; opravil jsem to
i v dokumentu 15.)

## 3. Řešení bez sdílení dat v chatu

Soubor **nikam neposílej.** Ulož ho na tenhle server do

```
~/prace/zaloha-admin-2026-12-26/
```

a napiš mi jen jednu větu, že tam je. Načtu si ho **přímo z disku** —
běžím na témže stroji. Do chatu se tak nedostane ani řádek dat a ty
nemusíš nic kopírovat ani posílat.

Do chatu mi stačí poslat výstup **kroku 1** (ověření projektu, samé
metadata) a **kroku 4** (nedokončené objednávky, bez osobních údajů).
Kroky 2 a 3 zůstanou jako soubory na disku.

## 4. Co pak udělám já

1. **Složím čistý Postgres.** `initdb` v adresáři na jedno použití,
   poslouchá jen na unixovém socketu uvnitř něj, takže je zvenčí
   nedosažitelný. Role `anon` / `authenticated` / `service_role` a výchozí
   granty jako na Supabase, schéma z migrací v gitu. Je to tentýž postup,
   kterým jsem ověřoval migraci — 80 kontrol, 0 chyb.
2. **Nahraju do něj zálohu** z `integration_webhook_events.csv`.
3. **Porovnám otisky řádek po řádku** proti `otisky-pred-migraci.csv`.
   Časovou zónu nastavím na UTC stejně jako v dotazu, protože otisk se
   počítá z textové podoby řádku a časy se v ní vykreslují podle zóny
   spojení. Bez toho by se otisky lišily, i kdyby data byla shodná.
   **Doložím ti tři čísla:** řádků v záloze, řádků v produkci, shodných
   otisků. Musí se rovnat všechna tři.
4. **Nanečisto pustím migraci** nad obnovenou kopií a spočítám otisky
   znovu, tentokrát s odečtením nových sloupců
   (`to_jsonb(t) - 'welcome_email_status' - …`). Shoda = migrace nezměnila
   jedinou existující hodnotu. Zároveň ti doložím skutečné počty, kolik
   řádků dostane `legacy`, kolik `not_triggered` a kolik `pending`.
5. **Kopii smažu** a napíšu ti, že je pryč.

Výsledek dostaneš jako čísla a verdikt. **Žádný obsah řádků ti do chatu
psát nebudu** — ani v ukázce, ani při hlášení chyby.

## 5. Kdy je záloha ověřená

Všechno tohle musí platit zároveň:

1. počet řádků v obnovené kopii = počet řádků v produkci (z kroku 1),
2. **každý** otisk z kroku 3 má v obnovené kopii protějšek,
3. žádný otisk navíc,
4. nanečisto spuštěná migrace prošla a otisky nad původními sloupci sedí.

Dokud tohle neplatí, do etapy 2 nejdeme. Neověřená záloha není záloha —
a na Free plánu Supabase, kde žádné zálohy ani Point in Time nejsou, je
tohle jediná síť, kterou pod sebou máme.
