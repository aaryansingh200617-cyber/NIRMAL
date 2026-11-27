import * as SwitchPrimitive from '@radix-ui/react-switch';
import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';
import { cn } from '@/utils/cn';

const field = 'min-h-10 w-full rounded-xl border border-line bg-surface px-3 text-sm text-ink placeholder:text-muted';

export const Input = ({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) => <input className={cn(field, className)} {...p} />;

export function Field({ label, hint, children }: { label: string; hint?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      {children(id)}
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function Select<T extends string>({ value, onValue, options, className, ...p }: Omit<SelectHTMLAttributes<HTMLSelectElement>, 'onChange' | 'value'> & { value: T; onValue: (v: T) => void; options: readonly (readonly [T, string])[] }) {
  return (
    <select className={cn(field, 'pr-8', className)} value={value} onChange={(e) => onValue(e.target.value as T)} {...p}>
      {options.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
    </select>
  );
}

export function Switch({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4">
      <label htmlFor={id} className="text-sm">
        <span className="font-medium">{label}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </label>
      <SwitchPrimitive.Root id={id} checked={checked} onCheckedChange={onChange} className="relative h-6 w-11 shrink-0 rounded-full bg-[#93a59d] transition-colors data-[state=checked]:bg-primary">
        <SwitchPrimitive.Thumb className="block size-5 translate-x-0.5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-[1.375rem]" />
      </SwitchPrimitive.Root>
    </div>
  );
}

/** A group of toggle buttons (single or multiple choice). */
export function Chips<T extends string>({ legend, options, selected, onToggle }: { legend: string; options: readonly (readonly [T, string])[]; selected: readonly T[]; onToggle: (v: T) => void }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(([v, label]) => {
          const on = selected.includes(v);
          return (
            <button key={v} type="button" aria-pressed={on} onClick={() => onToggle(v)} className={cn('min-h-9 rounded-full border px-3 py-1 text-sm', on ? 'border-primary bg-primary text-white' : 'border-line bg-surface hover:bg-mint/50')}>
              {on && <span aria-hidden>✓ </span>}{label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
