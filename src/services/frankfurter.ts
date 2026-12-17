export const POPULAR_CURRENCY_CODES = ['USD', 'EUR', 'GBP', 'JPY'] as const;

export type CurrencyCode = string;

export interface CurrencyInfo {
  code: string;
  name: string;
  symbol?: string;
}

export const FALLBACK_CURRENCIES: readonly CurrencyInfo[] = [
  { code: 'USD', name: 'US Dollar', symbol: '$' },
  { code: 'EUR', name: 'Euro', symbol: '€' },
  { code: 'GBP', name: 'British Pound', symbol: '£' },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥' },
];

export interface BadgeStyle {
  badgeBg: string;
  badgeText: string;
}

const KNOWN_BADGE_STYLES: Record<string, BadgeStyle> = {
  USD: { badgeBg: 'bg-[#1677FF]', badgeText: 'text-white' },
  EUR: { badgeBg: 'bg-[#6366F1]', badgeText: 'text-white' },
  GBP: { badgeBg: 'bg-[#F59E0B]', badgeText: 'text-[#1E1B06]' },
  JPY: { badgeBg: 'bg-[#10B981]', badgeText: 'text-[#052E16]' },
};

const PALETTE_BADGE_STYLES: readonly BadgeStyle[] = [
  { badgeBg: 'bg-[#0EA5E9]', badgeText: 'text-[#082F49]' },
  { badgeBg: 'bg-[#14B8A6]', badgeText: 'text-[#042F2E]' },
  { badgeBg: 'bg-[#8B5CF6]', badgeText: 'text-white' },
  { badgeBg: 'bg-[#EC4899]', badgeText: 'text-white' },
  { badgeBg: 'bg-[#F97316]', badgeText: 'text-[#431407]' },
  { badgeBg: 'bg-[#06B6D4]', badgeText: 'text-[#083344]' },
  { badgeBg: 'bg-[#84CC16]', badgeText: 'text-[#1A2E05]' },
  { badgeBg: 'bg-[#3B82F6]', badgeText: 'text-white' },
];

export function getCurrencyBadgeStyle(code: string): BadgeStyle {
  const upper = code.toUpperCase();
  if (KNOWN_BADGE_STYLES[upper]) {
    return KNOWN_BADGE_STYLES[upper];
  }
  let hash = 0;
  for (let i = 0; i < upper.length; i++) {
    hash = (hash * 31 + upper.charCodeAt(i)) | 0;
  }
  const index = Math.abs(hash) % PALETTE_BADGE_STYLES.length;
  return PALETTE_BADGE_STYLES[index];
}

export class NoRateDataError extends Error {
  readonly isNoData = true;

  constructor(message = 'No rate data available for this pair') {
    super(message);
    this.name = 'NoRateDataError';
  }
}

export function isNoRateDataError(error: unknown): boolean {
  return error instanceof NoRateDataError;
}

export function sanitizeAmountInput(raw: string): string {
  const cleaned = raw.replace(/[^0-9.]/g, '');
  const dotIndex = cleaned.indexOf('.');
  if (dotIndex === -1) return cleaned;
  return cleaned.slice(0, dotIndex + 1) + cleaned.slice(dotIndex + 1).replace(/\./g, '');
}

export function formatExchangeRate(rate: number): string {
  if (rate === 1) return '1';
  const decimals = rate < 0.1 ? 5 : rate < 10 ? 4 : 2;
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(rate);
}

export function formatSignedRateChange(diff: number, referenceRate?: number): string {
  const sign = diff > 0 ? '+' : diff < 0 ? '-' : '';
  const abs = Math.abs(diff);
  const scale = referenceRate !== undefined ? Math.min(abs || referenceRate, referenceRate) : abs;
  const decimals = abs > 0 && abs < 0.001 ? 5 : scale < 10 ? 4 : 2;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(abs);
  return `${sign}${formatted}`;
}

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

interface CachedCurrencies {
  currencies: CurrencyInfo[];
  cachedAt: number;
}

const RATE_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
const CURRENCIES_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

const STORAGE_KEY_PREFIX = 'fx_rates_v1_';
const HISTORY_STORAGE_KEY_PREFIX = 'fx_rates_hist_v1_';
const CURRENCIES_STORAGE_KEY = 'fx_rates_currencies_v1';

const memoryCache = new Map<string, CachedRate>();
const historyMemoryCache = new Map<string, CachedHistory>();
const inFlightHistoryRequests = new Map<string, Promise<HistoricalRatePoint[]>>();

let currenciesMemoryCache: CachedCurrencies | null = null;
let inFlightCurrenciesRequest: Promise<CurrencyInfo[]> | null = null;

function isValidCurrencyInfoList(value: unknown): value is CurrencyInfo[] {
  if (!Array.isArray(value) || value.length === 0) return false;
  return value.every(
    (item) =>
      typeof item === 'object' &&
      item !== null &&
      typeof (item as Record<string, unknown>).code === 'string' &&
      typeof (item as Record<string, unknown>).name === 'string',
  );
}

function readCurrenciesFromLocalStorage(): CachedCurrencies | null {
  try {
    const raw = window.localStorage.getItem(CURRENCIES_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const record = parsed as Record<string, unknown>;
    if (typeof record.cachedAt !== 'number' || !Number.isFinite(record.cachedAt)) return null;
    if (!isValidCurrencyInfoList(record.currencies)) return null;
    if (Date.now() - record.cachedAt >= CURRENCIES_CACHE_TTL_MS) {
      window.localStorage.removeItem(CURRENCIES_STORAGE_KEY);
      return null;
    }
    return { currencies: record.currencies, cachedAt: record.cachedAt };
  } catch {
    return null;
  }
}

function writeCurrenciesToLocalStorage(entry: CachedCurrencies): void {
  try {
    window.localStorage.setItem(CURRENCIES_STORAGE_KEY, JSON.stringify(entry));
  } catch {
    // Ignore storage errors
  }
}

export async function fetchCurrencies(options?: {
  bypassCache?: boolean;
}): Promise<CurrencyInfo[]> {
  const now = Date.now();

  if (!options?.bypassCache) {
    if (
      currenciesMemoryCache &&
      now - currenciesMemoryCache.cachedAt < CURRENCIES_CACHE_TTL_MS
    ) {
      return currenciesMemoryCache.currencies;
    }

    const storageEntry = readCurrenciesFromLocalStorage();
    if (storageEntry) {
      currenciesMemoryCache = storageEntry;
      return storageEntry.currencies;
    }

    if (inFlightCurrenciesRequest) {
      return inFlightCurrenciesRequest;
    }
  }

  const requestPromise = (async () => {
    const response = await fetch('https://api.frankfurter.dev/v2/currencies');
    if (!response.ok) {
      throw new Error(`Unable to load currency list (HTTP ${response.status}).`);
    }

    const payload: unknown = await response.json();
    if (!Array.isArray(payload)) {
      throw new Error('Unexpected response format from currencies endpoint.');
    }

    const seen = new Set<string>();
    const parsed: CurrencyInfo[] = [];

    for (const item of payload) {
      if (typeof item !== 'object' || item === null) continue;
      const record = item as Record<string, unknown>;
      const rawCode = record.iso_code;
      const rawName = record.name;
      const rawType = record.type;
      const rawSymbol = record.symbol;

      if (typeof rawCode !== 'string' || typeof rawName !== 'string') continue;
      // Keep fiat currencies; ignore crypto/metals if type is provided
      if (typeof rawType === 'string' && rawType !== 'currency') continue;

      const code = rawCode.trim().toUpperCase();
      const name = rawName.trim();
      if (!/^[A-Z]{2,5}$/.test(code) || !name || seen.has(code)) continue;

      seen.add(code);
      parsed.push({
        code,
        name,
        symbol: typeof rawSymbol === 'string' ? rawSymbol : undefined,
      });
    }

    if (parsed.length === 0) {
      throw new Error('Currency list was empty.');
    }

    parsed.sort((a, b) => a.code.localeCompare(b.code));

    const entry: CachedCurrencies = { currencies: parsed, cachedAt: Date.now() };
    currenciesMemoryCache = entry;
    writeCurrenciesToLocalStorage(entry);
    return parsed;
  })();

  if (!options?.bypassCache) {
    inFlightCurrenciesRequest = requestPromise;
    requestPromise.finally(() => {
      inFlightCurrenciesRequest = null;
    });
  }

  return requestPromise;
}

function getPairKey(base: CurrencyCode, quote: CurrencyCode): string {
  return `${base}_${quote}`;
}

function isValidCachedRate(
  value: unknown,
  base: CurrencyCode,
  quote: CurrencyCode,
): value is CachedRate {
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
    if (Date.now() - parsed.cachedAt >= RATE_CACHE_TTL_MS) {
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
    if (memEntry && now - memEntry.cachedAt < RATE_CACHE_TTL_MS) {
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

  if (response.status === 404 || response.status === 422) {
    throw new NoRateDataError('No rate data available for this pair');
  }

  if (!response.ok) {
    throw new Error(`Unable to fetch exchange rate (HTTP ${response.status}).`);
  }

  const payload: unknown = await response.json();
  if (typeof payload !== 'object' || payload === null) {
    throw new NoRateDataError('No rate data available for this pair');
  }

  const record = payload as Record<string, unknown>;
  if (
    typeof record.rate !== 'number' ||
    !Number.isFinite(record.rate) ||
    record.rate <= 0 ||
    typeof record.date !== 'string'
  ) {
    throw new NoRateDataError('No rate data available for this pair');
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
    if (Date.now() - parsed.cachedAt >= RATE_CACHE_TTL_MS) {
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
    if (memEntry && now - memEntry.cachedAt < RATE_CACHE_TTL_MS) {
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

    if (response.status === 404 || response.status === 422) {
      throw new NoRateDataError('No rate data available for this pair');
    }

    if (!response.ok) {
      throw new Error(`Unable to fetch historical rates (HTTP ${response.status}).`);
    }

    const payload: unknown = await response.json();
    if (!Array.isArray(payload)) {
      throw new NoRateDataError('No rate data available for this pair');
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
      throw new NoRateDataError('No rate data available for this pair');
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
