# Kolize s integrací Systeme.io — analýza

**19. 12. 2026. Pouze analýza, nic změněno ani nasazeno.** Do repozitáře
`admin-fit-bez-casu` jsem jen četl.

Majitel našel u produktu *Osobní rozbor jídelníčku* existující webhook
mířící do administrace. Tenhle dokument zjišťuje, co dělá, a navrhuje, jak
přidat měření, aniž by se na něj sáhlo.

---

## Nejdřív to podstatné: moje původní instrukce by to rozbily

V předchozím kroku jsem navrhl vložit do pole **Webhook po uhrazení** naši
měřicí adresu. U *Osobního rozboru jídelníčku* je to pole **obsazené** a
SimpleShop na produkt **žádné druhé pole pro tutéž akci nemá**. Vložením
naší adresy by se ta stávající přepsala a **přestaly by chodit zákaznické
automatizace** — kontakt by se nezaložil, štítek nepřidal a kampaň v
Systeme.io by se nespustila. Zákaznice by zaplatila a nedostala nic.

Majitel to zachytil dřív, než se to stalo. Instrukce ke kroku 4
(webhook) proto **neplatí** a nahrazuje je návrh níž.

**Krok 3 — „URL po objednání" — zůstává v platnosti a je bezpečný.** Je to
jiné, samostatné pole (přesměrování prohlížeče po objednání), s webhookem
nijak nesouvisí a nic jím nepřepíšeš.

---

## 1. Co ten webhook dělá

Zdroj: `admin-fit-bez-casu`, routa
`app/api/integrations/simpleshop/systeme-io/route.ts`, zpracování
`lib/integrations/processor.ts`. Pouze čteno.

```
https://admin.fitbezcasu.cz/api/integrations/simpleshop/systeme-io
    ?token=…&document_id={id}&product_id=153110
```

Co se po zavolání stane:

1. **Ověří token** porovnáním v konstantním čase; jinak `401`.
2. **Zkontroluje vstup** — `document_id` i `product_id` musí být číslice;
   jinak `400`.
3. **Zabere událost** (`claimNew`) v tabulce `integration_webhook_events`.
   Už zpracovaná vrátí `already_processed` a dál se nic neděje.
4. **Ověří platbu přímo u SimpleShopu** (`verifyPaidOrder`) — webhook sám
   o sobě není důkaz, že je zaplaceno.
5. **Najde nebo založí kontakt v Systeme.io** podle e-mailu z objednávky.
6. **Přidá kontaktu štítek** podle produktu.
7. Uzavře událost jako `completed`.

**Administrace sama žádný e-mail neposílá.** Ověřeno: v `lib/integrations`
není nic jako `sendEmail`, `smtp` ani `resend`. Zákaznické e-maily spouští
až **kampaň v Systeme.io navázaná na štítek**. Proto je ten štítek kritický
— bez něj se nespustí nic.

O měření, GA4 ani Metě administrace neví vůbec nic.

## 2. Má 4týdenní podpora totéž?

**Ano** — a navíc je tam třetí produkt, o kterém jsem dosud nevěděl.
`lib/integrations/products.ts` registruje:

| ID produktu | serviceKey | Název v administraci | Štítek | Obnova |
| --- | --- | --- | --- | --- |
| `153110` | `diet_review` | Osobní rozbor jídelníčku | `zakaznik-osobni-rozbor` | ne |
| `153111` | `email_consultation` | 4týdenní e-mailová konzultace | `zakaznik-4-tydny-podpory` | ne |
| `153112` | `email_consultation_renewal` | Obnovení 4týdenní e-mailové konzultace | `zakaznik-obnova-4-tydny-podpory` | **ano** |

Dvě věci z toho:

- **Potvrzení ID z druhé strany.** `153110` a `153111` jsem odvodil
  z veřejného HTML formulářů; administrace je má napsané nezávisle a
  shodují se. Ta čísla jsou správná.
- **`153112` je produkt, který na webu nemá nic.** Není v katalogu, nemá
  objednávkovou ani děkovací stránku a jeho nákup se nezměří. Je to obnova
  konzultace — nejspíš se prodává odkazem stávajícím zákaznicím. Rozhodnutí,
  jestli ho taky zahrnout, nechávám na majiteli; **neměnil jsem nic**.

⚠️ Z kódu jde přečíst, že administrace tyhle tři produkty **umí obsloužit**.
Jestli je webhook u `153111` a `153112` v administraci SimpleShopu
**skutečně vyplněný**, z kódu zjistit nejde — do administrace SimpleShopu
nevidím. Je potřeba se tam podívat (u každého produktu záložka **Ostatní**,
pole **Webhook po uhrazení**).

## 3. Umí SimpleShop víc webhooků na produkt?

**Ne.** Podle oficiální nápovědy Redbitu
(<https://podpora.redbit.cz/navod/webhooky/>, aktualizováno 6. 10. 2026)
má produkt v záložce *Ostatní* **dvě kolonky**, každou na jednu adresu:

- **Webhook po objednání** — volá se při vytvoření objednávky,
- **Webhook po uhrazení** — volá se při zaplacení.

Jedna akce = jedna kolonka = **jedna URL**. Víc adres na tutéž akci
SimpleShop nenabízí.

Globální nastavení (*Nastavení → Propojení s dalšími systémy → API
a webhook*) existuje, ale pro tohle se nehodí ze dvou důvodů: volá se při
**jakékoli** změně dokladu (editace, uhrazení, odeslání e-mailu, i hromadného),
a hlavně — doslova z nápovědy — proměnná `{id_product}` *„je funkční pouze
na úrovni produktu, nikoliv v globálním nastavení pro webhook"*. Bez ní
nejde poznat, čeho se doklad týká. Navíc je to globální nastavení měření,
do kterého podle zadání nemám sahat.

## 4. Návrh řešení

**Administrace po úspěšném zpracování zavolá měřicí webhook webu.**
V SimpleShopu se **nemění ani jedno pole webhooku**.

```
SimpleShop  ──(Webhook po uhrazení, beze změny)──>  admin.fitbezcasu.cz
                                                      │
                                       ověří platbu, kontakt, štítek
                                                      │
                                              completed ✅
                                                      │
                                      ──(nový, server-server)──>  web.fitbezcasu.cz
                                                                  /api/webhooks/simpleshop/<slug>
                                                                       │
                                                           ověří platbu znovu, sám
                                                                       │
                                                            GA4 + Meta purchase
```

Proč takhle:

- **Stávající integrace se nedotkne.** Pole ve SimpleShopu zůstává slovo od
  slova stejné, takže se nemá co pokazit.
- **Doručení zákaznici má přednost.** Volání měření je *fire-and-forget*:
  selhání nebo nedostupnost webu **nesmí** shodit zpracování v administraci.
  Když měření selže, přijde o konverzi, ne zákaznice o produkt.
- **Web si platbu ověří sám.** Neuvěří administraci na slovo — jeho
  `verify-payment` se stejně ptá API SimpleShopu. Kdyby někdo adresu zneužil,
  konverzi si nevymyslí.
- **Vznikne až po zaplacení**, protože administrace volá až po `completed`.
  Pouhé otevření děkovací stránky s tím nemá nic společného.

Zavrhl jsem:

| Varianta | Proč ne |
| --- | --- |
| SimpleShop → web → přeposlat do administrace | Doručení zákaznici by záviselo na měřicím systému. Výpadek webu = nepřidaný štítek = nespuštěná kampaň. Nepřijatelné. |
| Globální webhook pro měření | Chybí `{id_product}`, volá se při každé změně dokladu, a je to globální nastavení měření. |
| Použít volnou kolonku *Webhook po objednání* | Volá se při objednání, ne při zaplacení. `purchase` by vznikal před platbou — přesně to, co zadání zakazuje. |

### Co by se muselo udělat

1. V `admin-fit-bez-casu` přidat po `finish({status:"completed"})`
   neblokující volání měřicí adresy webu, s vlastní proměnnou pro token
   a základní adresu. Při chybě jen zalogovat.
2. Doplnit test, že selhání měření nezmění výsledek zpracování.
3. Nasadit administraci.
4. Ve SimpleShopu nastavit **pouze „URL po objednání"** (děkovací stránka).
   Pole webhooku nechat být.

Je to **změna v jiném repozitáři a jiném nasazení**, proto čeká na
výslovné schválení.

## 5. Nehrozí duplicitní zpracování?

**Ne, a stojí to na dvou nezávislých pojistkách v oddělených databázích.**

| | Administrace | Web |
| --- | --- | --- |
| Tabulka | `integration_webhook_events` | `conversion_events` |
| Klíč | `unique (provider, event_type, external_document_id, external_product_id)` | primární klíč `document_id` |
| Při opakování | `already_processed`, dál nic | `{"ok":true,"repeat":true}`, nic nezmění |

Konkrétně:

- **E-mail zákaznici se neodešle dvakrát.** Štítek přidává administrace a ta
  druhé zavolání téhož dokladu zahodí ve `claimNew`. Navíc u neobnovovacích
  produktů kód odmítne případ, kdy štítek už visí.
- **Konverze se nevykáže dvakrát.** I kdyby administrace při opakovaném
  pokusu zavolala měření víckrát, web má `document_id` jako primární klíč.
- **Systémy si nemůžou vlézt do zelí.** Každý má svou databázi i svůj klíč;
  nesdílejí žádný stav.
- **Opakování po chybě je bezpečné.** Když měření selže a doslalo by se
  později, uplatní se tytéž klíče.

Jediná cesta ke dvojímu vykázání by byly dva **různé** doklady za jednu
platbu, což by byla chyba na straně SimpleShopu — a ta by se projevila
i dnes u kuchařky.

## Co potřebuju od majitele

1. **Podívat se do SimpleShopu**, jestli je webhook do administrace
   vyplněný i u `153111` (4týdenní podpora) a `153112` (obnovení) —
   záložka *Ostatní*, pole *Webhook po uhrazení*. **Nic tam neměnit.**
2. **Rozhodnout o produktu `153112`** (obnovení konzultace): má se taky
   měřit? Dnes pro něj web nemá stránku ani katalogovou položku.
3. **Schválit zásah do `admin-fit-bez-casu`** a jeho nasazení.

## Co zůstává v platnosti z minulého kroku

Nasazení webu z 19. 12. (`4a3d5fc`) je v pořádku a **nic nerozbilo** —
objednávkové ani děkovací stránky se webhooků nedotýkají. Kuchařka má
v poli *Webhook po uhrazení* naši měřicí adresu už od 4. 12. a žádnou
integraci se Systeme.io nemá, takže se jí tahle kolize netýká vůbec.
