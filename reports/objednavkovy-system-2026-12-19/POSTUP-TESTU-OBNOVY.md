# Postup end-to-end testu obnovy 4týdenní podpory

Připraveno 22. 12. 2026, po nasazení webu (`1672d5b`) a administrace
(`55c99a1`). **Zatím nespuštěno** — čeká na pokyn majitele.

Obnova je jediný produkt, který **nejde otestovat samostatně**. Provisioning
hledá předchozí zakázku `email_consultation` téhož klienta a bez ní skončí
chybou `renewal_without_previous_consultation`. Test proto má dvě objednávky
za sebou: nejdřív 4týdenní podporu (153111), pak její obnovu (153112).

| | První objednávka | Druhá objednávka |
| --- | --- | --- |
| Produkt | 4týdenní podpora, 153111 | Obnova, 153112 |
| Formulář | `KbKeK` | `AaQ83` |
| Cena | 990 Kč | 990 Kč |
| Štítek Systeme.io | `2114132` | `2115355` |
| Přístup do Fit Talíře | **ne** | **ne** |

---

## Co se u obnovy musí prokázat navíc

Tohle je jádro testu — čtyři věci, které u předchozích dvou služeb neexistují:

1. **Stejný klient.** Druhá zakázka musí viset na témž `client_id`, ne na
   novém klientovi. V seznamu klientů jeden řádek, u něj dvě zakázky.
2. **Navázání období.** Nové období nezačíná dnem platby, ale **den po konci
   předchozího**:
   ```sql
   v_support_start := case
     when v_previous_workflow.support_end_date >= p_paid_on
       then v_previous_workflow.support_end_date + 1
     else p_paid_on
   end
   ```
   Když obě objednávky uděláme týž den `D`, vyjde to takhle:

   | | Začátek | Konec |
   | --- | --- | --- |
   | První podpora | `D` | `D + 27` |
   | Obnova | `D + 28` | `D + 55` |

   Pro `D = 22. 12. 2026`: podpora 22. 12. 2026 → 18. 1. 2027, obnova
   19. 1. 2027 → 15. 2. 2027. **Obnova tedy NEMÁ začínat dnem platby** —
   kdyby začínala, je to chyba.
3. **Stav předchozího workflow.** Předchozí dostane
   `continuation_status = 'continued'` a `continuation_case_id` ukazující na
   novou zakázku. Druhá obnova nad týmž workflow musí spadnout na
   `admin_provisioning_conflict:previous_already_linked` — to je ta ochrana
   proti dvojímu prodloužení.
4. **Vlastní konverze.** Obnova je druhý nákup téže zákaznice. Idempotence
   stojí na `conversion_events.document_id`, takže musí vzniknout **druhý
   řádek**, ne přepsaný první.

---

## Fáze A — příprava (nic se nevytváří)

1. **Nová testovací adresa**, dosud nepoužitá, například
   `davidkrulisek+obnova1222@gmail.com`. Nikdy adresa skutečné zákaznice.
2. **Ověřit, že kontakt v Systeme.io neexistuje.**
3. **Poznamenat poslední číslo dokladu** ve SimpleShopu — podle něj se pozná,
   že testovací doklad opravdu vznikl jako nový.
4. **Předletová kontrola tokenu** (v Terminálu na MacBooku, token nikam
   nekopírovat):
   ```
   curl -s "https://web.fitbezcasu.cz/api/webhooks/simpleshop/obnova-4tydenni-podpory?token=TOKEN&id=1&id_product=153112"
   ```
   Očekávaná odpověď: `503 {"ok":false,"error":"document_not_found"}`.
   To znamená, že token i ID produktu na webu sedí. `503 not_configured` by
   znamenalo chybějící proměnnou, `404` nesedící token.
5. **Výchozí počty v databázi administrace** (Supabase SQL editor, jen čtení):
   ```sql
   select
     (select count(*) from public.clients)                      as klienti,
     (select count(*) from public.service_cases)                as zakazky,
     (select count(*) from public.email_consultation_workflows) as workflow,
     (select count(*) from public.conversion_events)            as konverze,
     (select count(*) from public.checkout_attribution)         as atribuce;
   ```

## Fáze B — první objednávka: 4týdenní podpora (153111)

Stejných sedm kroků jako 21. 12., jen s novou adresou.

6. **Nové anonymní okno**, prodejní stránka 4týdenní podpory, **přijmout
   všechny cookies**, přejít na objednávku. Ověřit v databázi uložený
   analytický i marketingový souhlas a identifikátory GA4 a Meta.
7. **TEST režim zapnout**, ověřit formulář (`data-price-CZK="990.00"`,
   `data-productids="153111"`, viditelné „(TEST)").
8. **Vytvořit objednávku.**
9. **TEST režim ihned vypnout** a ověřit, že veřejný formulář je zpátky
   v ostrém režimu (0 výskytů „TEST").
10. **Ověřit doklad** v API SimpleShopu — neuhrazený.
11. **Děkovací stránka v témž anonymním okně** → „Platbu ještě čekáme",
    a v databázi přihlášení dokladu k nákupnímu procesu.
12. **Ručně označit za uhrazený.**
13. **Ověřit řetězec:** zakázka `email_consultation`, workflow na 4 týdny,
    štítek `2114132`, nákup `is_test: true`, měření `sent`, GA4 i Meta
    `skipped_test`, **žádný přístup do Fit Talíře**.

> Bez dokončené a **uhrazené** první podpory nemá smysl pokračovat — obnova
> by skončila na `renewal_without_previous_consultation`.

## Fáze C — druhá objednávka: obnova (153112)

14. **Táž adresa, totéž anonymní okno.** Jiná adresa by založila jiného
    klienta a navázání období by se neprokázalo.
15. **Otevřít prodejní stránku obnovy**
    `/nabidka-podpory/obnoveni-emailove-konzultace` a kliknout na „Ano, chci
    pokračovat další 4 týdny". Musí to vést na
    `/objednavka/obnova-4tydenni-podpory` **v téže záložce**, ne do
    SimpleShopu v nové. (V produkci ověřeno, ale tady to projde skutečným
    klikem.)
16. **TEST režim zapnout** u 153112, ověřit formulář (`990.00`,
    `data-productids="153112"`).
17. **Vytvořit objednávku, TEST režim ihned vypnout.**
18. **Ověřit doklad** v API SimpleShopu.
19. **Děkovací stránka** → nadpis „Děkujeme, že pokračuješ s námi!", tři
    kroky „Co bude dál", stav „Platbu ještě čekáme".
20. **Ručně označit za uhrazený.**

## Fáze D — kontrola řetězce obnovy

21. Jedním dotazem (jen čtení) přes klienta:
    ```sql
    select
      c.id as klient, c.email,
      sc.id as zakazka, sc.type, sc.status, sc.price_amount, sc.currency,
      sc.payment_status, sc.started_at at time zone 'Europe/Prague' as zacatek,
      w.support_start_date, w.support_end_date,
      w.continuation_status, w.continuation_case_id
    from public.clients c
    join public.service_cases sc on sc.client_id = c.id
    left join public.email_consultation_workflows w on w.case_id = sc.id
    where c.email = 'davidkrulisek+obnova1222@gmail.com'
    order by sc.created_at;
    ```
    Očekávané: **jeden klient, dvě zakázky, dvě workflow**; u prvního
    workflow `continuation_status = 'continued'` a `continuation_case_id`
    = id druhé zakázky; druhé workflow začíná den po konci prvního.

22. **Systeme.io:** kontakt má **oba** štítky — `zakaznik-4-tydny-podpory`
    (2114132) i `zakaznik-obnova-4-tydny-podpory` (2115355). Starý se
    neodebírá.

23. **Události a měření:**
    ```sql
    select external_product_id, status, attempt_count, mutation_phase,
           measurement_status, measurement_attempt_count,
           to_char(received_at, 'DD.MM HH24:MI:SS') as prijato
    from public.integration_webhook_events
    order by received_at desc limit 4;
    ```
    Obnova musí mít `status = completed` a `measurement_status = sent`, ne
    `not_applicable`. **`not_applicable` by znamenalo, že nasazení
    administrace neúčinkuje.**

24. **Konverze:** dva řádky, každý s vlastním `document_id` a
    `transaction_id`, oba `is_test = true`, oba `ga4_status`/`meta_status`
    ve stavu odpovídajícím `skipped_test`, a `ga4_attempts = 0`,
    `meta_attempts = 0` — testovací konverze se do GA4 ani Meta **neodesílá**.

25. **Žádné duplicity:** počty z kroku 5 smí narůst přesně o
    1 klienta, 2 zakázky, 2 workflow, 2 konverze.

26. **Fit Talíř:** průchod všemi tabulkami → nic. Obnova ani podpora přístup
    nedávají. *(Do aplikace se jinak nezasahuje.)*

27. **E-maily:** potvrzení objednávky a potvrzení platby ze SimpleShopu
    u obou objednávek, a e-mail ze Systeme.io u obnovy. Zkontrolovat i obsah.

## Fáze E — záloha a úklid

28. **Kompletní záloha VŠECH dotčených záznamů — hned po kontrole řetězce,
    ještě před jakýmkoli mazáním.** 21. 12. se záloha pořídila až po bezpečném
    smazání v administraci a vrátila prázdné tabulky; obsah smazaných řádků
    se pak musel rekonstruovat z dřívějších odečtů. Pořadí je: ověřit →
    **zálohovat** → schválit → mazat.
29. Úklid podle stejného vzoru jako 21. 12.: bezpečné smazání v administraci,
    odstranění kontaktu ze Systeme.io, a pak odstranění IP, user agentu
    a všech osobních i pseudonymních měřicích identifikátorů z testovacích
    záznamů. Technické důkazy, `is_test`, částky a výsledky `skipped_test`
    zůstávají.
30. Závěrečná kontrola, že nezůstala testovací zakázka, klient, nákup,
    workflow ani týdny podpory.

---

## Na co si dát pozor

| Past | Proč |
| --- | --- |
| Obnova před uhrazením první podpory | `renewal_without_previous_consultation`, chyba je **trvalá** — samo se to neopakuje, musí se pustit ručně. |
| Jiná e-mailová adresa u druhé objednávky | Založí jiného klienta, navázání období se neprokáže. |
| Dvě obnovy nad týmž workflow | `admin_provisioning_conflict:previous_already_linked`. Je to správné chování, ne chyba. |
| Čekání, že obnova začne dnem platby | Začíná den po konci předchozího období, tedy ~5 týdnů dopředu. |
| Záloha až po úklidu | Vrátí prázdné tabulky. |
| Čtení výsledku z `\| tail` nebo `\| grep` | Vrací návratový kód roury, ne příkazu. |
