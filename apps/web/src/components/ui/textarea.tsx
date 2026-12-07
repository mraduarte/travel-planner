import type { TextareaHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        'min-h-24 w-full rounded-[var(--radius-control)] border border-contour bg-white px-3.5 py-2.5 text-[15px] text-ink placeholder:text-ink-soft/60',
        'focus-visible:border-fjord-600 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-fjord-100 aria-invalid:border-danger',
        className,
      )}
      {...props}
    />
  );
}
