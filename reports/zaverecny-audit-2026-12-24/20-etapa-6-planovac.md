# Etapa 6 — plánovač oprav na VPS

27. 12. 2026. Instalace a zprovoznění systémového časovače, který každých pět
minut dořeší rozpracované objednávky. Schváleno majitelem; všechny příkazy
pod `sudo` spouštěl majitel sám, tenhle zápis stojí na čtecích kontrolách.

Čas je v tomhle dokumentu **UTC**, pokud není uvedeno jinak. VPS běží v UTC,
administrace a Systeme.io zobrazují pražský čas (UTC+1).

## 1. Úklid po předchozích testech

Předcházelo instalaci, aby plánovač nerozjel něco, co po testech zbylo.

| Co | Stav |
| --- | --- |
| Štítky v Systeme.io | 9, žádný testovací |
| Kampaně | 9, žádná testovací |
| Pravidla automatizace | 9, žádné testovací |
| Pracovní postupy testovacího kontaktu | žádné |
| Kontakt z testovací objednávky 22. 12. (`+obnova1222`, id 460161348) | **už neexistuje**, API vrací 404 |
| Testovací kontakt David Test T6 (460498363) | ponechán podle pokynu, štítky vrácené do původního stavu |

**Jeden skutečný nález:** závěrečný test etapy 5 přihlásil testovací kontakt do
kampaně *Osobní rozbor jídelníčku* (1169498). Její první aktivní krok má
prodlevu tři dny, takže by kolem 30. 12. odešla navazující zpráva. Registrace
**odstraněna** podporovanou cestou (kontakt → Akce → Odhlásit z kampaně).
Po odhlášení zbyla kontaktu jediná registrace — 1169499, krok 6093822
doručený 24. 12., nic nečekajícího.

### E-mail `TEST-T7 primy e-mail` (23791916) — smazat nelze

Hledáno ve dvou místech:

* menu **E-maily** nabízí jen Newslettery, Kampaně a Statistiky — seznam
  e-mailů akce v rozhraní neexistuje,
* v nabídce uvnitř akce pravidla jsou položky holý text; v jejich DOM není
  žádné tlačítko ani ikona.

Systeme.io tedy mazání e-mailů akce v rozhraní **nenabízí**. Zbývalo by jen
nezdokumentované `DELETE` na interní API, což podmínku „bezpečně podporovaným
postupem" nesplňuje. E-mail zůstává; není napojený na žádné pravidlo a nic
neodesílá.

## 2. Stav před instalací

Ověřeno čtecími příkazy: `/etc/fit-bez-casu` neexistoval, konfigurační soubor
neexistoval, obě jednotky v `/etc/systemd/system` neexistovaly,
`systemctl list-unit-files 'fit-bez-casu*'` vracel 0 jednotek, žádný podobný
časovač neběžel. `/usr/bin/curl` je na cestě, kterou jednotka očekává.
`systemd-analyze verify` nad oběma soubory z repozitáře skončil **kódem 0**
bez jediné zmínky o nich.

## 3. Instalace

| Krok | Co se stalo |
| --- | --- |
| 1 | `/etc/fit-bez-casu` (0700 root) a `integrace-sweep.env` (**0600 root:root**) |
| 2 | obě jednotky do `/etc/systemd/system` (0644 root), `daemon-reload` |
| 3 | jedno ruční kolo |
| 4 | `systemctl enable --now …timer` |

Nainstalované jednotky jsou **bajt na bajt shodné** s repozitářem:
`service` `ff9a9e958a3bdb86…`, `timer` `b2a1f958385a2f7d…` — otisky souhlasí
na obou stranách.

Tajemství se nikdy neobjevilo v chatu, v terminálovém výstupu ani v
repozitáři. Do souboru ho majitel vložil v editoru; kontrola vypisovala jen
URL, **počet znaků** a práva. Při běhu se předává hlavičkou z proměnné
prostředí, takže není vidět ani v `ps`.

## 4. Co ukázal žurnál — a co zamlčel systemd

Ruční kolo proběhlo **dvakrát**, ne jednou:

| Čas | Výsledek |
| --- | --- |
| 10:41:34 → 10:41:36 | **`curl: (22) … error: 401`**, `Failed with result 'exit-code'` |
| 10:45:04 → **10:45:06** | **`Finished`** |

První pokus běžel s tajemstvím, které majitel vložil v kroku 1 a které mělo
správnou délku 64 znaků — **nebylo to ale tajemství nasazené administrace**.
Majitel pak našel jiné uložené a vyměnil ho; druhý pokus prošel. Ve Vercelu
se nic neměnilo.

Ten nepovedený pokus je cenný: je to **produkční negativní test**. Doložil, že
endpoint se špatným tajemstvím skutečně odmítne přístup — ne z kódu, ale
naživo přes nainstalovanou jednotku.

**Pozor na past:** `systemctl show -p Result` vracel `Result=success`,
`ExecMainStatus=0` a **prázdné** časové značky, a to i pod `sudo` — stejně
jako u jednotky, která nikdy neběžela. `Result=success` je výchozí hodnota.
Kdybych se o ni opřel, ohlásil bych úspěch, který se nestal, a selhání
prvního kola by zapadlo. **Pravdu u jednorázové služby řekne jedině žurnál**
(`sudo journalctl -u …`, bez `sudo` je prázdný).

## 5. Tep plánovače a jeho zobrazení

Tabulku `integration_sweep_heartbeat` **nelze přečíst zvenčí**: veřejný klíč
dostává `HTTP 401, permission denied` — stejně jako u tabulky událostí.
Migrace ji uzavřela správně, čte ji jen přihlášená aktivní administrátorka
nebo `service_role`.

Zápis se proto doložil přes rozhraní, a je to důkaz silnější než dotaz do
databáze, protože prošel celou cestou od databáze po obrazovku:

| Čas odečtu | Co karta hlásila |
| --- | --- |
| ~11:06:5x | „Plánovač se neozval **21 minut**." |
| 11:07:46 | „Plánovač se neozval **22 minut**." |
| 11:09:52 | **„Nic nečeká na zásah"** — varování pryč |

Od úspěšného kola v 10:45:06 uběhlo v 11:07:46 přesně 22 minut. Souhlasí to
na minutu a počet roste v reálném čase.

**Chybějící řádek by se takhle projevit nemohl:** hlídka porovnává stáří tepu
s prahem 20 minut a prázdný tep (`null`) nehlásí nic — vypnutý plánovač by
nad prázdnou frontou vypadal jako klid. To, že varování naskočilo a počítalo
správné minuty, může znamenat jen to, že řádek existuje a nese 10:45:06.

## 6. Automatický provoz

Časovač zapnut 27. 12. v 11:09. Kola podle žurnálu:

| Start | Konec | Rozestup od předchozího | Výsledek |
| --- | --- | --- | --- |
| 11:09:11 | 11:09:14 | — (dohánějící kolo po zapnutí) | Finished |
| 11:10:16 | 11:10:18 | +1 min 5 s (zarovnání na celou pětiminutu) | Finished |
| **11:15:16** | 11:15:19 | **+5 min 0 s** | **Finished** |

Dvě po sobě jdoucí pravidelná kola tedy dělí přesně pět minut. Další
naplánované na 11:20:00. Jedno kolo trvá 2–3 vteřiny.

**Selhání po zapnutí časovače: 0.** Jediné tři řádky se selháním v celém
žurnálu jsou z 10:41:36, tedy z ručního pokusu se špatným tajemstvím —
dávno před zapnutím časovače.

Aktualizace tepu je doložená přechodem karty **ze stavu „neozval se 22 minut"
do „Nic nečeká na zásah"** během necelých dvou minut. Z nečerstvého na
čerstvý se tep jinak než zápisem dostat nemůže. Odečet v 12:16 pražského času
(po kole v 11:15:19 UTC) je stále čistý.

## 7. Odolnost vůči odhlášení a restartu

Ověřeno **bez restartování produkčního serveru**, čtyřmi nezávislými odečty:

| Co | Odečet |
| --- | --- |
| `systemctl is-enabled` | `enabled` |
| symlink, který systemd čte při startu | `/etc/systemd/system/timers.target.wants/fit-bez-casu-integrace-sweep.timer` → jednotka |
| vlastnosti jednotky | `WantedBy=timers.target`, `Persistent=yes` |
| systémová, ne uživatelská | `FragmentPath=/etc/systemd/system/…`, `Slice=system.slice`, běží pod rootem; uživatelská jednotka téhož jména neexistuje |

Na přihlášení tedy nezávisí vůbec — odhlášení z VPS se jí netýká a `linger`
není potřeba. Po restartu ji zapne `timers.target`, první kolo vyrazí minutu
po startu (`OnBootSec=1min`) a zmeškaná kola dožene **jedním** během díky
`Persistent=yes` a značce `/var/lib/systemd/timers/stamp-…`, která už
existuje.

Služba běží v `system.slice`, takže se jí vývojové limity VPS netýkají.
Vlastní limity má přísné: `MemoryMax=128M`, `CPUQuota=25 %`,
`TimeoutStartSec=90`.

## 8. Co se tím pro zákaznice mění

Viditelně nic. Plánovač jen zavírá mezeru, která tu do dneška byla: když
webhooku SimpleShopu selže navazující krok (štítek v Systeme.io, uvítací
e-mail, měření nákupu), opakování se teď rozběhne **samo do pěti minut**.
Dřív čekalo na ruční zásah — a nad prázdnou frontou se o něm nedalo poznat,
že vůbec stojí.

## 9. Co zůstává otevřené

* `TEST-T7 primy e-mail` (23791916) v knihovně e-mailů akce — smazat
  podporovanou cestou nelze, nikam není napojený.
* Druhá uložená hodnota `CRON_SECRET`, která nefunguje. Stojí za to ji tam,
  kde je uložená, označit jako neplatnou.
* Ruční položky majitele z dřívějších etap (TEST režim u čtyř produktů
  SimpleShopu, export objednávek od 7. 12., ruční úprava e-mailu č. 19,
  rozhodnutí o odkazu na WhatsApp).

## 10. Stav etap

| Etapa | Stav |
| --- | --- |
| 1 — záloha | uzavřena |
| 2 — migrace | uzavřena, 20/20 kontrol, otisk C1 souhlasí |
| 3 — nasazení administrace | uzavřena, commit `ea344ac` |
| 4 — tři e-maily akce | uzavřena, obsah bajtově shodný |
| 5 — přepnutí doručování | uzavřena, tři produkty |
| **6 — plánovač na VPS** | **uzavřena** |
| 7 — závěrečné ověření | viz `21-zaverecny-report.md` |
