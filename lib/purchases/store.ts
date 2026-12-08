import type { PurchaseConfig } from "@/lib/purchases/config";

/**
 * Trvalé úložiště měření: atribuce nákupního procesu a konverzní outbox.
 *
 * PROČ POSTGRES A NE PAMĚŤ PROCESU
 * --------------------------------
 * Ochrana proti duplicitám musí přežít restart serveru, nový deploy i
 * paralelní běh dvou instancí (na Vercelu je běžné obojí). Cokoli v paměti
 * by znamenalo, že po deployi se tatáž zaplacená objednávka vykáže znovu.
 * Idempotenci proto nese primární klíč `conversion_events.document_id` a
 * podmíněné UPDATE příkazy, které buď řádku získají, nebo nezískají - nic
 * mezi tím.
 *
 * PROČ REST A NE KLIENT
 * ---------------------
 * Projekt nemá @supabase/supabase-js a nepotřebuje ho; stejně jako
 * lib/blog/articles.ts mluvíme s PostgRESTem obyčejným fetchem. Service-role
 * klíč obchází RLS, a tabulky měření mají RLS zapnuté s nulovým počtem
 * politik - takže se k nim nedostane nikdo jiný.
 */

const REQUEST_TIMEOUT_MS = 10_000;

export type Channel = "ga4" | "meta";

export type ChannelStatus =
  | "pending"
  | "sending"
  /** Platba je ověřená, ale atribuce k dokladu ještě nedorazila. */
  | "deferred"
  | "sent"
  | "skipped_no_consent"
  | "skipped_no_attribution"
  | "skipped_test"
  | "test_validated"
  | "failed";

export type AttributionRow = {
  checkout_id: string;
  /**
   * Kdy nákupní proces vznikl. Není to jen metadatum: doklad, který
   * existoval dřív, tenhle prohlížeč vytvořit nemohl - viz
   * lib/purchases/attribution-handler.ts.
   */
  created_at: string;
  product_key: string;
  ga_client_id: string | null;
  ga_session_id: string | null;
  fbp: string | null;
  fbc: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_content: string | null;
  utm_term: string | null;
  referrer: string | null;
  landing_path: string | null;
  consent_analytics: boolean;
  consent_marketing: boolean;
  consent_recorded_at: string | null;
  client_user_agent: string | null;
  client_ip: string | null;
  simpleshop_order_uuid: string | null;
  reported_value: number | null;
  reported_currency: string | null;
  document_id: number | null;
  document_linked_at: string | null;
};

export type ConversionEventRow = {
  document_id: number;
  /** Kdy jsme o téhle platbě poprvé věděli. Od toho se počítá lhůta na atribuci. */
  created_at: string;
  transaction_id: string;
  product_key: string;
  external_product_id: string;
  order_number: string | null;
  value: number;
  currency: string;
  paid_at: string;
  is_test: boolean;
  attribution_checkout_id: string | null;
  ga4_status: ChannelStatus;
  meta_status: ChannelStatus;
  ga4_attempts: number;
  meta_attempts: number;
};

/** Řádek diagnostického logu, jak ho čte denní kontrola měření. */
export type DeliveryRow = {
  event: string;
  outcome: string;
  detail: string | null;
  document_id: number | null;
  received_at: string;
};

export class StoreError extends Error {
  readonly status: number;

  constructor(operation: string, status: number) {
    super(`Purchase store ${operation} failed with HTTP ${status}`);
    this.name = "StoreError";
    this.status = status;
  }
}

export type PurchaseStore = ReturnType<typeof createPurchaseStore>;

export function createPurchaseStore(config: PurchaseConfig["store"]) {
  const base = `${config.url}/rest/v1`;

  async function request<T>(
    operation: string,
    path: string,
    init: { method: string; body?: unknown; prefer?: string },
  ): Promise<T> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(`${base}${path}`, {
        method: init.method,
        headers: {
          apikey: config.serviceRoleKey,
          Authorization: `Bearer ${config.serviceRoleKey}`,
          Accept: "application/json",
          ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
          ...(init.prefer ? { Prefer: init.prefer } : {}),
        },
        body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
        signal: controller.signal,
        cache: "no-store",
      });

      if (!response.ok) {
        // Tělo odpovědi se vědomě nečte do chyby: mohlo by obsahovat data z
        // řádky. Stačí stav.
        throw new StoreError(operation, response.status);
      }

      const text = await response.text();
      return (text ? JSON.parse(text) : null) as T;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  return {
    /** Nový nákupní proces. `checkout_id` vyrábí server, ne prohlížeč. */
    async createAttribution(row: Omit<AttributionRow, "created_at">): Promise<void> {
      await request("createAttribution", "/checkout_attribution", {
        method: "POST",
        body: row,
        prefer: "return=minimal",
      });
    },

    /**
     * Doplní do už založeného procesu identifikátory, které v prohlížeči
     * vznikly až po jeho založení.
     *
     * GA4 i pixel Mety zakládají své cookies až po `consent update`, tedy
     * o kus později, než se kupující poprvé podívá na formulář. Bez tohohle
     * doplnění by proces prvního návštěvníka zůstal navždy prázdný a
     * konverze by se neodeslala - přesně to se stalo u dokladu 13525438.
     *
     * Filtr `document_id=is.null` je tu schválně: jakmile proces svůj
     * doklad má, konverze už mohla odejít a měnit pod ní atribuci by
     * znamenalo vést jinou hodnotu, než jaká se skutečně odeslala.
     *
     * Vrací, jestli nějaká řádka patch přijala.
     */
    async updateAttributionIdentifiers(
      checkoutId: string,
      patch: Partial<Omit<AttributionRow, "checkout_id" | "created_at" | "product_key">>,
    ): Promise<boolean> {
      const rows = await request<unknown[]>(
        "updateAttributionIdentifiers",
        `/checkout_attribution?checkout_id=eq.${encodeURIComponent(checkoutId)}&document_id=is.null`,
        { method: "PATCH", body: patch, prefer: "return=representation" },
      );
      return Array.isArray(rows) && rows.length > 0;
    },

    /**
     * Přihlásí doklad k nákupnímu procesu. Jen když ten proces ještě žádný
     * doklad nemá - jedno otevření formuláře nemůže postupně "sebrat" dva
     * doklady, a unikátní index na `document_id` zajistí, že jeden doklad
     * nemůže patřit dvěma procesům.
     */
    async linkDocument(
      checkoutId: string,
      documentId: number,
      reported: { orderUuid: string | null; value: number | null; currency: string | null } = {
        orderUuid: null,
        value: null,
        currency: null,
      },
    ): Promise<"linked" | "already_linked" | "conflict"> {
      try {
        const rows = await request<{ document_id: number }[]>(
          "linkDocument",
          `/checkout_attribution?checkout_id=eq.${encodeURIComponent(checkoutId)}&document_id=is.null`,
          {
            method: "PATCH",
            body: {
              document_id: documentId,
              document_linked_at: new Date().toISOString(),
              simpleshop_order_uuid: reported.orderUuid,
              reported_value: reported.value,
              reported_currency: reported.currency,
            },
            prefer: "return=representation",
          },
        );
        if (rows && rows.length > 0) return "linked";
      } catch (error) {
        // 409 = unikátní index: ten doklad už patří jinému procesu.
        if (error instanceof StoreError && error.status === 409) return "conflict";
        throw error;
      }

      const existing = await request<{ document_id: number | null }[]>(
        "linkDocument.read",
        `/checkout_attribution?checkout_id=eq.${encodeURIComponent(checkoutId)}&select=document_id`,
        { method: "GET" },
      );

      if (existing && existing.length > 0 && existing[0].document_id === documentId) return "already_linked";
      return "conflict";
    },

    /**
     * Zapíše UUID objednávky k nákupnímu procesu - jen do prázdného
     * místa a jen dokud proces nemá doklad.
     *
     * Podmínky jsou ve filtru dotazu, ne v kódu, takže o nich rozhoduje
     * databáze: dvě současná doručení téhož beaconu nemůžou zapsat dvě
     * různé hodnoty a první uložené UUID už nikdo nepřepíše. Unikátní
     * index na `simpleshop_order_uuid` navíc brání tomu, aby si jednu
     * objednávku nárokovaly dva procesy; to se vrací jako `conflict`.
     */
    async claimOrderUuid(
      checkoutId: string,
      orderUuid: string,
      value: number | null,
      currency: string | null,
    ): Promise<"stored" | "not_applied" | "conflict"> {
      try {
        const rows = await request<unknown[]>(
          "claimOrderUuid",
          `/checkout_attribution?checkout_id=eq.${encodeURIComponent(checkoutId)}` +
            `&document_id=is.null&simpleshop_order_uuid=is.null`,
          {
            method: "PATCH",
            body: { simpleshop_order_uuid: orderUuid, reported_value: value, reported_currency: currency },
            prefer: "return=representation",
          },
        );
        return Array.isArray(rows) && rows.length > 0 ? "stored" : "not_applied";
      } catch (error) {
        if (error instanceof StoreError && error.status === 409) return "conflict";
        throw error;
      }
    },

    /**
     * Nákupní proces, který si při objednání nárokoval tohle UUID a ještě
     * nemá doklad. Tudy se spojuje konverze bez návratové stránky.
     */
    async findUnlinkedAttributionByOrderUuid(orderUuid: string): Promise<AttributionRow | null> {
      const rows = await request<AttributionRow[]>(
        "findUnlinkedAttributionByOrderUuid",
        `/checkout_attribution?simpleshop_order_uuid=eq.${encodeURIComponent(orderUuid)}` +
          `&document_id=is.null&select=*&limit=2`,
        { method: "GET" },
      );
      // Dvě shody by znamenaly, že unikátní index chybí. Radši nespojit
      // nic než spojit náhodnou z nich.
      return rows && rows.length === 1 ? rows[0] : null;
    },

    /** Kolik řádků daného druhu si tenhle proces v okně vyrobil. */
    async countRecentEvents(event: string, correlationId: string, since: Date): Promise<number> {
      const rows = await request<{ id: string }[]>(
        "countRecentEvents",
        `/webhook_deliveries?event=eq.${encodeURIComponent(event)}` +
          `&correlation_id=eq.${encodeURIComponent(correlationId)}` +
          `&received_at=gte.${encodeURIComponent(since.toISOString())}&select=id`,
        { method: "GET" },
      );
      return rows ? rows.length : 0;
    },

    /** Nákupní proces podle cookie. Jen server ví, který to je. */
    async findAttributionByCheckout(checkoutId: string): Promise<AttributionRow | null> {
      const rows = await request<AttributionRow[]>(
        "findAttributionByCheckout",
        `/checkout_attribution?checkout_id=eq.${encodeURIComponent(checkoutId)}&select=*&limit=1`,
        { method: "GET" },
      );
      return rows && rows.length > 0 ? rows[0] : null;
    },

    async findAttributionByDocument(documentId: number): Promise<AttributionRow | null> {
      const rows = await request<AttributionRow[]>(
        "findAttributionByDocument",
        `/checkout_attribution?document_id=eq.${documentId}&select=*&limit=1`,
        { method: "GET" },
      );
      return rows && rows.length > 0 ? rows[0] : null;
    },

    /**
     * Zapíše konverzi, pokud pro tento doklad ještě neexistuje.
     *
     * `resolution=ignore-duplicates` + `return=representation` znamená, že
     * vrácené pole je prázdné právě tehdy, když řádka už existovala. Tím je
     * tohle zároveň test "patří tahle konverze mně": ze dvou paralelních
     * doručení téhož webhooku dostane řádku jen jedno, protože o výsledku
     * rozhoduje primární klíč v databázi, ne pořadí requestů.
     */
    async claimConversionEvent(
      row: Omit<
        ConversionEventRow,
        "created_at" | "ga4_status" | "meta_status" | "ga4_attempts" | "meta_attempts"
      > & {
        ga4_status: ChannelStatus;
        meta_status: ChannelStatus;
      },
    ): Promise<{ created: boolean }> {
      const rows = await request<unknown[]>("claimConversionEvent", "/conversion_events", {
        method: "POST",
        body: row,
        prefer: "return=representation,resolution=ignore-duplicates",
      });
      return { created: Array.isArray(rows) && rows.length > 0 };
    },

    async findConversionEvent(documentId: number): Promise<ConversionEventRow | null> {
      const rows = await request<ConversionEventRow[]>(
        "findConversionEvent",
        `/conversion_events?document_id=eq.${documentId}&select=*&limit=1`,
        { method: "GET" },
      );
      return rows && rows.length > 0 ? rows[0] : null;
    },

    /**
     * Vrátí do stavu `pending` kanály, které někdo zabral a nikdy
     * nedokončil (spadlá instance, timeout). Bez tohohle by jedno
     * nedokončené odeslání zablokovalo kanál navždy.
     */
    /**
     * Doplní ke konverzi, ze kterého nákupního procesu pochází její
     * atribuce. Jen když tam ještě nic není, aby pozdější doručení
     * nepřepsalo původní spoj.
     */
    async completeAttributionLink(documentId: number, checkoutId: string): Promise<void> {
      await request<unknown>(
        "completeAttributionLink",
        `/conversion_events?document_id=eq.${documentId}&attribution_checkout_id=is.null`,
        {
          method: "PATCH",
          body: { attribution_checkout_id: checkoutId },
          prefer: "return=minimal",
        },
      );
    },

    async releaseStaleClaims(channel: Channel, olderThan: Date): Promise<void> {
      const statusColumn = `${channel}_status`;
      const claimedColumn = `${channel}_claimed_at`;
      await request<unknown>(
        "releaseStaleClaims",
        `/conversion_events?${statusColumn}=eq.sending&${claimedColumn}=lt.${encodeURIComponent(olderThan.toISOString())}`,
        {
          method: "PATCH",
          body: { [statusColumn]: "pending" },
          prefer: "return=minimal",
        },
      );
    },

    /**
     * Zabere kanál k odeslání. Vrací true jen tomu, kdo řádku skutečně
     * převedl z `pending`/`failed`/`deferred` na `sending` - takže
     * paralelní doručení téhož webhooku odešle konverzi právě jednou a
     * kanál, který už má `sent` nebo některé `skipped_*`, se nezabere
     * nikdy. `deferred` je v tom výčtu schválně: je to konverze, která na
     * atribuci jen čeká, a ta může dorazit až po webhooku.
     */
    async claimChannel(documentId: number, channel: Channel): Promise<boolean> {
      const statusColumn = `${channel}_status`;
      const rows = await request<unknown[]>(
        "claimChannel",
        `/conversion_events?document_id=eq.${documentId}&${statusColumn}=in.(pending,failed,deferred)`,
        {
          method: "PATCH",
          body: {
            [statusColumn]: "sending",
            [`${channel}_claimed_at`]: new Date().toISOString(),
          },
          prefer: "return=representation",
        },
      );
      return Array.isArray(rows) && rows.length > 0;
    },

    async completeChannel(
      documentId: number,
      channel: Channel,
      status: ChannelStatus,
      error: string | null = null,
    ): Promise<void> {
      const patch: Record<string, unknown> = {
        [`${channel}_status`]: status,
        [`${channel}_error`]: error,
      };
      if (status === "sent") patch[`${channel}_sent_at`] = new Date().toISOString();

      await request<unknown>(
        "completeChannel",
        `/conversion_events?document_id=eq.${documentId}`,
        { method: "PATCH", body: patch, prefer: "return=minimal" },
      );
    },

    async bumpAttempts(documentId: number, channel: Channel, attempts: number): Promise<void> {
      await request<unknown>(
        "bumpAttempts",
        `/conversion_events?document_id=eq.${documentId}`,
        { method: "PATCH", body: { [`${channel}_attempts`]: attempts }, prefer: "return=minimal" },
      );
    },

    /**
     * Kolikrát se tenhle nákupní proces od `since` pokusil přihlásit
     * doklad. Bere se z logu doručení, aby to nepotřebovalo další sloupec -
     * a hlavně aby to přežilo restart i druhou instanci. Víc než hrst
     * pokusů znamená zkoušení cizích čísel, ne návrat kupující.
     */
    async countRecentLinkAttempts(checkoutId: string, since: Date): Promise<number> {
      const rows = await request<{ id: string }[]>(
        "countRecentLinkAttempts",
        `/webhook_deliveries?event=eq.link&correlation_id=eq.${encodeURIComponent(checkoutId)}` +
          `&received_at=gte.${encodeURIComponent(since.toISOString())}&select=id`,
        { method: "GET" },
      );
      return rows ? rows.length : 0;
    },

    /**
     * Konverze, u kterých aspoň jeden kanál pořád čeká. Čte to denní
     * doprocesování (lib/purchases/sweep.ts); řadí se od nejstarší, aby se
     * nejdřív dostalo na tu, které nejdřív vyprší lhůta na atribuci.
     */
    async findStuckConversions(limit: number): Promise<ConversionEventRow[]> {
      const waiting = "(pending,sending,deferred,failed)";
      const rows = await request<ConversionEventRow[]>(
        "findStuckConversions",
        `/conversion_events?or=(ga4_status.in.${waiting},meta_status.in.${waiting})` +
          `&select=*&order=created_at.asc&limit=${limit}`,
        { method: "GET" },
      );
      return rows ?? [];
    },

    /**
     * Záznamy z logu pro denní kontrolu měření. Vybírá jen to, co kontrola
     * potřebuje - žádné `correlation_id` ani `query_digest`, aby se do
     * vyhodnocení nedostalo nic, co by se dalo svázat s konkrétní kupující.
     */
    async findRecentDeliveries(events: readonly string[], since: Date): Promise<DeliveryRow[]> {
      const list = events.map((event) => encodeURIComponent(event)).join(",");
      const rows = await request<DeliveryRow[]>(
        "findRecentDeliveries",
        `/webhook_deliveries?event=in.(${list})` +
          `&received_at=gte.${encodeURIComponent(since.toISOString())}` +
          `&select=event,outcome,detail,document_id,received_at&limit=500`,
        { method: "GET" },
      );
      return rows ?? [];
    },

    /** Doklady vedené jako testovací. Do hodnocení poruchy nepatří. */
    async findTestDocumentIds(): Promise<number[]> {
      const rows = await request<{ document_id: number }[]>(
        "findTestDocumentIds",
        "/conversion_events?is_test=is.true&select=document_id&limit=200",
        { method: "GET" },
      );
      return (rows ?? []).map((row) => row.document_id);
    },

    /**
     * Konverze, u kterých odeslání technicky selhalo. Chybějící souhlas ani
     * chybějící atribuce sem nepatří - to nejsou poruchy, a proto se tu
     * filtruje právě a jen na `failed`.
     */
    async countFailedDispatches(since: Date): Promise<number> {
      const rows = await request<{ document_id: number }[]>(
        "countFailedDispatches",
        `/conversion_events?updated_at=gte.${encodeURIComponent(since.toISOString())}` +
          "&is_test=is.false&or=(ga4_status.eq.failed,meta_status.eq.failed)" +
          "&select=document_id&limit=200",
        { method: "GET" },
      );
      return rows ? rows.length : 0;
    },

    /** Kolikrát už se tatáž porucha hlásila. Proti dennímu opakování. */
    async countRecentAlerts(signature: string, since: Date): Promise<number> {
      const rows = await request<{ id: string }[]>(
        "countRecentAlerts",
        `/webhook_deliveries?event=eq.alert&outcome=eq.sent` +
          `&detail=eq.${encodeURIComponent(signature)}` +
          `&received_at=gte.${encodeURIComponent(since.toISOString())}&select=id&limit=10`,
        { method: "GET" },
      );
      return rows ? rows.length : 0;
    },

    async logDelivery(entry: {
      event: string;
      document_id: number | null;
      outcome: string;
      detail?: string | null;
      correlation_id: string;
      query_digest?: string | null;
    }): Promise<void> {
      await request<unknown>("logDelivery", "/webhook_deliveries", {
        method: "POST",
        body: entry,
        prefer: "return=minimal",
      });
    },
  };
}
