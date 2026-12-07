import { cn } from '@/lib/cn';

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn('animate-pulse rounded-[var(--radius-control)] bg-paper-deep', className)}
      aria-hidden
    />
  );
}
