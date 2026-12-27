# 17. Etapa 2 — produkční migrace a její ověření

**27. 12. 2026** · navazuje na [15-etapa-1-zaloha.md](15-etapa-1-zaloha.md)
· pořadí nasazení je v [13-finalni-nasazeni.md](13-finalni-nasazeni.md), oddíl 5

---

## 1. Co se stalo

Majitel spustil v SQL editoru projektu `usuhuricohbyqpnwtmkq` migraci
`20261225090000_simpleshop_welcome_email_delivery.sql` (soubor
`sql-etapa-2/01-migrace-produkce.sql`, bajt po bajtu shodný s migrací
v repozitáři, `sha256 b2252671c828d5cebfa9795cfa5ed0d0069f519878b58723113f3ee0b2c8f130`).

Následně spustil ověřovací dotaz `sql-etapa-2/02-overeni-po-migraci.sql`.
**Výsledek: 20 kontrol, u všech „SEDÍ".**

| Skupina | Co pokrývá | Výsledek |
|---|---|---|
| A1–A7 | struktura: 5 sloupců, 3 CHECK, částečný index, 2 nové tabulky s RLS, 5 funkcí jako `security definer` s pevným `search_path` | SEDÍ |
| B1–B4 | oprávnění: serverové funkce nevolatelné pro `anon`/`authenticated`, volatelné pro `service_role`; ruční dořešení naopak | SEDÍ |
| C1–C7 | data: souhrnný otisk, 12 řádků, 12× `legacy`, 0× `not_triggered`, 0× `pending`, prázdné nové sloupce, nový výchozí stav `pending` | SEDÍ |
| D1–D2 | stav těsně po migraci: tabulka zámků i tep plánovače prázdné | SEDÍ |
| E1 | registr migrací v projektu existuje | ano |

## 2. Záloha je tím zároveň ověřená

Etapa 1 zůstávala otevřená na jediné věci: porovnat kontrolní otisky z produkce
s obnovenou zálohou. Soubor s otisky se cestou ztratil, ale **výsledek C1 tu
otázku zodpověděl sám, a spolehlivěji.**

Očekávaná hodnota `918a0accd5d88170d93b65ed095f631a` v dotazu
`02-overeni-po-migraci.sql` **nebyla spočítaná z produkce.** Spočítal jsem ji
z obnovené zálohy — z exportu načteného do čistého Postgresu. Produkce po
migraci vrátila tutéž hodnotu. Z toho plyne:

> Všech 12 produkčních řádků je po odečtení `updated_at` a pěti nových sloupců
> **bajt po bajtu shodných se zálohou.** Export tedy nese přesně ta data, která
> jsou v produkci, a dá se z něj obnovit.

Záloha je tím ověřená v plném smyslu: načte se **a** nese tytéž hodnoty.

**Jedna výhrada, ať je to přesné:** `updated_at` je jediný sloupec, který se
takhle ověřit nedal — migrace ho schválenou změnou přepsala, takže původní
hodnoty už v produkci nejsou s čím porovnat. Záloha je od teď jejich jediný
záznam. Nikde se nečtou (detail události zobrazuje `processed_at`, které je
vyplněné u všech 12 řádků), takže to nemá praktický dopad, ale za ověřené je
vydávat nebudu.

### Co kde leží

| Soubor v `~/prace/zaloha-admin-2026-12-26/` | Co to je |
|---|---|
| `integration_webhook_events.csv` | **vlastní záloha** — 12 řádků jako JSON, jediné, z čeho se dá obnovit |
| `otisky-obnovene-kopie.csv` | otisky celých řádků obnovené kopie |
| `otisky-bez-updated-at.csv` | otisky bez `updated_at`, ze kterých vznikla očekávaná hodnota C1 |

Adresář je mimo repozitář. Tabulka nenese e-mail ani jméno, jen
`customer_email_hash`, ale do Gitu ani do chatu soubory nepatří.

## 3. Zápis do registru migrací

E1 potvrdilo, že projekt registr vede. Migrace spuštěná ručně v SQL editoru se
do něj nezapíše sama, takže by ji případné budoucí `supabase db push`
považovalo za nenasazenou a zkusilo pustit znovu. Nic by se nestalo (migrace je
idempotentní a ověřil jsem to nad produkčními daty), ale evidence má sedět.

Soubor `sql-etapa-2/03-zapis-do-registru.sql` zapíše jediný řádek. Vlastnosti:

* **idempotentní** — druhé spuštění pozná, že verze už v registru je, a nic nepřidá,
* **nepoškodí jiný tvar tabulky** — registr má v různých verzích Supabase různé
  sloupce, skript si je zjistí a vyplní jen ty, které existují,
* **nedotkne se jiné migrace ani dat aplikace.**

Vyzkoušeno na čtyřech stavech registru (bez registru, `version+statements+name`,
`version+statements`, jen `version`) plus druhý běh: **0 chyb.**

## 4. Stav kódu

Práce v administraci je zacommitovaná jako **`ea344ac`**
(`feat(integrations): doruceni uvitaciho e-mailu primou akci a planovac oprav`),
22 souborů, +2639 / −94. Pracovní strom je čistý, commit **ještě není odeslaný**.

## 5. Co je další produkční zásah

Podle ověřených závislostí z oddílu 5 dokumentu 13 **není dalším krokem nasazení,
ale proměnná `CRON_SECRET`** — musí v prostředí existovat dřív, než se spustí
sestavení, které ji zapéká. V pořadí, které majitel vyjmenoval, byly proměnné až
jako pátá etapa; tady se drží ověřená závislost, jak si vyžádal.

**Dobrá zpráva: nová proměnná se nejspíš vůbec nezakládá.** Endpoint plánovače
čte `CRON_SECRET` stejnou funkcí (`readCronSecret()` v `lib/marketing/meta/env.ts`)
jako už nasazený `meta-sync`, který ve Vercelu běží denně ve 3:30. Pokud tam
proměnná je, je krok 2 splněný a nic se nemění — jen se ta samá hodnota vepíše
do `/etc/fit-bez-casu/integrace-sweep.env` na VPS v etapě 6.

Ověřit se to z venku nedá: bez tajemství i s chybným tajemstvím vrací endpoint
stejnou `401`, takže odpověď o nastavení proměnné nic neprozradí (a je to tak
správně). Musí se to přečíst ve Vercelu.
