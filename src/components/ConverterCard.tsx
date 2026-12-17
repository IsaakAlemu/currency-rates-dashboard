import { useEffect, useId, useState } from 'react';
import {
  fetchExchangeRate,
  isNoRateDataError,
  sanitizeAmountInput,
  type CurrencyCode,
  type CurrencyInfo,
  type ExchangeRateData,
} from '../services/frankfurter';
import { CurrencyCombobox } from './CurrencyCombobox';

function formatConvertedAmount(value: number): string {
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

function formatUnitRate(rate: number): string {
  if (rate === 1) return '1';
  const maxDigits = rate >= 1 ? 2 : 5;
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: maxDigits,
  }).format(rate);
}

interface ConverterCardProps {
  amountInput: string;
  onAmountChange: (value: string) => void;
  fromCurrency: CurrencyCode;
  toCurrency: CurrencyCode;
  onFromCurrencyChange: (currency: CurrencyCode) => void;
  onToCurrencyChange: (currency: CurrencyCode) => void;
  onSwapCurrencies: () => void;
  currencies: CurrencyInfo[];
  currenciesLoading: boolean;
  currenciesError: string | null;
  onRetryCurrencies: () => void;
  isPairSaved: boolean;
  onToggleSavePair: () => void;
  limitReachedMessage: string | null;
}

export function ConverterCard({
  amountInput,
  onAmountChange,
  fromCurrency,
  toCurrency,
  onFromCurrencyChange,
  onToCurrencyChange,
  onSwapCurrencies,
  currencies,
  currenciesLoading,
  currenciesError,
  onRetryCurrencies,
  isPairSaved,
  onToggleSavePair,
  limitReachedMessage,
}: ConverterCardProps) {
  const amountInputId = useId();
  const fromSelectId = useId();
  const toSelectId = useId();

  const [rateResult, setRateResult] = useState<{
    requestKey: string;
    data: ExchangeRateData | null;
    error: string | null;
    noData: boolean;
  } | null>(null);
  const [retryCount, setRetryCount] = useState<number>(0);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'unavailable'>('idle');

  const currentRequestKey = `${fromCurrency}_${toCurrency}_${retryCount}`;
  const isLoading = rateResult?.requestKey !== currentRequestKey;
  const rateData = !isLoading ? rateResult.data : null;
  const error = !isLoading ? rateResult.error : null;
  const hasNoData = !isLoading && Boolean(rateResult?.noData);

  useEffect(() => {
    const controller = new AbortController();
    const requestKey = `${fromCurrency}_${toCurrency}_${retryCount}`;

    fetchExchangeRate(fromCurrency, toCurrency, {
      signal: controller.signal,
      bypassCache: retryCount > 0,
    })
      .then((data) => {
        if (!controller.signal.aborted) {
          setRateResult({ requestKey, data, error: null, noData: false });
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (isNoRateDataError(err)) {
          setRateResult({
            requestKey,
            data: null,
            error: 'No rate data available for this pair',
            noData: true,
          });
          return;
        }
        const message =
          err instanceof Error && err.message
            ? err.message
            : 'Could not load the latest exchange rate.';
        setRateResult({ requestKey, data: null, error: message, noData: false });
      });

    return () => controller.abort();
  }, [fromCurrency, toCurrency, retryCount]);

  useEffect(() => {
    if (copyStatus === 'idle') return;
    const timer = window.setTimeout(() => setCopyStatus('idle'), 2600);
    return () => window.clearTimeout(timer);
  }, [copyStatus]);

  const parsedAmount = Number.parseFloat(amountInput);
  const numericAmount = Number.isFinite(parsedAmount) && parsedAmount >= 0 ? parsedAmount : 0;
  const convertedValue = rateData ? numericAmount * rateData.rate : null;

  const handleRetry = () => {
    setRetryCount((prev) => prev + 1);
  };

  const handleCopyLink = async () => {
    try {
      if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
        setCopyStatus('unavailable');
        return;
      }
      await navigator.clipboard.writeText(window.location.href);
      setCopyStatus('copied');
    } catch {
      setCopyStatus('unavailable');
    }
  };

  const saveDisabled = fromCurrency === toCurrency || hasNoData;

  return (
    <section
      aria-labelledby="converter-heading"
      className="mx-auto w-full max-w-[480px] rounded-2xl border border-[#1E2634] bg-[#0D121B] p-5 shadow-[0_20px_50px_rgba(0,0,0,0.45)] sm:p-6 lg:max-w-none"
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <h2 id="converter-heading" className="text-lg font-semibold tracking-tight text-white">
          Currency Converter
        </h2>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#222B3B] bg-[#141B26] px-2.5 py-1.5 text-xs font-semibold text-[#CBD5E1] transition-colors hover:border-[#334155] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1677FF] motion-reduce:transition-none"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              fill="none"
              className="h-3.5 w-3.5"
            >
              <path
                d="M8.5 11.5L11.5 8.5M7 13H5.5C3.84315 13 2.5 11.6569 2.5 10C2.5 8.34315 3.84315 7 5.5 7H7M13 7H14.5C16.1569 7 17.5 8.34315 17.5 10C17.5 11.6569 16.1569 13 14.5 13H13"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
            {copyStatus === 'copied' ? 'Link copied' : 'Copy link'}
          </button>

          <button
            type="button"
            onClick={onToggleSavePair}
            disabled={saveDisabled}
            aria-pressed={isPairSaved}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1677FF] disabled:cursor-not-allowed disabled:opacity-45 motion-reduce:transition-none ${
              isPairSaved
                ? 'border-[#1677FF]/60 bg-[#1677FF]/15 text-[#60A5FA] hover:bg-[#1677FF]/25'
                : 'border-[#222B3B] bg-[#141B26] text-[#CBD5E1] hover:border-[#334155] hover:text-white'
            }`}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              fill={isPairSaved ? 'currentColor' : 'none'}
              className="h-3.5 w-3.5"
            >
              <path
                d="M10 2.5L12.3175 7.195L17.5 7.9525L13.75 11.605L14.635 16.7675L10 14.3275L5.365 16.7675L6.25 11.605L2.5 7.9525L7.6825 7.195L10 2.5Z"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            {isPairSaved ? 'Saved' : 'Save pair'}
          </button>
        </div>
      </div>

      {copyStatus === 'unavailable' && (
        <p role="status" className="mb-3 text-xs text-amber-300">
          Clipboard is unavailable. Copy the URL directly from your browser&apos;s address bar.
        </p>
      )}

      <div className="relative flex flex-col gap-2">
        {/* You pay */}
        <div className="rounded-xl border border-[#222B3B] bg-[#161D2A] px-4 py-3.5 transition-colors focus-within:border-[#1677FF]/70 motion-reduce:transition-none">
          <div className="mb-2 flex items-center justify-between">
            <label htmlFor={amountInputId} className="text-xs font-medium text-[#94A3B8]">
              You pay
            </label>
          </div>
          <div className="flex items-center justify-between gap-3">
            <input
              id={amountInputId}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              aria-label="Amount to convert"
              value={amountInput}
              onChange={(e) => onAmountChange(sanitizeAmountInput(e.target.value))}
              placeholder="0"
              className="min-w-0 flex-1 bg-transparent text-[26px] font-bold leading-9 tracking-tight text-white placeholder-[#475569] tabular-nums focus:outline-none sm:text-[28px]"
            />
            <CurrencyCombobox
              id={fromSelectId}
              label="From currency"
              value={fromCurrency}
              currencies={currencies}
              isLoading={currenciesLoading}
              error={currenciesError}
              onRetry={onRetryCurrencies}
              onChange={onFromCurrencyChange}
            />
          </div>
        </div>

        {/* Swap button */}
        <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2">
          <button
            type="button"
            onClick={onSwapCurrencies}
            aria-label="Swap currencies"
            title="Swap currencies"
            className="pointer-events-auto flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[#2A3548] bg-[#0D121B] text-[#E2E8F0] shadow-md transition-all hover:border-[#1677FF] hover:bg-[#141C2B] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1677FF] active:scale-95 motion-reduce:transition-none"
          >
            <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4">
              <path
                d="M6.5 4V15.5M6.5 15.5L3.5 12.5M6.5 15.5L9.5 12.5M13.5 16V4.5M13.5 4.5L10.5 7.5M13.5 4.5L16.5 7.5"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>

        {/* You get */}
        <div className="rounded-xl border border-[#222B3B] bg-[#161D2A] px-4 py-3.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium text-[#94A3B8]">You get</span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <div aria-live="polite" className="flex min-h-[36px] min-w-0 flex-1 items-center">
              {isLoading ? (
                <div
                  aria-label="Loading converted amount"
                  className="h-7 w-36 animate-pulse rounded-lg bg-[#253044] motion-reduce:animate-none"
                />
              ) : convertedValue !== null ? (
                <output
                  htmlFor={`${amountInputId} ${fromSelectId} ${toSelectId}`}
                  className="truncate text-[26px] font-bold leading-9 tracking-tight text-white tabular-nums sm:text-[28px]"
                >
                  {formatConvertedAmount(convertedValue)}
                </output>
              ) : (
                <span className="text-[26px] font-bold leading-9 text-[#475569] sm:text-[28px]">
                  —
                </span>
              )}
            </div>
            <CurrencyCombobox
              id={toSelectId}
              label="To currency"
              value={toCurrency}
              currencies={currencies}
              isLoading={currenciesLoading}
              error={currenciesError}
              onRetry={onRetryCurrencies}
              onChange={onToCurrencyChange}
            />
          </div>
        </div>
      </div>

      {/* Rate line */}
      <div className="mt-3 flex min-h-[46px] items-center justify-between gap-2 rounded-xl border border-[#222B3B] bg-[#131924] px-4 py-3 text-xs sm:text-sm">
        {isLoading ? (
          <>
            <div className="h-4 w-36 animate-pulse rounded bg-[#232D3F] motion-reduce:animate-none" />
            <div className="h-4 w-24 animate-pulse rounded bg-[#232D3F] motion-reduce:animate-none" />
          </>
        ) : rateData ? (
          <>
            <span className="font-medium text-[#E2E8F0] tabular-nums">
              1 {rateData.base} = {formatUnitRate(rateData.rate)} {rateData.quote}
            </span>
            <span className="shrink-0 text-xs text-[#94A3B8] tabular-nums">
              {fromCurrency === toCurrency ? '1:1 rate' : `Date: ${rateData.date}`}
            </span>
          </>
        ) : (
          <span className="text-[#94A3B8]">
            {hasNoData ? 'No rate data available for this pair' : 'Exchange rate unavailable'}
          </span>
        )}
      </div>

      {/* No-data friendly message vs network error */}
      {hasNoData && !isLoading && (
        <div
          role="status"
          className="mt-3 rounded-xl border border-[#222B3B] bg-[#131924] p-3.5 text-xs text-[#94A3B8]"
        >
          No rate data available for this pair. Try another currency combination.
        </div>
      )}

      {error && !hasNoData && !isLoading && (
        <div
          role="alert"
          className="mt-3 flex flex-col gap-3 rounded-xl border border-red-500/25 bg-red-500/10 p-4 text-sm text-red-200 sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="leading-snug">{error}</p>
          <button
            type="button"
            onClick={handleRetry}
            className="shrink-0 cursor-pointer rounded-xl bg-[#1677FF] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1466DB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1677FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0D121B] motion-reduce:transition-none"
          >
            Try again
          </button>
        </div>
      )}

      {/* Limit reached message */}
      {limitReachedMessage && (
        <p role="status" className="mt-3 text-xs font-medium text-amber-300">
          {limitReachedMessage}
        </p>
      )}

      {/* Disclaimer */}
      <p className="mt-4 text-xs leading-relaxed text-[#64748B]">
        Mid-market reference rate from central banks and official sources, updated daily. Not a
        bank&apos;s buy or sell rate.
      </p>
    </section>
  );
}
