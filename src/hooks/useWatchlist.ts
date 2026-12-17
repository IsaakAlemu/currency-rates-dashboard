import { useCallback, useState } from 'react';
import { CURRENCIES, type CurrencyCode } from '../services/frankfurter';

export interface CurrencyPair {
  base: CurrencyCode;
  quote: CurrencyCode;
}

export const WATCHLIST_MAX_ITEMS = 10;
const WATCHLIST_STORAGE_KEY = 'birr_rates_watchlist_v1';

function isValidCurrency(value: unknown): value is CurrencyCode {
  return typeof value === 'string' && (CURRENCIES as readonly string[]).includes(value);
}

export function isSamePair(a: CurrencyPair, b: CurrencyPair): boolean {
  return a.base === b.base && a.quote === b.quote;
}

export function pairKey(pair: CurrencyPair): string {
  return `${pair.base}_${pair.quote}`;
}

function loadWatchlistFromStorage(): { pairs: CurrencyPair[]; unavailable: boolean } {
  try {
    const raw = window.localStorage.getItem(WATCHLIST_STORAGE_KEY);
    if (!raw) return { pairs: [], unavailable: false };

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return { pairs: [], unavailable: false };

    const valid: CurrencyPair[] = [];
    const seen = new Set<string>();

    for (const item of parsed) {
      if (typeof item !== 'object' || item === null) continue;
      const record = item as Record<string, unknown>;
      if (!isValidCurrency(record.base) || !isValidCurrency(record.quote)) continue;
      if (record.base === record.quote) continue;

      const pair: CurrencyPair = { base: record.base, quote: record.quote };
      const key = pairKey(pair);
      if (seen.has(key)) continue;

      seen.add(key);
      valid.push(pair);
      if (valid.length >= WATCHLIST_MAX_ITEMS) break;
    }

    return { pairs: valid, unavailable: false };
  } catch {
    return { pairs: [], unavailable: true };
  }
}

function saveWatchlistToStorage(pairs: CurrencyPair[]): boolean {
  try {
    window.localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(pairs));
    return true;
  } catch {
    return false;
  }
}

export function useWatchlist() {
  const [initial] = useState(() => loadWatchlistFromStorage());
  const [savedPairs, setSavedPairs] = useState<CurrencyPair[]>(initial.pairs);
  const [storageUnavailable, setStorageUnavailable] = useState<boolean>(initial.unavailable);
  const [limitReachedMessage, setLimitReachedMessage] = useState<string | null>(null);

  const isPairSaved = useCallback(
    (base: CurrencyCode, quote: CurrencyCode) =>
      savedPairs.some((p) => p.base === base && p.quote === quote),
    [savedPairs],
  );

  const addPair = useCallback(
    (base: CurrencyCode, quote: CurrencyCode): boolean => {
      if (base === quote) return false;
      if (savedPairs.some((p) => p.base === base && p.quote === quote)) {
        setLimitReachedMessage(null);
        return true;
      }
      if (savedPairs.length >= WATCHLIST_MAX_ITEMS) {
        setLimitReachedMessage(
          `Watchlist limit of ${WATCHLIST_MAX_ITEMS} pairs reached. Remove one to save another.`,
        );
        return false;
      }

      const next = [...savedPairs, { base, quote }];
      setSavedPairs(next);
      setLimitReachedMessage(null);
      if (!saveWatchlistToStorage(next)) {
        setStorageUnavailable(true);
      }
      return true;
    },
    [savedPairs],
  );

  const removePair = useCallback(
    (base: CurrencyCode, quote: CurrencyCode) => {
      const next = savedPairs.filter((p) => !(p.base === base && p.quote === quote));
      setSavedPairs(next);
      setLimitReachedMessage(null);
      if (!saveWatchlistToStorage(next)) {
        setStorageUnavailable(true);
      }
    },
    [savedPairs],
  );

  const togglePair = useCallback(
    (base: CurrencyCode, quote: CurrencyCode) => {
      if (base === quote) return;
      if (isPairSaved(base, quote)) {
        removePair(base, quote);
      } else {
        addPair(base, quote);
      }
    },
    [isPairSaved, removePair, addPair],
  );

  const clearLimitMessage = useCallback(() => {
    setLimitReachedMessage(null);
  }, []);

  return {
    savedPairs,
    storageUnavailable,
    limitReachedMessage,
    isPairSaved,
    addPair,
    removePair,
    togglePair,
    clearLimitMessage,
  };
}
