import { cn } from '@/lib/cn';

/** Marca: um trecho de trilha pontilhada ligando a origem ao destino. */
export function LogoMark({ className, inverted }: { className?: string; inverted?: boolean }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-8', className)} aria-hidden>
      <rect width="32" height="32" rx="8" fill={inverted ? '#F7F8F4' : '#123B3A'} />
      <path
        d="M9 23c3-1 4-6 7-8s6 0 7-6"
        fill="none"
        stroke={inverted ? '#9A6A0C' : '#F2B33D'}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeDasharray="0.1 4.2"
      />
      <circle cx="9" cy="23" r="2.6" fill={inverted ? '#123B3A' : '#F7F8F4'} />
      <circle cx="23" cy="9" r="2.6" fill="#F2B33D" />
    </svg>
  );
}

export function Logo({ className, inverted }: { className?: string; inverted?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark inverted={inverted} />
      <span
        className={cn(
          'font-display text-[19px] font-semibold tracking-tight',
          inverted ? 'text-paper' : 'text-ink',
        )}
        style={{ fontVariationSettings: "'wdth' 88" }}
      >
        Travel Planner
      </span>
    </span>
  );
}
