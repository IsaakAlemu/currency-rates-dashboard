export const CURRENCIES = ['ETB', 'USD', 'EUR', 'GBP'] as const;

export type CurrencyCode = (typeof CURRENCIES)[number];

export interface CurrencyMeta {
  code: CurrencyCode;
  name: string;
  badgeBg: string;
  badgeText: string;
}

export const CURRENCY_META: Record<CurrencyCode, CurrencyMeta> = {
  USD: {
    code: 'USD',
    name: 'US Dollar',
    badgeBg: 'bg-[#1677FF]',
    badgeText: 'text-white',
  },
  ETB: {
    code: 'ETB',
    name: 'Ethiopian Birr',
    badgeBg: 'bg-[#10B981]',
    badgeText: 'text-[#052E16]',
  },
  EUR: {
    code: 'EUR',
    name: 'Euro',
    badgeBg: 'bg-[#6366F1]',
    badgeText: 'text-white',
  },
  GBP: {
    code: 'GBP',
    name: 'British Pound',
    badgeBg: 'bg-[#F59E0B]',
    badgeText: 'text-[#1E1B06]',
  },
};

export interface ExchangeRateData {
  date: string;
  base: CurrencyCode;
  quote: CurrencyCode;
  rate: number;
}

export const CHART_RANGES = ['7D', '30D', '90D', '1Y'] as const;

export type ChartRange = (typeof CHART_RANGES)[number];

export interface HistoricalRatePoint {
  date: string;
  rate: number;
}

interface CachedRate {
  data: ExchangeRateData;
  cachedAt: number;
}

interface CachedHistory {
  points: HistoricalRatePoint[];
  cachedAt: number;
}

const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
const STORAGE_KEY_PREFIX = 'birr_rates_v1_';
const HISTORY_STORAGE_KEY_PREFIX = 'birr_rates_hist_v1_';
const memoryCache = new Map<string, CachedRate>();
const historyMemoryCache = new Map<string, CachedHistory>();
const inFlightHistoryRequests = new Map<string, Promise<HistoricalRatePoint[]>>();

function getPairKey(base: CurrencyCode, quote: CurrencyCode): string {
  return `${base}_${quote}`;
}

function isValidCachedRate(value: unknown, base: CurrencyCode, quote: CurrencyCode): value is CachedRate {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  if (typeof candidate.cachedAt !== 'number' || !Number.isFinite(candidate.cachedAt)) return false;
  if (typeof candidate.data !== 'object' || candidate.data === null) return false;

  const data = candidate.data as Record<string, unknown>;
  return (
    typeof data.date === 'string' &&
    data.base === base &&
    data.quote === quote &&
    typeof data.rate === 'number' &&
    Number.isFinite(data.rate) &&
    data.rate > 0
  );
}

function readFromLocalStorage(base: CurrencyCode, quote: CurrencyCode): CachedRate | null {
  try {
    const raw = window.localStorage.getItem(`${STORAGE_KEY_PREFIX}${getPairKey(base, quote)}`);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isValidCachedRate(parsed, base, quote)) return null;
    if (Date.now() - parsed.cachedAt >= CACHE_TTL_MS) {
      window.localStorage.removeItem(`${STORAGE_KEY_PREFIX}${getPairKey(base, quote)}`);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeToLocalStorage(base: CurrencyCode, quote: CurrencyCode, entry: CachedRate): void {
  try {
    window.localStorage.setItem(
      `${STORAGE_KEY_PREFIX}${getPairKey(base, quote)}`,
      JSON.stringify(entry),
    );
  } catch {
    // Ignore storage errors (unavailable, disabled, or quota exceeded)
  }
}

export async function fetchExchangeRate(
  base: CurrencyCode,
  quote: CurrencyCode,
  options?: { signal?: AbortSignal; bypassCache?: boolean },
): Promise<ExchangeRateData> {
  if (base === quote) {
    return {
      date: new Date().toISOString().slice(0, 10),
      base,
      quote,
      rate: 1,
    };
  }

  const key = getPairKey(base, quote);
  const now = Date.now();

  if (!options?.bypassCache) {
    const memEntry = memoryCache.get(key);
    if (memEntry && now - memEntry.cachedAt < CACHE_TTL_MS) {
      return memEntry.data;
    }

    const storageEntry = readFromLocalStorage(base, quote);
    if (storageEntry) {
      memoryCache.set(key, storageEntry);
      return storageEntry.data;
    }
  }

  const url = `https://api.frankfurter.dev/v2/rate/${base.toLowerCase()}/${quote.toLowerCase()}`;
  const response = await fetch(url, { signal: options?.signal });

  if (!response.ok) {
    throw new Error(`Unable to fetch exchange rate (HTTP ${response.status}).`);
  }

  const payload: unknown = await response.json();
  if (typeof payload !== 'object' || payload === null) {
    throw new Error('Received an unexpected response from the exchange-rate service.');
  }

  const record = payload as Record<string, unknown>;
  if (
    typeof record.rate !== 'number' ||
    !Number.isFinite(record.rate) ||
    record.rate <= 0 ||
    typeof record.date !== 'string'
  ) {
    throw new Error('Exchange-rate data was incomplete or invalid.');
  }

  const data: ExchangeRateData = {
    date: record.date,
    base,
    quote,
    rate: record.rate,
  };

  const entry: CachedRate = { data, cachedAt: Date.now() };
  memoryCache.set(key, entry);
  writeToLocalStorage(base, quote, entry);

  return data;
}

const RANGE_DAYS: Record<ChartRange, number> = {
  '7D': 7,
  '30D': 30,
  '90D': 90,
  '1Y': 365,
};

function formatIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getDateRangeForChart(range: ChartRange): { from: string; to: string } {
  const end = new Date();
  const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - RANGE_DAYS[range]);
  return {
    from: formatIsoDate(start),
    to: formatIsoDate(end),
  };
}

function isValidCachedHistory(value: unknown): value is CachedHistory {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  if (typeof candidate.cachedAt !== 'number' || !Number.isFinite(candidate.cachedAt)) return false;
  if (!Array.isArray(candidate.points)) return false;

  return candidate.points.every(
    (item) =>
      typeof item === 'object' &&
      item !== null &&
      typeof (item as Record<string, unknown>).date === 'string' &&
      typeof (item as Record<string, unknown>).rate === 'number' &&
      Number.isFinite((item as Record<string, unknown>).rate) &&
      ((item as Record<string, unknown>).rate as number) > 0,
  );
}

function readHistoryFromLocalStorage(key: string): CachedHistory | null {
  try {
    const raw = window.localStorage.getItem(`${HISTORY_STORAGE_KEY_PREFIX}${key}`);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isValidCachedHistory(parsed)) return null;
    if (Date.now() - parsed.cachedAt >= CACHE_TTL_MS) {
      window.localStorage.removeItem(`${HISTORY_STORAGE_KEY_PREFIX}${key}`);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeHistoryToLocalStorage(key: string, entry: CachedHistory): void {
  try {
    window.localStorage.setItem(`${HISTORY_STORAGE_KEY_PREFIX}${key}`, JSON.stringify(entry));
  } catch {
    // Ignore storage errors (unavailable, disabled, or quota exceeded)
  }
}

export async function fetchHistoricalRates(
  base: CurrencyCode,
  quote: CurrencyCode,
  range: ChartRange,
  options?: { signal?: AbortSignal; bypassCache?: boolean },
): Promise<HistoricalRatePoint[]> {
  if (base === quote) {
    return [];
  }

  const cacheKey = `${base}_${quote}_${range}`;
  const now = Date.now();

  if (!options?.bypassCache) {
    const memEntry = historyMemoryCache.get(cacheKey);
    if (memEntry && now - memEntry.cachedAt < CACHE_TTL_MS) {
      return memEntry.points;
    }

    const storageEntry = readHistoryFromLocalStorage(cacheKey);
    if (storageEntry) {
      historyMemoryCache.set(cacheKey, storageEntry);
      return storageEntry.points;
    }

    const existingInFlight = inFlightHistoryRequests.get(cacheKey);
    if (existingInFlight) {
      return existingInFlight;
    }
  }

  const { from, to } = getDateRangeForChart(range);
  const url = `https://api.frankfurter.dev/v2/rates?from=${from}&to=${to}&base=${base.toLowerCase()}&quotes=${quote.toLowerCase()}`;

  const requestPromise = (async () => {
    const response = await fetch(url, {
      signal: options?.bypassCache ? options.signal : undefined,
    });

    if (!response.ok) {
      throw new Error(`Unable to fetch historical rates (HTTP ${response.status}).`);
    }

    const payload: unknown = await response.json();
    if (!Array.isArray(payload)) {
      throw new Error('Received an unexpected response from the historical rates service.');
    }

    const points: HistoricalRatePoint[] = payload
      .filter(
        (item): item is { date: string; rate: number } =>
          typeof item === 'object' &&
          item !== null &&
          typeof (item as Record<string, unknown>).date === 'string' &&
          typeof (item as Record<string, unknown>).rate === 'number' &&
          Number.isFinite((item as Record<string, unknown>).rate) &&
          ((item as Record<string, unknown>).rate as number) > 0,
      )
      .map((item) => ({ date: item.date, rate: item.rate }))
      .sort((a, b) => a.date.localeCompare(b.date));

    if (points.length === 0) {
      throw new Error('No historical rate data was available for this range.');
    }

    const entry: CachedHistory = { points, cachedAt: Date.now() };
    historyMemoryCache.set(cacheKey, entry);
    writeHistoryToLocalStorage(cacheKey, entry);

    return points;
  })();

  if (!options?.bypassCache) {
    inFlightHistoryRequests.set(cacheKey, requestPromise);
    requestPromise.finally(() => {
      inFlightHistoryRequests.delete(cacheKey);
    });
  }

  return requestPromise;
}
