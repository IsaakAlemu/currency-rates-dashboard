import { useEffect, useMemo, useRef, useState } from 'react';
import { ConverterCard } from './components/ConverterCard';
import { RateCardsRow } from './components/RateCardsRow';
import { TrendChartCard } from './components/TrendChartCard';
import { WatchlistCard } from './components/WatchlistCard';
import { useCurrencies } from './hooks/useCurrencies';
import { useWatchlist } from './hooks/useWatchlist';
import {
  CHART_RANGES,
  sanitizeAmountInput,
  type ChartRange,
  type CurrencyCode,
} from './services/frankfurter';

const DEFAULT_FROM: CurrencyCode = 'USD';
const DEFAULT_TO: CurrencyCode = 'ETB';
const DEFAULT_AMOUNT = '100';
const DEFAULT_RANGE: ChartRange = '30D';

function parseInitialUrlState(): {
  from: CurrencyCode;
  to: CurrencyCode;
  amount: string;
  range: ChartRange;
} {
  try {
    const params = new URLSearchParams(window.location.search);

    const rawFrom = params.get('from')?.trim().toUpperCase() ?? '';
    const from = /^[A-Z]{2,5}$/.test(rawFrom) ? rawFrom : DEFAULT_FROM;

    const rawTo = params.get('to')?.trim().toUpperCase() ?? '';
    const to = /^[A-Z]{2,5}$/.test(rawTo) ? rawTo : DEFAULT_TO;

    const rawAmount = params.get('amount')?.trim() ?? '';
    const sanitized = sanitizeAmountInput(rawAmount);
    const parsedNum = Number.parseFloat(sanitized);
    const amount =
      sanitized !== '' && Number.isFinite(parsedNum) && parsedNum >= 0
        ? sanitized
        : DEFAULT_AMOUNT;

    const rawRange = params.get('range')?.trim().toUpperCase() ?? '';
    const range = (CHART_RANGES as readonly string[]).includes(rawRange)
      ? (rawRange as ChartRange)
      : DEFAULT_RANGE;

    return { from, to, amount, range };
  } catch {
    return {
      from: DEFAULT_FROM,
      to: DEFAULT_TO,
      amount: DEFAULT_AMOUNT,
      range: DEFAULT_RANGE,
    };
  }
}

function buildUrlWithState(
  from: CurrencyCode,
  to: CurrencyCode,
  amount: string,
  range: ChartRange,
): string {
  const url = new URL(window.location.href);
  url.searchParams.set('from', from);
  url.searchParams.set('to', to);
  url.searchParams.set('amount', amount === '' ? '0' : amount);
  url.searchParams.set('range', range);
  return `${url.pathname}${url.search}${url.hash}`;
}

export function App() {
  const [initial] = useState(parseInitialUrlState);
  const [fromCurrency, setFromCurrency] = useState<CurrencyCode>(initial.from);
  const [toCurrency, setToCurrency] = useState<CurrencyCode>(initial.to);
  const [amountInput, setAmountInput] = useState<string>(initial.amount);
  const [chartRange, setChartRange] = useState<ChartRange>(initial.range);

  const {
    currencies,
    isLoading: currenciesLoading,
    error: currenciesError,
    retry: retryCurrencies,
  } = useCurrencies();

  const {
    savedPairs,
    storageUnavailable,
    limitReachedMessage,
    isPairSaved,
    addPair,
    removePair,
    togglePair,
    clearLimitMessage,
  } = useWatchlist();

  // Validate currency codes against the loaded list during render
  const validCodes = useMemo(() => {
    if (currenciesLoading || currenciesError) return null;
    return new Set(currencies.map((c) => c.code));
  }, [currencies, currenciesLoading, currenciesError]);

  const effectiveFromCurrency =
    validCodes && !validCodes.has(fromCurrency) ? DEFAULT_FROM : fromCurrency;
  const effectiveToCurrency =
    validCodes && !validCodes.has(toCurrency) ? DEFAULT_TO : toCurrency;

  // Sync pair and range immediately via replaceState
  const debouncedAmountRef = useRef(amountInput);
  useEffect(() => {
    try {
      const nextUrl = buildUrlWithState(
        effectiveFromCurrency,
        effectiveToCurrency,
        debouncedAmountRef.current,
        chartRange,
      );
      window.history.replaceState(null, '', nextUrl);
    } catch {
      // Ignore history errors in restricted environments
    }
  }, [effectiveFromCurrency, effectiveToCurrency, chartRange]);

  // Debounce amount updates to URL
  useEffect(() => {
    const timer = window.setTimeout(() => {
      debouncedAmountRef.current = amountInput;
      try {
        const nextUrl = buildUrlWithState(
          effectiveFromCurrency,
          effectiveToCurrency,
          amountInput,
          chartRange,
        );
        window.history.replaceState(null, '', nextUrl);
      } catch {
        // Ignore history errors
      }
    }, 300);

    return () => window.clearTimeout(timer);
  }, [amountInput, effectiveFromCurrency, effectiveToCurrency, chartRange]);

  const handleSwapCurrencies = () => {
    setFromCurrency(effectiveToCurrency);
    setToCurrency(effectiveFromCurrency);
    clearLimitMessage();
  };

  const handleSelectPair = (from: CurrencyCode, to: CurrencyCode) => {
    setFromCurrency(from);
    setToCurrency(to);
    clearLimitMessage();
  };

  const handleFromCurrencyChange = (currency: CurrencyCode) => {
    setFromCurrency(currency);
    clearLimitMessage();
  };

  const handleToCurrencyChange = (currency: CurrencyCode) => {
    setToCurrency(currency);
    clearLimitMessage();
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#070B12] text-[#F8FAFC] antialiased selection:bg-[#1677FF]/30 selection:text-white">
      {/* Top Header */}
      <header className="border-b border-[#1A2230] bg-[#090D16]/80 backdrop-blur-sm">
        <div className="mx-auto flex w-full max-w-[1200px] items-center gap-3.5 px-4 py-4 sm:px-6 sm:py-5">
          <div
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#3B82F6] to-[#1677FF] shadow-[0_0_20px_rgba(22,119,255,0.35)]"
          >
            <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5 text-white">
              <path
                d="M7 7H17M17 7L14 4M17 7L14 10M17 17H7M7 17L10 14M7 17L10 20"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>

          <div className="min-w-0">
            <h1 className="text-lg font-bold tracking-tight text-white sm:text-xl">
              Currency Rates Dashboard
            </h1>
            <p className="text-xs text-[#94A3B8] sm:text-sm">
              Convert and track exchange rates, with ETB in focus
            </p>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10">
        <RateCardsRow
          fromCurrency={effectiveFromCurrency}
          toCurrency={effectiveToCurrency}
          onSelectPair={handleSelectPair}
        />

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className="order-1 lg:order-2 lg:col-span-4">
            <ConverterCard
              amountInput={amountInput}
              onAmountChange={setAmountInput}
              fromCurrency={effectiveFromCurrency}
              toCurrency={effectiveToCurrency}
              onFromCurrencyChange={handleFromCurrencyChange}
              onToCurrencyChange={handleToCurrencyChange}
              onSwapCurrencies={handleSwapCurrencies}
              currencies={currencies}
              currenciesLoading={currenciesLoading}
              currenciesError={currenciesError}
              onRetryCurrencies={retryCurrencies}
              isPairSaved={isPairSaved(effectiveFromCurrency, effectiveToCurrency)}
              onToggleSavePair={() =>
                togglePair(effectiveFromCurrency, effectiveToCurrency)
              }
              limitReachedMessage={limitReachedMessage}
            />
          </div>
          <div className="order-2 lg:order-1 lg:col-span-8">
            <TrendChartCard
              fromCurrency={effectiveFromCurrency}
              toCurrency={effectiveToCurrency}
              range={chartRange}
              onRangeChange={setChartRange}
            />
          </div>
        </div>

        <WatchlistCard
          savedPairs={savedPairs}
          fromCurrency={effectiveFromCurrency}
          toCurrency={effectiveToCurrency}
          storageUnavailable={storageUnavailable}
          limitReachedMessage={limitReachedMessage}
          isPairSaved={isPairSaved}
          onSelectPair={handleSelectPair}
          onSavePair={addPair}
          onRemovePair={removePair}
        />
      </main>

      {/* Footer */}
      <footer className="border-t border-[#1A2230] bg-[#070B12]">
        <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-2 px-4 py-6 text-xs leading-relaxed text-[#64748B] sm:px-6">
          <p>
            Rates provided by{' '}
            <a
              href="https://frankfurter.dev"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-sm text-[#94A3B8] underline decoration-[#334155] underline-offset-2 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1677FF] motion-reduce:transition-none"
            >
              Frankfurter
            </a>
          </p>
          <p>
            Design based on &apos;
            <a
              href="https://www.figma.com/community/file/1436420496189660959/crypto-portfolio-dashboards"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-sm text-[#94A3B8] underline decoration-[#334155] underline-offset-2 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1677FF] motion-reduce:transition-none"
            >
              Crypto Portfolio Dashboards
            </a>
            &apos; by Quang Kiet (
            <a
              href="https://creativecommons.org/licenses/by/4.0/"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-sm text-[#94A3B8] underline decoration-[#334155] underline-offset-2 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1677FF] motion-reduce:transition-none"
            >
              CC BY 4.0
            </a>
            ). Rebuilt in React, TypeScript, and Tailwind with changed content and live
            exchange-rate data.
          </p>
        </div>
      </footer>
    </div>
  );
}

export default App;
