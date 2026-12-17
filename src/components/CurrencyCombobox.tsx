import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  getCurrencyBadgeStyle,
  POPULAR_CURRENCY_CODES,
  type CurrencyCode,
  type CurrencyInfo,
} from '../services/frankfurter';

interface CurrencyComboboxProps {
  id: string;
  label: string;
  value: CurrencyCode;
  currencies: CurrencyInfo[];
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  onChange: (value: CurrencyCode) => void;
}

const POPULAR_SET = new Set<string>(POPULAR_CURRENCY_CODES);

export function CurrencyCombobox({
  id,
  label,
  value,
  currencies,
  isLoading,
  error,
  onRetry,
  onChange,
}: CurrencyComboboxProps) {
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const optionRefs = useRef<Record<string, HTMLLIElement | null>>({});

  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const badge = getCurrencyBadgeStyle(value);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matches = q
      ? currencies.filter(
          (c) =>
            c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q),
        )
      : currencies;

    const popular: CurrencyInfo[] = [];
    const others: CurrencyInfo[] = [];

    for (const code of POPULAR_CURRENCY_CODES) {
      const found = matches.find((c) => c.code === code);
      if (found) popular.push(found);
    }

    for (const item of matches) {
      if (!POPULAR_SET.has(item.code)) {
        others.push(item);
      }
    }

    return {
      popular,
      others,
      flat: [...popular, ...others],
    };
  }, [currencies, query]);

  const safeHighlightedIndex =
    filtered.flat.length > 0
      ? Math.min(highlightedIndex, filtered.flat.length - 1)
      : -1;

  const activeOption =
    safeHighlightedIndex >= 0 ? filtered.flat[safeHighlightedIndex] : null;
  const activeOptionId = activeOption ? `${listboxId}-opt-${activeOption.code}` : undefined;

  useEffect(() => {
    if (!isOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
    }
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && activeOption) {
      const el = optionRefs.current[activeOption.code];
      el?.scrollIntoView({ block: 'nearest' });
    }
  }, [isOpen, activeOption]);

  const openPicker = () => {
    setQuery('');
    const currentIdx = currencies.findIndex((c) => c.code === value);
    setHighlightedIndex(currentIdx >= 0 ? 0 : 0);
    setIsOpen(true);
  };

  const closePicker = (returnFocus = true) => {
    setIsOpen(false);
    if (returnFocus) {
      requestAnimationFrame(() => {
        triggerRef.current?.focus();
      });
    }
  };

  const selectOption = (code: CurrencyCode) => {
    onChange(code);
    closePicker(true);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const count = filtered.flat.length;

    if (e.key === 'Escape') {
      e.preventDefault();
      closePicker(true);
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (count > 0) {
        setHighlightedIndex((prev) => (prev + 1) % count);
      }
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (count > 0) {
        setHighlightedIndex((prev) => (prev - 1 + count) % count);
      }
      return;
    }

    if (e.key === 'Home') {
      e.preventDefault();
      if (count > 0) setHighlightedIndex(0);
      return;
    }

    if (e.key === 'End') {
      e.preventDefault();
      if (count > 0) setHighlightedIndex(count - 1);
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      if (activeOption) {
        selectOption(activeOption.code);
      }
    }
  };

  const renderOption = (item: CurrencyInfo, flatIndex: number) => {
    const itemBadge = getCurrencyBadgeStyle(item.code);
    const isHighlighted = flatIndex === safeHighlightedIndex;
    const isSelected = item.code === value;

    return (
      <li
        key={item.code}
        id={`${listboxId}-opt-${item.code}`}
        ref={(el) => {
          optionRefs.current[item.code] = el;
        }}
        role="option"
        aria-selected={isSelected}
        onMouseEnter={() => setHighlightedIndex(flatIndex)}
        onMouseDown={(e) => {
          e.preventDefault();
          selectOption(item.code);
        }}
        className={`flex cursor-pointer items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition-colors motion-reduce:transition-none ${
          isHighlighted
            ? 'bg-[#1677FF]/20 text-white'
            : isSelected
              ? 'bg-[#141C2B] text-white'
              : 'text-[#CBD5E1] hover:bg-[#141C2B]'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[9px] font-bold tracking-tight ${itemBadge.badgeBg} ${itemBadge.badgeText}`}
          >
            {item.code.slice(0, 3)}
          </span>
          <div className="min-w-0">
            <div className="font-semibold text-white">{item.code}</div>
            <div className="truncate text-[11px] text-[#94A3B8]">{item.name}</div>
          </div>
        </div>
        {isSelected && (
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            fill="none"
            className="h-3.5 w-3.5 shrink-0 text-[#60A5FA]"
          >
            <path
              d="M3.5 8.5L6.5 11.5L12.5 5"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </li>
    );
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-label={`${label}: ${value}`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listboxId : undefined}
        onClick={() => (isOpen ? closePicker(false) : openPicker())}
        className="flex cursor-pointer items-center gap-2 rounded-full border border-[#263042] bg-[#0B1018] pl-2 pr-2.5 py-1.5 text-sm font-semibold text-white transition-colors hover:border-[#37455E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1677FF] motion-reduce:transition-none"
      >
        <span
          aria-hidden="true"
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[9px] font-bold tracking-tight ${badge.badgeBg} ${badge.badgeText}`}
        >
          {value.slice(0, 3)}
        </span>
        <span>{value}</span>
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          fill="none"
          className={`h-3.5 w-3.5 text-[#94A3B8] transition-transform motion-reduce:transition-none ${
            isOpen ? 'rotate-180' : ''
          }`}
        >
          <path
            d="M4 6L8 10L12 6"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {isOpen && (
        <div className="absolute right-0 top-full z-40 mt-2 w-64 rounded-xl border border-[#263042] bg-[#0D121B] p-2 shadow-[0_20px_50px_rgba(0,0,0,0.65)] sm:w-72">
          {/* Search Input (ARIA Combobox) */}
          <div className="relative">
            <input
              ref={inputRef}
              type="text"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={true}
              aria-controls={listboxId}
              aria-activedescendant={activeOptionId}
              aria-label={`Search ${label.toLowerCase()}`}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setHighlightedIndex(0);
              }}
              onKeyDown={handleInputKeyDown}
              placeholder="Search code or currency..."
              className="w-full rounded-lg border border-[#222B3B] bg-[#161D2A] px-3 py-2 text-xs text-white placeholder-[#64748B] focus:border-[#1677FF] focus:outline-none focus:ring-2 focus:ring-[#1677FF]/40"
            />
          </div>

          {isLoading && (
            <div className="px-2 py-2 text-[11px] text-[#94A3B8]">
              Loading full currency list…
            </div>
          )}

          {error && (
            <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
              <span>Using main currencies</span>
              <button
                type="button"
                onClick={onRetry}
                className="cursor-pointer font-semibold text-white underline underline-offset-2 hover:text-[#60A5FA]"
              >
                Retry
              </button>
            </div>
          )}

          <div
            id={listboxId}
            role="listbox"
            aria-label={label}
            className="mt-2 max-h-60 overflow-y-auto pr-0.5"
          >
            {filtered.flat.length === 0 ? (
              <div className="px-2.5 py-4 text-center text-xs text-[#94A3B8]">
                No matching currencies
              </div>
            ) : (
              <>
                {filtered.popular.length > 0 && (
                  <div role="group" aria-labelledby={`${listboxId}-popular`}>
                    <div
                      id={`${listboxId}-popular`}
                      className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#64748B]"
                    >
                      Popular
                    </div>
                    <ul className="space-y-0.5">
                      {filtered.popular.map((item, idx) => renderOption(item, idx))}
                    </ul>
                  </div>
                )}

                {filtered.others.length > 0 && (
                  <div
                    role="group"
                    aria-labelledby={`${listboxId}-all`}
                    className={filtered.popular.length > 0 ? 'mt-2' : ''}
                  >
                    <div
                      id={`${listboxId}-all`}
                      className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#64748B]"
                    >
                      All currencies
                    </div>
                    <ul className="space-y-0.5">
                      {filtered.others.map((item, idx) =>
                        renderOption(item, filtered.popular.length + idx),
                      )}
                    </ul>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
