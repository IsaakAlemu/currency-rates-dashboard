import { useState } from 'react';
import { ConverterCard } from './components/ConverterCard';
import { RateCardsRow } from './components/RateCardsRow';
import { TrendChartCard } from './components/TrendChartCard';
import { WatchlistCard } from './components/WatchlistCard';
import { useWatchlist } from './hooks/useWatchlist';
import type { CurrencyCode } from './services/frankfurter';

export function App() {
  const [fromCurrency, setFromCurrency] = useState<CurrencyCode>('USD');
  const [toCurrency, setToCurrency] = useState<CurrencyCode>('ETB');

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

  const handleSwapCurrencies = () => {
    setFromCurrency(toCurrency);
    setToCurrency(fromCurrency);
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
              Birr Rates
            </h1>
            <p className="text-xs text-[#94A3B8] sm:text-sm">
              Convert and track ETB, USD, EUR and GBP
            </p>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10">
        <RateCardsRow
          fromCurrency={fromCurrency}
          toCurrency={toCurrency}
          onSelectPair={handleSelectPair}
        />

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className="order-1 lg:order-2 lg:col-span-4">
            <ConverterCard
              fromCurrency={fromCurrency}
              toCurrency={toCurrency}
              onFromCurrencyChange={handleFromCurrencyChange}
              onToCurrencyChange={handleToCurrencyChange}
              onSwapCurrencies={handleSwapCurrencies}
              isPairSaved={isPairSaved(fromCurrency, toCurrency)}
              onToggleSavePair={() => togglePair(fromCurrency, toCurrency)}
              limitReachedMessage={limitReachedMessage}
            />
          </div>
          <div className="order-2 lg:order-1 lg:col-span-8">
            <TrendChartCard fromCurrency={fromCurrency} toCurrency={toCurrency} />
          </div>
        </div>

        <WatchlistCard
          savedPairs={savedPairs}
          fromCurrency={fromCurrency}
          toCurrency={toCurrency}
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
              className="text-[#94A3B8] underline decoration-[#334155] underline-offset-2 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1677FF] rounded-sm"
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
              className="text-[#94A3B8] underline decoration-[#334155] underline-offset-2 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1677FF] rounded-sm"
            >
              Crypto Portfolio Dashboards
            </a>
            &apos; by Quang Kiet (
            <a
              href="https://creativecommons.org/licenses/by/4.0/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#94A3B8] underline decoration-[#334155] underline-offset-2 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1677FF] rounded-sm"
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
