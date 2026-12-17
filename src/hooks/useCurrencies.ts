import { useCallback, useEffect, useState } from 'react';
import {
  FALLBACK_CURRENCIES,
  fetchCurrencies,
  type CurrencyInfo,
} from '../services/frankfurter';

export function useCurrencies() {
  const [currencies, setCurrencies] = useState<CurrencyInfo[]>([...FALLBACK_CURRENCIES]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState<number>(0);

  useEffect(() => {
    let cancelled = false;

    fetchCurrencies({ bypassCache: retryCount > 0 })
      .then((list) => {
        if (!cancelled) {
          setCurrencies(list);
          setError(null);
          setIsLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          const message =
            err instanceof Error && err.message
              ? err.message
              : 'Could not load full currency list.';
          setCurrencies([...FALLBACK_CURRENCIES]);
          setError(message);
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [retryCount]);

  const retry = useCallback(() => {
    setIsLoading(true);
    setError(null);
    setRetryCount((c) => c + 1);
  }, []);

  return {
    currencies,
    isLoading,
    error,
    retry,
  };
}
