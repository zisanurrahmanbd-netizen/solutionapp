import React from 'react';
import { cn } from '../../lib/cn';

/**
 * Flat stat card — white surface, hairline border, small tone-coloured icon.
 * tone: mint / sky / amber / rose / violet (only the icon chip changes colour).
 */
export type StatTone = 'mint' | 'sky' | 'amber' | 'rose' | 'violet';

const TONES: Record<StatTone, { chip: string; bar: string }> = {
  mint: { chip: 'bg-primary-50 text-primary-800 dark:bg-primary-950/60 dark:text-primary-200', bar: 'bg-primary-700' },
  sky: { chip: 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200', bar: 'bg-zinc-500' },
  amber: { chip: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300', bar: 'bg-amber-500' },
  rose: { chip: 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300', bar: 'bg-rose-500' },
  violet: { chip: 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200', bar: 'bg-zinc-700' },
};

interface StatCardProps {
  tone?: StatTone;
  label: string;
  value: string;
  sub?: string;
  icon: React.ReactNode;
  onClick?: () => void;
  className?: string;
  /** Compact density for grids of 5+ */
  compact?: boolean;
}

export const StatCard: React.FC<StatCardProps> = ({
  tone = 'mint',
  label,
  value,
  sub,
  icon,
  onClick,
  className,
  compact = false,
}) => {
  const t = TONES[tone];
  const Tag: any = onClick ? 'button' : 'div';
  return (
    <Tag
      onClick={onClick}
      {...(onClick ? { type: 'button' as const } : {})}
      className={cn(
        'relative text-left rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#101211] p-4 sm:p-5 transition-colors overflow-hidden',
        onClick && 'cursor-pointer hover:border-zinc-300 dark:hover:border-zinc-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-600',
        compact && 'p-3.5',
        className
      )}
    >
      <span className={cn('absolute left-0 top-0 bottom-0 w-0.5', t.bar)} aria-hidden="true" />
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 truncate">
          {label}
        </span>
        <div className={cn('w-8 h-8 rounded-lg flex items-center justify-center shrink-0', t.chip)} aria-hidden="true">
          {icon}
        </div>
      </div>
      <div className={cn('mt-2 font-bold tracking-tight tabular-nums text-zinc-900 dark:text-white', compact ? 'text-lg' : 'text-xl sm:text-2xl')}>
        {value}
      </div>
      {sub && <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mt-0.5">{sub}</div>}
    </Tag>
  );
};
