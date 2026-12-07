import { ChevronDown } from 'lucide-react';
import type { SelectHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

/** Select nativo estilizado: acessível e confortável no celular. */
export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <select
        className={cn(
          'h-11 w-full appearance-none rounded-[var(--radius-control)] border border-contour bg-white pl-3.5 pr-10 text-[15px] text-ink',
          'focus-visible:border-fjord-600 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-fjord-100 aria-invalid:border-danger',
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-ink-soft"
        aria-hidden
      />
    </div>
  );
}
