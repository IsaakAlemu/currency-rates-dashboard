import { CURRENCIES, CURRENCY_META, type CurrencyCode } from '../services/frankfurter';

interface CurrencySelectProps {
  id: string;
  label: string;
  value: CurrencyCode;
  onChange: (value: CurrencyCode) => void;
}

export function CurrencySelect({ id, label, value, onChange }: CurrencySelectProps) {
  const meta = CURRENCY_META[value];

  return (
    <div className="relative shrink-0">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <div className="relative flex items-center rounded-full border border-[#263042] bg-[#0B1018] pl-2 pr-2.5 py-1.5 transition-colors hover:border-[#37455E] focus-within:border-[#1677FF] focus-within:ring-2 focus-within:ring-[#1677FF]/40">
        <span
          aria-hidden="true"
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[9px] font-bold tracking-tight ${meta.badgeBg} ${meta.badgeText}`}
        >
          {meta.code}
        </span>

        <select
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value as CurrencyCode)}
          className="cursor-pointer appearance-none bg-transparent pl-2 pr-5 text-sm font-semibold text-white focus:outline-none"
        >
          {CURRENCIES.map((code) => (
            <option key={code} value={code} className="bg-[#0D121B] text-white">
              {code}
            </option>
          ))}
        </select>

        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          fill="none"
          className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-[#94A3B8]"
        >
          <path
            d="M4 6L8 10L12 6"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </div>
  );
}
