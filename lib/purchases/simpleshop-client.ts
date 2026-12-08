import type { PurchaseConfig } from "@/lib/purchases/config";

/**
 * Čtecí klient API SimpleShopu (v2). Jediné, co odsud jde ven, jsou GETy -
 * nic v SimpleShopu nemění ani nevytváří.
 *
 * AUTENTIZACE
 * -----------
 * Basic auth, kde login je e-mail účtu a heslo je API klíč (viz
 * https://podpora.redbit.cz/navod/api-ve-vyfakturuj-cz-a-simpleshopu/).
 * Hlavička Authorization se nikdy nikam neloguje.
 *
 * FAIL-CLOSED PARSOVÁNÍ
 * ---------------------
 * `parseSimpleShopDocument` vrací null, jakmile něco nemá očekávaný tvar.
 * Neznámá odpověď není "doklad, u kterého si nejsme jistí" - je to doklad,
 * který neexistuje, a tím pádem platba, která se nestala.
 */

const REQUEST_TIMEOUT_MS = 10_000;

export class SimpleShopApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "SimpleShopApiError";
    this.status = status;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

type ApiOptions = { accept?: "json" | "text" };

async function callSimpleShopApi(
  path: string,
  config: PurchaseConfig["simpleShop"],
  options: ApiOptions = {},
): Promise<unknown> {
  const base = config.apiBaseUrl.replace(/\/+$/, "");
  const authHeader = `Basic ${Buffer.from(`${config.apiLogin}:${config.apiKey}`).toString("base64")}`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${base}${path}`, {
      method: "GET",
      headers: {
        Authorization: authHeader,
        Accept: options.accept === "text" ? "text/plain, */*" : "application/json",
      },
      signal: controller.signal,
      cache: "no-store",
    });

    if (!response.ok) {
      throw new SimpleShopApiError(`SimpleShop API responded with HTTP ${response.status}`, response.status);
    }

    if (options.accept === "text") {
      return await response.text();
    }

    try {
      return await response.json();
    } catch {
      throw new SimpleShopApiError("SimpleShop API returned a non-JSON response", response.status);
    }
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * UUID objednávky, vytažené z `url_simpleshop_order_status`.
 *
 * PROČ TAHLE OKLIKA
 * -----------------
 * Při vytvoření objednávky pošle formulář SimpleShopu do stránky zprávu
 * `SimpleShop-purchase`, a v ní je `transaction_id` - jejich UUID
 * objednávky. Je to jediná věc, kterou prohlížeč kupující o objednávce ví
 * dřív, než odejde na platební bránu. Doklad má ale jiné číslo a API
 * SimpleShopu UUID v žádném vlastním poli nevydává: `order_number` je u
 * všech našich dokladů prázdné a v exportu Kdo koupil takový sloupec
 * není. Jediné místo, kde se UUID v odpovědi objeví, je adresa veřejné
 * stránky se stavem objednávky.
 *
 * BERE SE JEN UUID, NIKDY CELÁ ADRESA
 * -----------------------------------
 * Ta adresa je veřejný odkaz na stav cizí objednávky - nikam se neukládá
 * ani neloguje. Z odpovědi se vybere jen to, co potřebujeme na porovnání
 * se zprávou z prohlížeče, a zbytek se zahodí.
 */
const ORDER_UUID_PATTERN = /[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/;
const ORDER_UUID_EXACT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function parseOrderUuid(document: Record<string, unknown>): string | null {
  // Přímá hodnota má přednost: je to celé UUID, ne kus adresy.
  const direct = document.X_vfjcssoid;
  if (typeof direct === "string") {
    const trimmed = direct.trim().toLowerCase();
    if (ORDER_UUID_EXACT.test(trimmed)) return trimmed;
  }

  // Záloha pro případ, že by pole zmizelo: adresa stránky se stavem
  // objednávky. Bere se z ní jen UUID, zbytek se zahodí.
  const url = document.url_simpleshop_order_status;
  if (typeof url === "string") {
    const match = ORDER_UUID_PATTERN.exec(url);
    if (match) return match[0].toLowerCase();
  }

  return null;
}

/** API posílá "0000-00-00" místo prázdného data. */
function normalizeApiDate(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.startsWith("0000-00-00")) return null;
  return trimmed;
}

export type SimpleShopDocument = {
  id: number;
  number: string;
  type: number;
  flags: number;
  storno: boolean;
  total: number;
  currency: string;
  datePaid: string | null;
  dateCreated: string | null;
  orderNumber: string | null;
  testMode: boolean;
  mailTo: readonly string[];
  /**
   * UUID objednávky, pokud ho doklad prozradí. `null` znamená "nevíme" -
   * nikdy ne "nepatří k žádné objednávce".
   */
  orderUuid: string | null;
};

export function parseSimpleShopDocument(value: unknown): SimpleShopDocument | null {
  if (!isRecord(value)) return null;

  const id = Number(value.id);
  const type = Number(value.type);
  const flags = Number(value.flags);
  const total = Number(value.total);

  if (![id, type, flags, total].every(Number.isFinite)) return null;
  if (typeof value.number !== "string" || typeof value.currency !== "string") return null;
  if (typeof value.storno !== "boolean") return null;

  const mailTo = Array.isArray(value.mail_to)
    ? value.mail_to.filter((entry): entry is string => typeof entry === "string" && entry.includes("@"))
    : [];

  return {
    id,
    number: value.number,
    type,
    flags,
    storno: value.storno,
    total,
    currency: value.currency.toUpperCase(),
    datePaid: normalizeApiDate(value.date_paid),
    dateCreated: normalizeApiDate(value.date_created),
    orderNumber: typeof value.order_number === "string" && value.order_number.trim() ? value.order_number.trim() : null,
    // Chybějící pole bereme jako "testovací", ne jako "ostré": kdyby API
    // tvar změnilo, radši testovací objednávka neodešle nic, než aby
    // ostrou statistiku znečistila objednávka, o které nic nevíme.
    testMode: typeof value.test_mode === "boolean" ? value.test_mode : true,
    mailTo,
    orderUuid: parseOrderUuid(value),
  };
}

/**
 * DOČASNÉ. Nezpracovaná odpověď API pro jeden doklad, aby se dalo zjistit,
 * jestli se UUID objednávky v odpovědi vůbec někde vyskytuje. Používá to
 * jen app/api/diagnostics/order-uuid a zmizí to spolu s ní.
 */
export async function fetchSimpleShopDocumentRaw(
  documentId: string,
  config: PurchaseConfig["simpleShop"],
): Promise<unknown> {
  try {
    return await callSimpleShopApi(`/invoice/${encodeURIComponent(documentId)}/`, config);
  } catch (error) {
    if (error instanceof SimpleShopApiError && error.status === 404) return null;
    throw error;
  }
}

/** `null` znamená "takový doklad neexistuje" (HTTP 404), ne "nevíme". */
export async function fetchSimpleShopDocument(
  documentId: string,
  config: PurchaseConfig["simpleShop"],
): Promise<SimpleShopDocument | null> {
  try {
    const payload = await callSimpleShopApi(`/invoice/${encodeURIComponent(documentId)}/`, config);
    return parseSimpleShopDocument(payload);
  } catch (error) {
    if (error instanceof SimpleShopApiError && error.status === 404) return null;
    throw error;
  }
}

/**
 * Export "Kdo koupil" pro jeden produkt. Je to jediný způsob, jak se přes
 * API zeptat "patří tenhle doklad opravdu k tomuhle produktu a je
 * uhrazený?" - detail dokladu položky zná jen jako text.
 */
export async function fetchSimpleShopWhoBoughtCsv(
  externalProductId: string,
  config: PurchaseConfig["simpleShop"],
): Promise<string | null> {
  const payload = await callSimpleShopApi(
    `/export/who-bought/product/${encodeURIComponent(externalProductId)}/?strict=0`,
    config,
  );

  if (typeof payload === "string") return payload;
  if (isRecord(payload) && typeof payload.csv === "string") return payload.csv;
  return null;
}

/** Jeden řádek CSV; hodnoty v uvozovkách smí obsahovat středník. */
export function parseCsvLine(line: string, separator = ";"): string[] {
  const values: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];

    if (char === '"') {
      if (inQuotes && line[index + 1] === '"') {
        current += '"';
        index += 1;
        continue;
      }
      inQuotes = !inQuotes;
      continue;
    }

    if (char === separator && !inQuotes) {
      values.push(current);
      current = "";
      continue;
    }

    current += char;
  }

  values.push(current);
  return values.map((value) => value.trim());
}

export type WhoBoughtRow = {
  documentId: string;
  documentNumber: string;
  status: string;
  email: string;
  totalPurchasePrice: string;
  currency: string;
  paidAt: string;
};

/**
 * Sloupce se hledají podle českých názvů v hlavičce, nikoliv podle pořadí:
 * export za pevné sloupce dopisuje vlastní políčka z prodejního formuláře,
 * takže indexy nejsou stabilní (viz
 * https://podpora.redbit.cz/navod/vlastni-policka-v-prodejnim-formulari/).
 */
export function parseWhoBoughtCsv(csv: string): WhoBoughtRow[] {
  const lines = csv.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length < 2) return [];

  const header = parseCsvLine(lines[0]).map((name) => name.toLowerCase());
  const columnOf = (name: string) => header.indexOf(name.toLowerCase());

  const idIndex = columnOf("ID dokladu");
  const numberIndex = columnOf("Číslo dokladu");
  const statusIndex = columnOf("Stav");
  const emailIndex = columnOf("E-mail");
  const totalIndex = columnOf("Celková cena nákupu");
  const currencyIndex = columnOf("Měna");
  const paidIndex = columnOf("Uhrazeno");

  if (idIndex < 0 || statusIndex < 0) return [];

  const rows: WhoBoughtRow[] = [];

  for (const line of lines.slice(1)) {
    const values = parseCsvLine(line);
    const documentId = values[idIndex] ?? "";
    if (!documentId) continue;

    rows.push({
      documentId,
      documentNumber: numberIndex >= 0 ? (values[numberIndex] ?? "") : "",
      status: values[statusIndex] ?? "",
      email: emailIndex >= 0 ? (values[emailIndex] ?? "") : "",
      totalPurchasePrice: totalIndex >= 0 ? (values[totalIndex] ?? "") : "",
      currency: currencyIndex >= 0 ? (values[currencyIndex] ?? "") : "",
      paidAt: paidIndex >= 0 ? (values[paidIndex] ?? "") : "",
    });
  }

  return rows;
}
