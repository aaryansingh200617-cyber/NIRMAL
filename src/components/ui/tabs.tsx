import * as T from '@radix-ui/react-tabs';
import type { ComponentProps } from 'react';
import { cn } from '@/utils/cn';

export const Tabs = T.Root;
export const TabsList = ({ className, ...p }: ComponentProps<typeof T.List>) => <T.List className={cn('inline-flex flex-wrap gap-1 rounded-2xl bg-bg p-1', className)} {...p} />;
export const TabsTrigger = ({ className, ...p }: ComponentProps<typeof T.Trigger>) => (
  <T.Trigger className={cn('min-h-9 rounded-xl px-3 text-sm font-medium text-muted data-[state=active]:bg-surface data-[state=active]:text-ink data-[state=active]:shadow-card', className)} {...p} />
);
export const TabsContent = T.Content;

/** A small either/or control that filters the content beside it (not a tab panel). */
export function Segmented<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: readonly (readonly [T, string])[] }) {
  return (
    <div role="group" aria-label={label} className="inline-flex flex-wrap gap-1 rounded-2xl bg-bg p-1">
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)} className={cn('min-h-9 rounded-xl px-3 text-sm font-medium', v === value ? 'bg-surface text-ink shadow-card' : 'text-muted')}>{text}</button>
      ))}
    </div>
  );
}
