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

interface CachedRate {
  data: ExchangeRateData;
  cachedAt: number;
}

const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
const STORAGE_KEY_PREFIX = 'birr_rates_v1_';
const memoryCache = new Map<string, CachedRate>();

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
