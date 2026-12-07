import type { InputHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'h-11 w-full rounded-[var(--radius-control)] border border-contour bg-white px-3.5 text-[15px] text-ink placeholder:text-ink-soft/60',
        'transition-colors focus-visible:border-fjord-600 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-fjord-100',
        'aria-invalid:border-danger aria-invalid:focus-visible:ring-danger-50',
        className,
      )}
      {...props}
    />
  );
}
