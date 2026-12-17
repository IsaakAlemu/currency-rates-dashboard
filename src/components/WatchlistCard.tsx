import { useEffect, useRef, useState } from 'react';
import { pairKey, type CurrencyPair } from '../hooks/useWatchlist';
import {
  fetchHistoricalRates,
  getCurrencyBadgeStyle,
  isNoRateDataError,
  type CurrencyCode,
  type HistoricalRatePoint,
} from '../services/frankfurter';

type WatchlistTab = 'watchlist' | 'popular';
type SortColumn = 'pair' | 'rate' | 'change';
type SortDirection = 'asc' | 'desc';

const POPULAR_PAIRS: readonly CurrencyPair[] = [
  { base: 'USD', quote: 'ETB' },
  { base: 'EUR', quote: 'ETB' },
  { base: 'GBP', quote: 'ETB' },
  { base: 'USD', quote: 'EUR' },
  { base: 'GBP', quote: 'USD' },
  { base: 'EUR', quote: 'GBP' },
];

interface RowFetchState {
  status: 'loading' | 'success' | 'error' | 'no-data';
  points: HistoricalRatePoint[];
  error: string | null;
}

interface WatchlistCardProps {
  savedPairs: CurrencyPair[];
  fromCurrency: CurrencyCode;
  toCurrency: CurrencyCode;
  storageUnavailable: boolean;
  limitReachedMessage: string | null;
  isPairSaved: (base: CurrencyCode, quote: CurrencyCode) => boolean;
  onSelectPair: (base: CurrencyCode, quote: CurrencyCode) => void;
  onSavePair: (base: CurrencyCode, quote: CurrencyCode) => void;
  onRemovePair: (base: CurrencyCode, quote: CurrencyCode) => void;
}

function formatTableRate(rate: number): string {
  const maxDigits = rate >= 1 ? 2 : 4;
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: maxDigits,
  }).format(rate);
}

function formatSignedAbs(diff: number): string {
  const sign = diff > 0 ? '+' : diff < 0 ? '-' : '';
  const abs = Math.abs(diff);
  const maxDigits = abs >= 1 ? 2 : 4;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: maxDigits,
  }).format(abs);
  return `${sign}${formatted}`;
}

function RowSparkline({
  points,
  isUp,
  isDown,
}: {
  points: HistoricalRatePoint[];
  isUp: boolean;
  isDown: boolean;
}) {
  if (points.length < 2) return null;

  const width = 88;
  const height = 28;
  const pad = 3;

  let min = points[0].rate;
  let max = points[0].rate;
  for (const pt of points) {
    if (pt.rate < min) min = pt.rate;
    if (pt.rate > max) max = pt.rate;
  }
  const span = max - min || 1;

  const path = points
    .map((pt, idx) => {
      const x = pad + (idx / (points.length - 1)) * (width - pad * 2);
      const y = pad + ((max - pt.rate) / span) * (height - pad * 2);
      return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  const stroke = isUp ? '#34D399' : isDown ? '#F87171' : '#3B82F6';

  return (
    <svg
      aria-hidden="true"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="shrink-0 overflow-visible"
    >
      <path
        d={path}
        fill="none"
        stroke={stroke}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function SortIcon({ active, direction }: { active: boolean; direction: SortDirection }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      fill="none"
      className={`h-3.5 w-3.5 transition-colors motion-reduce:transition-none ${
        active ? 'text-[#3B82F6]' : 'text-[#64748B]'
      }`}
    >
      <path
        d="M5.5 6.5L8 4L10.5 6.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={active && direction === 'desc' ? 0.35 : 1}
      />
      <path
        d="M5.5 9.5L8 12L10.5 9.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={active && direction === 'asc' ? 0.35 : 1}
      />
    </svg>
  );
}

function PairBadges({ base, quote }: { base: CurrencyCode; quote: CurrencyCode }) {
  const baseBadge = getCurrencyBadgeStyle(base);
  const quoteBadge = getCurrencyBadgeStyle(quote);
  return (
    <span className="flex shrink-0 items-center" aria-hidden="true">
      <span
        className={`flex h-6 w-6 items-center justify-center rounded-full text-[9px] font-bold ${baseBadge.badgeBg} ${baseBadge.badgeText}`}
      >
        {base.slice(0, 3)}
      </span>
      <span
        className={`-ml-1.5 flex h-6 w-6 items-center justify-center rounded-full text-[9px] font-bold ring-2 ring-[#0D121B] ${quoteBadge.badgeBg} ${quoteBadge.badgeText}`}
      >
        {quote.slice(0, 3)}
      </span>
    </span>
  );
}

export function WatchlistCard({
  savedPairs,
  fromCurrency,
  toCurrency,
  storageUnavailable,
  limitReachedMessage,
  isPairSaved,
  onSelectPair,
  onSavePair,
  onRemovePair,
}: WatchlistCardProps) {
  const [activeTab, setActiveTab] = useState<WatchlistTab>('watchlist');
  const [sortColumn, setSortColumn] = useState<SortColumn | null>(null);
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [rowStates, setRowStates] = useState<Record<string, RowFetchState>>({});
  const [retryTriggers, setRetryTriggers] = useState<Record<string, number>>({});

  const watchlistTabRef = useRef<HTMLButtonElement | null>(null);
  const popularTabRef = useRef<HTMLButtonElement | null>(null);

  const displayedPairs = activeTab === 'watchlist' ? savedPairs : POPULAR_PAIRS;

  useEffect(() => {
    const controller = new AbortController();

    for (const pair of displayedPairs) {
      const key = pairKey(pair);
      const retryNum = retryTriggers[key] ?? 0;
      const existing = rowStates[key];

      if (existing && existing.status === 'success' && retryNum === 0) {
        continue;
      }

      fetchHistoricalRates(pair.base, pair.quote, '30D', {
        signal: controller.signal,
        bypassCache: retryNum > 0,
      })
        .then((points) => {
          if (controller.signal.aborted) return;
          setRowStates((prev) => ({
            ...prev,
            [key]: { status: 'success', points, error: null },
          }));
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted) return;
          if (isNoRateDataError(err)) {
            setRowStates((prev) => ({
              ...prev,
              [key]: {
                status: 'no-data',
                points: [],
                error: 'No rate data available for this pair',
              },
            }));
            return;
          }
          const message =
            err instanceof Error && err.message ? err.message : 'Unable to load rate.';
          setRowStates((prev) => ({
            ...prev,
            [key]: { status: 'error', points: [], error: message },
          }));
        });
    }

    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [displayedPairs, retryTriggers]);

  const handleRetryRow = (pair: CurrencyPair) => {
    const key = pairKey(pair);
    setRowStates((prev) => ({
      ...prev,
      [key]: { status: 'loading', points: [], error: null },
    }));
    setRetryTriggers((prev) => ({
      ...prev,
      [key]: (prev[key] ?? 0) + 1,
    }));
  };

  const handleSort = (column: SortColumn) => {
    if (sortColumn === column) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortColumn(column);
      setSortDirection('asc');
    }
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const nextTab: WatchlistTab = activeTab === 'watchlist' ? 'popular' : 'watchlist';
      setActiveTab(nextTab);
      if (nextTab === 'watchlist') {
        watchlistTabRef.current?.focus();
      } else {
        popularTabRef.current?.focus();
      }
    }
  };

  const getPairMetrics = (pair: CurrencyPair) => {
    const state = rowStates[pairKey(pair)];
    if (!state || state.status !== 'success' || state.points.length === 0) {
      return null;
    }
    const start = state.points[0].rate;
    const end = state.points[state.points.length - 1].rate;
    const diff = end - start;
    const pct = start !== 0 ? (diff / start) * 100 : 0;
    return {
      points: state.points,
      latestRate: end,
      absChange: diff,
      pctChange: pct,
    };
  };

  const sortedPairs = [...displayedPairs].sort((a, b) => {
    if (!sortColumn) return 0;
    const dir = sortDirection === 'asc' ? 1 : -1;

    if (sortColumn === 'pair') {
      const labelA = `${a.base} to ${a.quote}`;
      const labelB = `${b.base} to ${b.quote}`;
      return labelA.localeCompare(labelB) * dir;
    }

    const metricsA = getPairMetrics(a);
    const metricsB = getPairMetrics(b);
    if (!metricsA && !metricsB) return 0;
    if (!metricsA) return 1;
    if (!metricsB) return -1;

    if (sortColumn === 'rate') {
      return (metricsA.latestRate - metricsB.latestRate) * dir;
    }
    return (metricsA.pctChange - metricsB.pctChange) * dir;
  });

  return (
    <section
      aria-labelledby="watchlist-heading"
      className="w-full rounded-2xl border border-[#1E2634] bg-[#0D121B] p-5 shadow-[0_20px_50px_rgba(0,0,0,0.45)] sm:p-6"
    >
      {/* Card Header + Tabs */}
      <div className="flex flex-col gap-3 border-b border-[#1A2230] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="watchlist-heading" className="text-lg font-semibold tracking-tight text-white">
            Market
          </h2>
          {storageUnavailable && (
            <p className="mt-1 text-xs text-amber-300">
              Browser storage is unavailable; saved pairs will only last for this session.
            </p>
          )}
          {limitReachedMessage && activeTab === 'popular' && (
            <p role="status" className="mt-1 text-xs text-amber-300">
              {limitReachedMessage}
            </p>
          )}
        </div>

        <div
          role="tablist"
          aria-label="Pair lists"
          className="inline-flex self-start rounded-xl border border-[#1E2634] bg-[#090D16] p-1"
        >
          <button
            ref={watchlistTabRef}
            id="tab-watchlist"
            role="tab"
            type="button"
            aria-selected={activeTab === 'watchlist'}
            aria-controls="panel-pairs"
            tabIndex={activeTab === 'watchlist' ? 0 : -1}
            onClick={() => setActiveTab('watchlist')}
            onKeyDown={handleTabKeyDown}
            className={`cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1677FF] motion-reduce:transition-none ${
              activeTab === 'watchlist'
                ? 'bg-[#1E2636] text-white shadow-sm'
                : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            Watchlist ({savedPairs.length})
          </button>
          <button
            ref={popularTabRef}
            id="tab-popular"
            role="tab"
            type="button"
            aria-selected={activeTab === 'popular'}
            aria-controls="panel-pairs"
            tabIndex={activeTab === 'popular' ? 0 : -1}
            onClick={() => setActiveTab('popular')}
            onKeyDown={handleTabKeyDown}
            className={`cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1677FF] motion-reduce:transition-none ${
              activeTab === 'popular'
                ? 'bg-[#1E2636] text-white shadow-sm'
                : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            Popular
          </button>
        </div>
      </div>

      {/* Tab Panel */}
      <div
        id="panel-pairs"
        role="tabpanel"
        aria-labelledby={activeTab === 'watchlist' ? 'tab-watchlist' : 'tab-popular'}
        className="mt-4"
      >
        {sortedPairs.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-[#222B3B] bg-[#090D16]/60 px-4 py-10 text-center">
            <p className="text-sm text-[#94A3B8]">
              No saved pairs yet. Use Save pair in the converter.
            </p>
            <button
              type="button"
              onClick={() => setActiveTab('popular')}
              className="cursor-pointer rounded-xl bg-[#1677FF] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1466DB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1677FF] motion-reduce:transition-none"
            >
              Browse Popular
            </button>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#1A2230] text-xs font-medium text-[#94A3B8]">
                    <th
                      scope="col"
                      aria-sort={
                        sortColumn === 'pair'
                          ? sortDirection === 'asc'
                            ? 'ascending'
                            : 'descending'
                          : 'none'
                      }
                      className="pb-3 pr-4"
                    >
                      <button
                        type="button"
                        onClick={() => handleSort('pair')}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-sm font-medium text-[#94A3B8] transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1677FF] motion-reduce:transition-none"
                      >
                        Pair
                        <SortIcon active={sortColumn === 'pair'} direction={sortDirection} />
                      </button>
                    </th>
                    <th
                      scope="col"
                      aria-sort={
                        sortColumn === 'rate'
                          ? sortDirection === 'asc'
                            ? 'ascending'
                            : 'descending'
                          : 'none'
                      }
                      className="pb-3 pr-4"
                    >
                      <button
                        type="button"
                        onClick={() => handleSort('rate')}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-sm font-medium text-[#94A3B8] transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1677FF] motion-reduce:transition-none"
                      >
                        Rate
                        <SortIcon active={sortColumn === 'rate'} direction={sortDirection} />
                      </button>
                    </th>
                    <th
                      scope="col"
                      aria-sort={
                        sortColumn === 'change'
                          ? sortDirection === 'asc'
                            ? 'ascending'
                            : 'descending'
                          : 'none'
                      }
                      className="pb-3 pr-4"
                    >
                      <button
                        type="button"
                        onClick={() => handleSort('change')}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-sm font-medium text-[#94A3B8] transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1677FF] motion-reduce:transition-none"
                      >
                        30d Change
                        <SortIcon active={sortColumn === 'change'} direction={sortDirection} />
                      </button>
                    </th>
                    <th scope="col" className="pb-3 pr-4 font-medium">
                      30d Trend
                    </th>
                    <th scope="col" className="pb-3 text-right font-medium">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#161E2C]">
                  {sortedPairs.map((pair) => {
                    const key = pairKey(pair);
                    const state = rowStates[key];
                    const isLoading = !state || state.status === 'loading';
                    const isError = state?.status === 'error';
                    const isNoData = state?.status === 'no-data';
                    const metrics = getPairMetrics(pair);
                    const isSelected = fromCurrency === pair.base && toCurrency === pair.quote;
                    const saved = isPairSaved(pair.base, pair.quote);

                    return (
                      <tr
                        key={key}
                        className={`h-[64px] transition-colors motion-reduce:transition-none ${
                          isSelected ? 'bg-[#1677FF]/12' : 'hover:bg-[#131A26]/70'
                        }`}
                      >
                        {/* Pair */}
                        <td className="py-3 pr-4">
                          <button
                            type="button"
                            onClick={() => onSelectPair(pair.base, pair.quote)}
                            className="inline-flex cursor-pointer items-center gap-3 rounded-lg px-1.5 py-1 text-left transition-colors hover:text-[#60A5FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1677FF] motion-reduce:transition-none"
                          >
                            <PairBadges base={pair.base} quote={pair.quote} />
                            <span className="text-sm font-semibold text-white">
                              {pair.base} to {pair.quote}
                            </span>
                          </button>
                        </td>

                        {/* Rate */}
                        <td className="py-3 pr-4 text-sm font-semibold text-white tabular-nums">
                          {isLoading ? (
                            <div className="h-4 w-20 animate-pulse rounded bg-[#232D3F] motion-reduce:animate-none" />
                          ) : isNoData ? (
                            <span className="text-xs font-normal text-[#94A3B8]">No data</span>
                          ) : isError ? (
                            <span className="text-xs font-normal text-red-300">Error</span>
                          ) : metrics ? (
                            formatTableRate(metrics.latestRate)
                          ) : null}
                        </td>

                        {/* 30d Change */}
                        <td className="py-3 pr-4 text-sm tabular-nums">
                          {isLoading ? (
                            <div className="h-4 w-28 animate-pulse rounded bg-[#232D3F] motion-reduce:animate-none" />
                          ) : isNoData ? (
                            <span className="text-xs text-[#94A3B8]">
                              No rate data available for this pair
                            </span>
                          ) : isError ? (
                            <button
                              type="button"
                              onClick={() => handleRetryRow(pair)}
                              className="cursor-pointer rounded-md bg-[#1677FF] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#1466DB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1677FF]"
                            >
                              Retry
                            </button>
                          ) : metrics ? (
                            <span
                              className={`inline-flex items-center gap-1 font-semibold ${
                                metrics.absChange > 0
                                  ? 'text-emerald-400'
                                  : metrics.absChange < 0
                                    ? 'text-red-400'
                                    : 'text-[#94A3B8]'
                              }`}
                            >
                              <span aria-hidden="true">
                                {metrics.absChange > 0
                                  ? '↑'
                                  : metrics.absChange < 0
                                    ? '↓'
                                    : '•'}
                              </span>
                              {formatSignedAbs(metrics.absChange)} (
                              {metrics.pctChange >= 0 ? '+' : ''}
                              {metrics.pctChange.toFixed(2)}%)
                            </span>
                          ) : null}
                        </td>

                        {/* Sparkline */}
                        <td className="py-3 pr-4">
                          {isLoading ? (
                            <div className="h-6 w-[88px] animate-pulse rounded bg-[#1E2738] motion-reduce:animate-none" />
                          ) : isError || isNoData ? (
                            <span className="text-xs text-[#64748B]">—</span>
                          ) : metrics ? (
                            <RowSparkline
                              points={metrics.points}
                              isUp={metrics.absChange > 0}
                              isDown={metrics.absChange < 0}
                            />
                          ) : null}
                        </td>

                        {/* Action */}
                        <td className="py-3 text-right">
                          {activeTab === 'watchlist' ? (
                            <button
                              type="button"
                              onClick={() => onRemovePair(pair.base, pair.quote)}
                              aria-label={`Remove ${pair.base} to ${pair.quote} from watchlist`}
                              className="cursor-pointer rounded-lg border border-[#263042] bg-[#141B26] px-3 py-1.5 text-xs font-semibold text-[#CBD5E1] transition-colors hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1677FF] motion-reduce:transition-none"
                            >
                              Remove
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={saved || isNoData}
                              onClick={() => onSavePair(pair.base, pair.quote)}
                              aria-label={
                                saved
                                  ? `${pair.base} to ${pair.quote} saved`
                                  : `Save ${pair.base} to ${pair.quote} to watchlist`
                              }
                              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1677FF] motion-reduce:transition-none ${
                                saved
                                  ? 'cursor-default border-[#1E2634] bg-[#131924] text-[#64748B]'
                                  : 'cursor-pointer border-[#1677FF]/60 bg-[#1677FF]/15 text-[#60A5FA] hover:bg-[#1677FF] hover:text-white'
                              }`}
                            >
                              {saved ? 'Saved' : 'Save'}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Stacked Cards */}
            <div className="flex flex-col gap-3 md:hidden">
              {sortedPairs.map((pair) => {
                const key = pairKey(pair);
                const state = rowStates[key];
                const isLoading = !state || state.status === 'loading';
                const isError = state?.status === 'error';
                const isNoData = state?.status === 'no-data';
                const metrics = getPairMetrics(pair);
                const isSelected = fromCurrency === pair.base && toCurrency === pair.quote;
                const saved = isPairSaved(pair.base, pair.quote);

                return (
                  <div
                    key={key}
                    className={`flex min-h-[116px] flex-col justify-between gap-2.5 rounded-xl border p-3.5 transition-colors motion-reduce:transition-none ${
                      isSelected
                        ? 'border-[#1677FF] bg-[#1677FF]/10'
                        : 'border-[#1E2634] bg-[#111723]'
                    }`}
                  >
                    {/* Top: Pair + Rate */}
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectPair(pair.base, pair.quote)}
                        className="inline-flex cursor-pointer items-center gap-2.5 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1677FF]"
                      >
                        <PairBadges base={pair.base} quote={pair.quote} />
                        <span className="text-sm font-semibold text-white">
                          {pair.base} to {pair.quote}
                        </span>
                      </button>

                      <div className="text-base font-bold text-white tabular-nums">
                        {isLoading ? (
                          <div className="h-5 w-16 animate-pulse rounded bg-[#232D3F] motion-reduce:animate-none" />
                        ) : isNoData ? (
                          <span className="text-xs font-normal text-[#94A3B8]">No data</span>
                        ) : isError ? (
                          <span className="text-xs font-normal text-red-300">Error</span>
                        ) : metrics ? (
                          formatTableRate(metrics.latestRate)
                        ) : null}
                      </div>
                    </div>

                    {/* Middle: Change + Sparkline */}
                    <div className="flex items-center justify-between gap-2">
                      {isLoading ? (
                        <>
                          <div className="h-4 w-24 animate-pulse rounded bg-[#232D3F] motion-reduce:animate-none" />
                          <div className="h-6 w-20 animate-pulse rounded bg-[#1E2738] motion-reduce:animate-none" />
                        </>
                      ) : isNoData ? (
                        <span className="text-xs text-[#94A3B8]">
                          No rate data available for this pair
                        </span>
                      ) : isError ? (
                        <div className="flex w-full items-center justify-between gap-2">
                          <span className="text-xs text-red-300">Unable to load rate</span>
                          <button
                            type="button"
                            onClick={() => handleRetryRow(pair)}
                            className="cursor-pointer rounded-md bg-[#1677FF] px-2.5 py-1 text-xs font-semibold text-white"
                          >
                            Retry
                          </button>
                        </div>
                      ) : metrics ? (
                        <>
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-semibold tabular-nums ${
                              metrics.absChange > 0
                                ? 'text-emerald-400'
                                : metrics.absChange < 0
                                  ? 'text-red-400'
                                  : 'text-[#94A3B8]'
                            }`}
                          >
                            <span aria-hidden="true">
                              {metrics.absChange > 0
                                ? '↑'
                                : metrics.absChange < 0
                                  ? '↓'
                                  : '•'}
                            </span>
                            {formatSignedAbs(metrics.absChange)} (
                            {metrics.pctChange >= 0 ? '+' : ''}
                            {metrics.pctChange.toFixed(2)}%)
                          </span>
                          <RowSparkline
                            points={metrics.points}
                            isUp={metrics.absChange > 0}
                            isDown={metrics.absChange < 0}
                          />
                        </>
                      ) : null}
                    </div>

                    {/* Bottom: Action */}
                    <div className="flex justify-end border-t border-[#1A2230] pt-2">
                      {activeTab === 'watchlist' ? (
                        <button
                          type="button"
                          onClick={() => onRemovePair(pair.base, pair.quote)}
                          aria-label={`Remove ${pair.base} to ${pair.quote} from watchlist`}
                          className="cursor-pointer rounded-lg border border-[#263042] bg-[#141B26] px-3 py-1 text-xs font-semibold text-[#CBD5E1] transition-colors hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1677FF] motion-reduce:transition-none"
                        >
                          Remove
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={saved || isNoData}
                          onClick={() => onSavePair(pair.base, pair.quote)}
                          aria-label={
                            saved
                              ? `${pair.base} to ${pair.quote} saved`
                              : `Save ${pair.base} to ${pair.quote} to watchlist`
                          }
                          className={`rounded-lg border px-3 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1677FF] motion-reduce:transition-none ${
                            saved
                              ? 'cursor-default border-[#1E2634] bg-[#131924] text-[#64748B]'
                              : 'cursor-pointer border-[#1677FF]/60 bg-[#1677FF]/15 text-[#60A5FA] hover:bg-[#1677FF] hover:text-white'
                          }`}
                        >
                          {saved ? 'Saved' : 'Save'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
