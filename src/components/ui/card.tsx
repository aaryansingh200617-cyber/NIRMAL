import type { HTMLAttributes } from 'react';
import { cn } from '@/utils/cn';

export const Card = ({ className, ...p }: HTMLAttributes<HTMLElement>) => (
  <section className={cn('card-hover min-w-0 rounded-card border border-line/70 bg-surface p-4 shadow-card sm:p-5', className)} {...p} />
);
export function CardTitle({ className, children, icon, action }: { className?: string; children: React.ReactNode; icon?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className={cn('mb-3 flex flex-wrap items-center justify-between gap-2', className)}>
      <h2 className="flex items-center gap-2 text-base">
        {icon && <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-mint text-primary-dark [&_svg]:size-4" aria-hidden>{icon}</span>}
        {children}
      </h2>
      {action}
    </div>
  );
}
