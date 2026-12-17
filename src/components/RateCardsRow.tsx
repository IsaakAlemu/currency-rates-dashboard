import { useEffect, useState } from 'react';
import {
  fetchHistoricalRates,
  getCurrencyBadgeStyle,
  isNoRateDataError,
  type CurrencyCode,
  type HistoricalRatePoint,
} from '../services/frankfurter';

interface RateCardsRowProps {
  fromCurrency: CurrencyCode;
  toCurrency: CurrencyCode;
  onSelectPair: (from: CurrencyCode, to: CurrencyCode) => void;
}

interface PairSpec {
  base: CurrencyCode;
  quote: CurrencyCode;
}

const FEATURED_PAIR: PairSpec = { base: 'USD', quote: 'ETB' };
const SECONDARY_PAIRS: readonly PairSpec[] = [
  { base: 'EUR', quote: 'ETB' },
  { base: 'GBP', quote: 'ETB' },
  { base: 'USD', quote: 'EUR' },
];

function formatCardRate(rate: number): string {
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

function usePair30D(base: CurrencyCode, quote: CurrencyCode) {
  const [retryCount, setRetryCount] = useState(0);
  const [result, setResult] = useState<{
    requestKey: string;
    points: HistoricalRatePoint[];
    error: string | null;
    noData: boolean;
  } | null>(null);

  const currentKey = `${base}_${quote}_30D_${retryCount}`;
  const isLoading = result?.requestKey !== currentKey;
  const points = !isLoading ? (result?.points ?? []) : [];
  const error = !isLoading ? (result?.error ?? null) : null;
  const noData = !isLoading && Boolean(result?.noData);

  useEffect(() => {
    const controller = new AbortController();
    const requestKey = `${base}_${quote}_30D_${retryCount}`;

    fetchHistoricalRates(base, quote, '30D', {
      signal: controller.signal,
      bypassCache: retryCount > 0,
    })
      .then((fetched) => {
        if (!controller.signal.aborted) {
          setResult({ requestKey, points: fetched, error: null, noData: false });
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (isNoRateDataError(err)) {
          setResult({
            requestKey,
            points: [],
            error: 'No rate data available for this pair',
            noData: true,
          });
          return;
        }
        const message =
          err instanceof Error && err.message ? err.message : 'Failed to load rate.';
        setResult({ requestKey, points: [], error: message, noData: false });
      });

    return () => controller.abort();
  }, [base, quote, retryCount]);

  return {
    isLoading,
    points,
    error,
    noData,
    retry: () => setRetryCount((c) => c + 1),
  };
}

function MiniSparkline({
  points,
  isUp,
  isDown,
}: {
  points: HistoricalRatePoint[];
  isUp: boolean;
  isDown: boolean;
}) {
  if (points.length < 2) return null;

  const width = 84;
  const height = 30;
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

function SmallRateCard({
  base,
  quote,
  isSelected,
  onSelect,
}: {
  base: CurrencyCode;
  quote: CurrencyCode;
  isSelected: boolean;
  onSelect: () => void;
}) {
  const { isLoading, points, error, noData, retry } = usePair30D(base, quote);
  const baseBadge = getCurrencyBadgeStyle(base);
  const quoteBadge = getCurrencyBadgeStyle(quote);

  if (isLoading) {
    return (
      <div
        aria-label={`Loading ${base} to ${quote} rate`}
        className="flex min-h-[156px] flex-col justify-between rounded-2xl border border-[#1E2634] bg-[#0D121B] p-4 sm:p-5"
      >
        <div className="flex items-center gap-2.5">
          <div className="h-6 w-10 animate-pulse rounded-full bg-[#1E2738] motion-reduce:animate-none" />
          <div className="h-4 w-20 animate-pulse rounded bg-[#1E2738] motion-reduce:animate-none" />
        </div>
        <div className="flex items-end justify-between gap-2">
          <div className="h-7 w-24 animate-pulse rounded bg-[#253044] motion-reduce:animate-none" />
          <div className="h-7 w-20 animate-pulse rounded bg-[#1E2738] motion-reduce:animate-none" />
        </div>
        <div className="h-4 w-24 animate-pulse rounded bg-[#1E2738] motion-reduce:animate-none" />
      </div>
    );
  }

  if (noData) {
    return (
      <div
        role="status"
        className="flex min-h-[156px] flex-col justify-between rounded-2xl border border-[#1E2634] bg-[#0D121B] p-4 sm:p-5"
      >
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className={`flex h-6 w-6 items-center justify-center rounded-full text-[9px] font-bold ${baseBadge.badgeBg} ${baseBadge.badgeText}`}
          >
            {base}
          </span>
          <span className="text-sm font-semibold text-white">
            {base} to {quote}
          </span>
        </div>
        <p className="text-xs text-[#94A3B8]">No rate data available for this pair</p>
      </div>
    );
  }

  if (error || points.length === 0) {
    return (
      <div
        role="region"
        aria-label={`${base} to ${quote} rate error`}
        className="flex min-h-[156px] flex-col justify-between rounded-2xl border border-red-500/25 bg-[#0D121B] p-4 sm:p-5"
      >
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className={`flex h-6 w-6 items-center justify-center rounded-full text-[9px] font-bold ${baseBadge.badgeBg} ${baseBadge.badgeText}`}
          >
            {base}
          </span>
          <span className="text-sm font-semibold text-white">
            {base} to {quote}
          </span>
        </div>
        <p className="text-xs text-red-300">Rate unavailable</p>
        <div>
          <button
            type="button"
            onClick={retry}
            className="cursor-pointer rounded-lg bg-[#1677FF] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#1466DB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1677FF] motion-reduce:transition-none"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const startRate = points[0].rate;
  const endPoint = points[points.length - 1];
  const diff = endPoint.rate - startRate;
  const pct = startRate !== 0 ? (diff / startRate) * 100 : 0;
  const isUp = diff > 0;
  const isDown = diff < 0;

  const ariaSummary = `${base} to ${quote}. Latest rate ${formatCardRate(endPoint.rate)}. 30-day change ${pct >= 0 ? 'up' : 'down'} ${Math.abs(pct).toFixed(2)} percent. Select to load in converter and chart.`;

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={isSelected}
      aria-label={ariaSummary}
      className={`flex min-h-[156px] w-full cursor-pointer flex-col justify-between rounded-2xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1677FF] motion-reduce:transition-none sm:p-5 ${
        isSelected
          ? 'border-[#1677FF] bg-[#101827] ring-2 ring-[#1677FF]/60'
          : 'border-[#1E2634] bg-[#0D121B] hover:border-[#2C384D] hover:bg-[#101622]'
      }`}
    >
      <div className="flex items-center gap-2.5">
        <div className="flex items-center" aria-hidden="true">
          <span
            className={`flex h-6 w-6 items-center justify-center rounded-full text-[9px] font-bold ${baseBadge.badgeBg} ${baseBadge.badgeText}`}
          >
            {base}
          </span>
          <span
            className={`-ml-1.5 flex h-6 w-6 items-center justify-center rounded-full text-[9px] font-bold ring-2 ring-[#0D121B] ${quoteBadge.badgeBg} ${quoteBadge.badgeText}`}
          >
            {quote}
          </span>
        </div>
        <span className="text-sm font-semibold text-[#E2E8F0]">
          {base} to {quote}
        </span>
      </div>

      <div className="my-2 flex items-end justify-between gap-2">
        <span className="text-2xl font-bold tracking-tight text-white tabular-nums">
          {formatCardRate(endPoint.rate)}
        </span>
        <MiniSparkline points={points} isUp={isUp} isDown={isDown} />
      </div>

      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-[#94A3B8]">{endPoint.date}</span>
        <span
          className={`inline-flex items-center gap-1 font-semibold tabular-nums ${
            isUp ? 'text-emerald-400' : isDown ? 'text-red-400' : 'text-[#94A3B8]'
          }`}
        >
          <span aria-hidden="true">{isUp ? '↑' : isDown ? '↓' : '•'}</span>
          {Math.abs(pct).toFixed(2)}%
        </span>
      </div>
    </button>
  );
}

function FeaturedBlueCard({
  isSelected,
  onSelect,
}: {
  isSelected: boolean;
  onSelect: () => void;
}) {
  const { base, quote } = FEATURED_PAIR;
  const { isLoading, points, error, noData, retry } = usePair30D(base, quote);

  if (isLoading) {
    return (
      <div
        aria-label="Loading USD to ETB featured rate"
        className="flex min-h-[156px] flex-col justify-between rounded-2xl bg-gradient-to-br from-[#2563EB] via-[#1677FF] to-[#0E56D1] p-5 shadow-[0_16px_40px_rgba(22,119,255,0.28)] sm:p-6"
      >
        <div className="h-4 w-24 animate-pulse rounded bg-white/25 motion-reduce:animate-none" />
        <div className="h-9 w-36 animate-pulse rounded bg-white/30 motion-reduce:animate-none" />
        <div className="flex items-center justify-between">
          <div className="h-4 w-24 animate-pulse rounded bg-white/25 motion-reduce:animate-none" />
          <div className="h-6 w-28 animate-pulse rounded-lg bg-black/20 motion-reduce:animate-none" />
        </div>
      </div>
    );
  }

  if (noData) {
    return (
      <div
        role="status"
        className="flex min-h-[156px] flex-col justify-between rounded-2xl bg-gradient-to-br from-[#2563EB] via-[#1677FF] to-[#0E56D1] p-5 text-white shadow-[0_16px_40px_rgba(22,119,255,0.28)] sm:p-6"
      >
        <div className="text-sm font-medium text-white/90">USD to ETB</div>
        <p className="text-sm text-white/90">No rate data available for this pair</p>
      </div>
    );
  }

  if (error || points.length === 0) {
    return (
      <div
        role="region"
        aria-label="USD to ETB rate error"
        className="flex min-h-[156px] flex-col justify-between rounded-2xl bg-gradient-to-br from-[#2563EB] via-[#1677FF] to-[#0E56D1] p-5 text-white shadow-[0_16px_40px_rgba(22,119,255,0.28)] sm:p-6"
      >
        <div className="text-sm font-medium text-white/90">USD to ETB</div>
        <p className="text-sm text-white/90">Unable to load featured rate.</p>
        <div>
          <button
            type="button"
            onClick={retry}
            className="cursor-pointer rounded-lg bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0E56D1] transition-colors hover:bg-white/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white motion-reduce:transition-none"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const startRate = points[0].rate;
  const endPoint = points[points.length - 1];
  const diff = endPoint.rate - startRate;
  const pct = startRate !== 0 ? (diff / startRate) * 100 : 0;
  const isUp = diff > 0;
  const isDown = diff < 0;

  const ariaSummary = `USD to ETB. Latest rate ${formatCardRate(endPoint.rate)}. Rate date ${endPoint.date}. 30-day change ${formatSignedAbs(diff)} (${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%). Select to load in converter and chart.`;

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={isSelected}
      aria-label={ariaSummary}
      className={`relative flex min-h-[156px] w-full cursor-pointer flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-[#2563EB] via-[#1677FF] to-[#0E56D1] p-5 text-left text-white shadow-[0_16px_40px_rgba(22,119,255,0.28)] transition-all hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#070B12] motion-reduce:transition-none sm:p-6 ${
        isSelected ? 'ring-2 ring-white/95 ring-offset-2 ring-offset-[#070B12]' : ''
      }`}
    >
      {/* Subtle geometric accent blocks matching design.png */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-4 -top-4 h-24 w-24 rounded-2xl bg-white/10"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-3 right-6 h-14 w-14 rounded-xl bg-white/[0.07]"
      />

      <div className="relative flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-white/95">USD to ETB</span>
        <span className="rounded-md bg-black/20 px-2 py-0.5 text-[11px] font-semibold text-white/95">
          Featured
        </span>
      </div>

      <div className="relative my-2 text-3xl font-bold tracking-tight text-white tabular-nums sm:text-[32px]">
        {formatCardRate(endPoint.rate)}{' '}
        <span className="text-lg font-semibold text-white/90">ETB</span>
      </div>

      <div className="relative flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-white/90 tabular-nums">
          Date: {endPoint.date}
        </span>
        <span
          className={`inline-flex items-center gap-1 rounded-lg bg-black/25 px-2.5 py-1 text-xs font-semibold tabular-nums ${
            isUp ? 'text-emerald-300' : isDown ? 'text-red-200' : 'text-white'
          }`}
        >
          <span aria-hidden="true">{isUp ? '↑' : isDown ? '↓' : '•'}</span>
          {formatSignedAbs(diff)} ({pct >= 0 ? '+' : ''}
          {pct.toFixed(2)}%)
        </span>
      </div>
    </button>
  );
}

export function RateCardsRow({
  fromCurrency,
  toCurrency,
  onSelectPair,
}: RateCardsRowProps) {
  return (
    <section aria-label="Featured currency pairs" className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Featured blue card: first on phone/tablet, right 1/3 on desktop */}
      <div className="order-1 lg:order-2 lg:col-span-4">
        <FeaturedBlueCard
          isSelected={
            fromCurrency === FEATURED_PAIR.base && toCurrency === FEATURED_PAIR.quote
          }
          onSelect={() => onSelectPair(FEATURED_PAIR.base, FEATURED_PAIR.quote)}
        />
      </div>

      {/* Three small cards: below featured on phone/tablet, left 2/3 on desktop */}
      <div className="order-2 grid grid-cols-1 gap-4 sm:grid-cols-3 lg:order-1 lg:col-span-8">
        {SECONDARY_PAIRS.map((pair) => (
          <SmallRateCard
            key={`${pair.base}_${pair.quote}`}
            base={pair.base}
            quote={pair.quote}
            isSelected={fromCurrency === pair.base && toCurrency === pair.quote}
            onSelect={() => onSelectPair(pair.base, pair.quote)}
          />
        ))}
      </div>
    </section>
  );
}
