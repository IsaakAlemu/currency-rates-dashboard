import { useEffect, useId, useRef, useState } from 'react';
import {
  CHART_RANGES,
  fetchHistoricalRates,
  formatExchangeRate,
  formatSignedRateChange,
  isNoRateDataError,
  type ChartRange,
  type CurrencyCode,
  type HistoricalRatePoint,
} from '../services/frankfurter';

interface TrendChartCardProps {
  fromCurrency: CurrencyCode;
  toCurrency: CurrencyCode;
  range: ChartRange;
  onRangeChange: (range: ChartRange) => void;
}

function formatYAxisTick(value: number, decimals: number): string {
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

function formatAxisDate(isoDate: string, compact: boolean): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  if (!year || !month || !day) return isoDate;
  if (compact) {
    return `${month}/${day}`;
  }
  const dateObj = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(dateObj);
}

function formatTooltipDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  if (!year || !month || !day) return isoDate;
  const dateObj = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dateObj);
}

export function TrendChartCard({
  fromCurrency,
  toCurrency,
  range,
  onRangeChange,
}: TrendChartCardProps) {
  const gradientId = useId();
  const chartContainerRef = useRef<HTMLDivElement | null>(null);

  const [retryCount, setRetryCount] = useState<number>(0);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [size, setSize] = useState<{ width: number; height: number }>({
    width: 680,
    height: 240,
  });

  const [historyResult, setHistoryResult] = useState<{
    requestKey: string;
    points: HistoricalRatePoint[];
    error: string | null;
    noData: boolean;
  } | null>(null);

  const isSameCurrency = fromCurrency === toCurrency;
  const currentRequestKey = `${fromCurrency}_${toCurrency}_${range}_${retryCount}`;
  const isLoading = !isSameCurrency && historyResult?.requestKey !== currentRequestKey;
  const points = !isSameCurrency && !isLoading ? (historyResult?.points ?? []) : [];
  const error = !isSameCurrency && !isLoading ? (historyResult?.error ?? null) : null;
  const hasNoData = !isSameCurrency && !isLoading && Boolean(historyResult?.noData);

  useEffect(() => {
    const el = chartContainerRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize({ width: Math.round(rect.width), height: Math.round(rect.height) });
      }
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (isSameCurrency) return;

    const controller = new AbortController();
    const requestKey = `${fromCurrency}_${toCurrency}_${range}_${retryCount}`;

    fetchHistoricalRates(fromCurrency, toCurrency, range, {
      signal: controller.signal,
      bypassCache: retryCount > 0,
    })
      .then((fetchedPoints) => {
        if (!controller.signal.aborted) {
          setHistoryResult({ requestKey, points: fetchedPoints, error: null, noData: false });
          setActiveIndex(null);
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (isNoRateDataError(err)) {
          setHistoryResult({
            requestKey,
            points: [],
            error: 'No rate data available for this pair',
            noData: true,
          });
          setActiveIndex(null);
          return;
        }
        const message =
          err instanceof Error && err.message
            ? err.message
            : 'Could not load historical exchange rates.';
        setHistoryResult({ requestKey, points: [], error: message, noData: false });
        setActiveIndex(null);
      });

    return () => controller.abort();
  }, [fromCurrency, toCurrency, range, retryCount, isSameCurrency]);

  const handleRangeChange = (nextRange: ChartRange) => {
    onRangeChange(nextRange);
    setActiveIndex(null);
  };

  const handleRetry = () => {
    setRetryCount((prev) => prev + 1);
  };

  // Compute summary stats
  const hasData = points.length > 0;
  const startRate = hasData ? points[0].rate : 0;
  const endRate = hasData ? points[points.length - 1].rate : 0;
  const absChange = endRate - startRate;
  const pctChange = startRate !== 0 ? (absChange / startRate) * 100 : 0;

  let highRate = 0;
  let lowRate = 0;
  let avgRate = 0;
  if (hasData) {
    highRate = points[0].rate;
    lowRate = points[0].rate;
    let sum = 0;
    for (const pt of points) {
      if (pt.rate > highRate) highRate = pt.rate;
      if (pt.rate < lowRate) lowRate = pt.rate;
      sum += pt.rate;
    }
    avgRate = sum / points.length;
  }

  const changeColorClass =
    absChange > 0
      ? 'text-emerald-400'
      : absChange < 0
        ? 'text-red-400'
        : 'text-[#94A3B8]';

  // Chart layout metrics
  const isCompact = size.width < 480;
  const padTop = 16;
  const padRight = 14;
  const padBottom = 28;
  const padLeft = isCompact ? 50 : 62;
  const plotWidth = Math.max(100, size.width - padLeft - padRight);
  const plotHeight = Math.max(80, size.height - padTop - padBottom);

  const span = highRate - lowRate;
  const yPad = span === 0 ? Math.max(lowRate * 0.005, 0.001) : span * 0.14;
  const yMin = lowRate - yPad;
  const yMax = highRate + yPad;
  const yRange = yMax - yMin || 1;

  const yTickCount = 5;
  const tickStep = yRange / (yTickCount - 1);
  const baseDecimals = yMax < 10 ? 4 : 2;
  const stepDecimals = tickStep > 0 ? Math.max(0, Math.ceil(-Math.log10(tickStep)) + 1) : baseDecimals;
  const yTickDecimals = Math.min(6, Math.max(baseDecimals, stepDecimals));

  const yTicks = Array.from({ length: yTickCount }, (_, i) => {
    const ratio = i / (yTickCount - 1);
    const value = yMax - ratio * yRange;
    const y = padTop + ratio * plotHeight;
    return { value, y, label: formatYAxisTick(value, yTickDecimals) };
  });

  const coords = points.map((pt, index) => {
    const x =
      points.length === 1
        ? padLeft + plotWidth / 2
        : padLeft + (index / (points.length - 1)) * plotWidth;
    const y = padTop + ((yMax - pt.rate) / yRange) * plotHeight;
    return { x, y, point: pt };
  });

  const linePath =
    coords.length > 0
      ? coords.map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(2)} ${c.y.toFixed(2)}`).join(' ')
      : '';

  const areaPath =
    coords.length > 1
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(2)} ${(padTop + plotHeight).toFixed(2)} L ${coords[0].x.toFixed(2)} ${(padTop + plotHeight).toFixed(2)} Z`
      : '';

  const xTickTarget = isCompact ? 4 : 6;
  const xTicks: { x: number; label: string }[] = [];
  if (coords.length > 0) {
    if (coords.length <= xTickTarget) {
      for (const c of coords) {
        xTicks.push({ x: c.x, label: formatAxisDate(c.point.date, isCompact) });
      }
    } else {
      const seenIndices = new Set<number>();
      for (let i = 0; i < xTickTarget; i++) {
        const idx = Math.round((i / (xTickTarget - 1)) * (coords.length - 1));
        if (!seenIndices.has(idx)) {
          seenIndices.add(idx);
          xTicks.push({
            x: coords[idx].x,
            label: formatAxisDate(coords[idx].point.date, isCompact),
          });
        }
      }
    }
  }

  const updateActiveFromClientX = (clientX: number) => {
    const el = chartContainerRef.current;
    if (!el || coords.length === 0) return;
    const rect = el.getBoundingClientRect();
    const relX = clientX - rect.left;
    let nearestIdx = 0;
    let minDist = Infinity;
    for (let i = 0; i < coords.length; i++) {
      const dist = Math.abs(coords[i].x - relX);
      if (dist < minDist) {
        minDist = dist;
        nearestIdx = i;
      }
    }
    setActiveIndex(nearestIdx);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (coords.length === 0) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setActiveIndex((prev) =>
        prev === null ? 0 : Math.min(coords.length - 1, prev + 1),
      );
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setActiveIndex((prev) =>
        prev === null ? coords.length - 1 : Math.max(0, prev - 1),
      );
    } else if (e.key === 'Escape') {
      setActiveIndex(null);
    }
  };

  const activeCoord =
    activeIndex !== null && activeIndex >= 0 && activeIndex < coords.length
      ? coords[activeIndex]
      : null;

  const chartAriaLabel = hasData
    ? `${fromCurrency} to ${toCurrency} exchange rate over ${range}. Start rate ${formatExchangeRate(startRate)}, end rate ${formatExchangeRate(endRate)}, change ${formatSignedRateChange(absChange, endRate)} (${pctChange >= 0 ? '+' : ''}${pctChange.toFixed(2)}%). Use left and right arrow keys to inspect daily rates.`
    : `${fromCurrency} to ${toCurrency} exchange rate trend chart for ${range}.`;

  return (
    <section
      aria-labelledby="trend-heading"
      className="w-full rounded-2xl border border-[#1E2634] bg-[#0D121B] p-5 shadow-[0_20px_50px_rgba(0,0,0,0.45)] sm:p-6"
    >
      {/* Header + Range Tabs */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="trend-heading" className="text-lg font-semibold tracking-tight text-white">
            {fromCurrency} / {toCurrency} Trend
          </h2>
        </div>

        <div
          role="group"
          aria-label="Chart time range"
          className="flex flex-wrap items-center gap-1 rounded-xl border border-[#1E2634] bg-[#090D16] p-1"
        >
          {CHART_RANGES.map((tab) => {
            const isActive = range === tab;
            return (
              <button
                key={tab}
                type="button"
                aria-pressed={isActive}
                onClick={() => handleRangeChange(tab)}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1677FF] ${
                  isActive
                    ? 'bg-[#1E2636] text-white shadow-sm'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                {tab}
              </button>
            );
          })}
        </div>
      </div>

      {/* Stats Row (fixed min-height to prevent layout jump) */}
      <div className="mt-4 grid min-h-[52px] grid-cols-2 gap-3 border-y border-[#1A2230] py-3 sm:grid-cols-5">
        {isSameCurrency ? (
          <div className="col-span-2 flex items-center text-xs text-[#94A3B8] sm:col-span-5">
            1 {fromCurrency} = 1 {toCurrency} (identical currencies)
          </div>
        ) : isLoading ? (
          Array.from({ length: 5 }, (_, idx) => (
            <div key={idx} className="flex flex-col gap-1.5">
              <div className="h-3 w-12 animate-pulse rounded bg-[#1E2738]" />
              <div className="h-4 w-20 animate-pulse rounded bg-[#253044]" />
            </div>
          ))
        ) : hasData ? (
          <>
            <div>
              <div className="text-[11px] font-medium text-[#94A3B8]">Latest</div>
              <div className="mt-0.5 text-sm font-semibold text-white tabular-nums">
                {formatExchangeRate(endRate)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-[#94A3B8]">Change ({range})</div>
              <div className={`mt-0.5 text-sm font-semibold tabular-nums ${changeColorClass}`}>
                {formatSignedRateChange(absChange, endRate)} ({pctChange >= 0 ? '+' : ''}
                {pctChange.toFixed(2)}%)
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-[#94A3B8]">High</div>
              <div className="mt-0.5 text-sm font-semibold text-white tabular-nums">
                {formatExchangeRate(highRate)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-[#94A3B8]">Low</div>
              <div className="mt-0.5 text-sm font-semibold text-white tabular-nums">
                {formatExchangeRate(lowRate)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-[#94A3B8]">Average</div>
              <div className="mt-0.5 text-sm font-semibold text-white tabular-nums">
                {formatExchangeRate(avgRate)}
              </div>
            </div>
          </>
        ) : (
          <div className="col-span-2 flex items-center text-xs text-[#94A3B8] sm:col-span-5">
            Rate statistics unavailable
          </div>
        )}
      </div>

      {/* Chart Area (fixed height) */}
      <div
        ref={chartContainerRef}
        className="relative mt-4 h-[230px] w-full select-none sm:h-[260px]"
      >
        {isSameCurrency ? (
          <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-[#222B3B] bg-[#090D16]/60 px-4 text-center text-sm text-[#94A3B8]">
            Select two different currencies to view the historical trend.
          </div>
        ) : isLoading ? (
          <div
            aria-label="Loading chart"
            className="flex h-full flex-col justify-between rounded-xl border border-[#1A2230] bg-[#0A0F18] p-4"
          >
            <div className="h-px w-full bg-[#182030]" />
            <div className="h-px w-full bg-[#182030]" />
            <div className="mx-auto h-16 w-4/5 animate-pulse rounded-lg bg-[#1A2334]" />
            <div className="h-px w-full bg-[#182030]" />
            <div className="flex justify-between">
              <div className="h-3 w-12 animate-pulse rounded bg-[#1E2738]" />
              <div className="h-3 w-12 animate-pulse rounded bg-[#1E2738]" />
              <div className="h-3 w-12 animate-pulse rounded bg-[#1E2738]" />
              <div className="h-3 w-12 animate-pulse rounded bg-[#1E2738]" />
            </div>
          </div>
        ) : hasNoData ? (
          <div
            role="status"
            className="flex h-full items-center justify-center rounded-xl border border-dashed border-[#222B3B] bg-[#090D16]/60 px-4 text-center text-sm text-[#94A3B8]"
          >
            No rate data available for this pair
          </div>
        ) : error ? (
          <div
            role="alert"
            className="flex h-full flex-col items-center justify-center gap-3 rounded-xl border border-red-500/25 bg-red-500/10 p-5 text-center"
          >
            <p className="max-w-md text-sm text-red-200">{error}</p>
            <button
              type="button"
              onClick={handleRetry}
              className="cursor-pointer rounded-xl bg-[#1677FF] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1466DB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1677FF]"
            >
              Try again
            </button>
          </div>
        ) : (
          <div
            role="img"
            tabIndex={0}
            aria-label={chartAriaLabel}
            onKeyDown={handleKeyDown}
            onMouseMove={(e) => updateActiveFromClientX(e.clientX)}
            onMouseLeave={() => setActiveIndex(null)}
            onTouchStart={(e) => {
              if (e.touches[0]) updateActiveFromClientX(e.touches[0].clientX);
            }}
            onTouchMove={(e) => {
              if (e.touches[0]) updateActiveFromClientX(e.touches[0].clientX);
            }}
            className="relative h-full w-full rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1677FF]"
          >
            <svg
              width={size.width}
              height={size.height}
              viewBox={`0 0 ${size.width} ${size.height}`}
              className="block h-full w-full overflow-visible"
            >
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#1677FF" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#1677FF" stopOpacity="0" />
                </linearGradient>
              </defs>

              {/* Horizontal gridlines + Y labels */}
              {yTicks.map((tick, idx) => (
                <g key={idx}>
                  <line
                    x1={padLeft}
                    y1={tick.y}
                    x2={size.width - padRight}
                    y2={tick.y}
                    stroke="#1A2232"
                    strokeWidth="1"
                  />
                  <text
                    x={padLeft - 8}
                    y={tick.y + 4}
                    textAnchor="end"
                    fill="#94A3B8"
                    fontSize="11"
                    className="tabular-nums"
                  >
                    {tick.label}
                  </text>
                </g>
              ))}

              {/* X-axis date labels */}
              {xTicks.map((tick, idx) => (
                <text
                  key={idx}
                  x={tick.x}
                  y={size.height - 6}
                  textAnchor={
                    idx === 0
                      ? 'start'
                      : idx === xTicks.length - 1
                        ? 'end'
                        : 'middle'
                  }
                  fill="#94A3B8"
                  fontSize="11"
                >
                  {tick.label}
                </text>
              ))}

              {/* Area fill */}
              {areaPath && <path d={areaPath} fill={`url(#${gradientId})`} />}

              {/* Trend line */}
              {linePath && (
                <path
                  d={linePath}
                  fill="none"
                  stroke="#1677FF"
                  strokeWidth="2.25"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* Active point crosshair & dot */}
              {activeCoord && (
                <g>
                  <line
                    x1={activeCoord.x}
                    y1={padTop}
                    x2={activeCoord.x}
                    y2={padTop + plotHeight}
                    stroke="#334155"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />
                  <circle
                    cx={activeCoord.x}
                    cy={activeCoord.y}
                    r="6"
                    fill="#1677FF"
                    fillOpacity="0.25"
                  />
                  <circle
                    cx={activeCoord.x}
                    cy={activeCoord.y}
                    r="3.5"
                    fill="#1677FF"
                    stroke="#FFFFFF"
                    strokeWidth="1.5"
                  />
                </g>
              )}
            </svg>

            {/* Floating Tooltip */}
            {activeCoord && (
              <div
                style={{
                  left: `${Math.min(Math.max(activeCoord.x, 78), size.width - 78)}px`,
                  top: `${Math.max(8, activeCoord.y - 54)}px`,
                }}
                className="pointer-events-none absolute z-20 -translate-x-1/2 rounded-lg border border-[#2A3548] bg-[#131A26]/95 px-2.5 py-1.5 text-xs shadow-lg backdrop-blur-sm"
              >
                <div className="whitespace-nowrap font-semibold text-white tabular-nums">
                  1 {fromCurrency} = {formatExchangeRate(activeCoord.point.rate)} {toCurrency}
                </div>
                <div className="whitespace-nowrap text-[11px] text-[#94A3B8]">
                  {formatTooltipDate(activeCoord.point.date)}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
