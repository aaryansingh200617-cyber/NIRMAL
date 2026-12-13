import * as D from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

export function DialogContent({ title, description, children, className }: { title: string; description?: string; children: ReactNode; className?: string }) {
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-[1100] bg-ink/40 transition-opacity duration-200" />
      <D.Content className={cn('fixed left-1/2 top-1/2 z-[1101] max-h-[88vh] w-[calc(100%-1.5rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-card bg-surface p-4 shadow-xl transition-opacity duration-200 sm:w-[calc(100%-2rem)] sm:p-6', className)} {...(description ? {} : { 'aria-describedby': undefined })}>
        <div className="mb-3 flex items-start justify-between gap-3">
          <D.Title className="text-lg font-semibold">{title}</D.Title>
          <D.Close className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-mint" aria-label="Close"><X className="size-5" /></D.Close>
        </div>
        {description && <D.Description className="mb-3 text-sm text-muted">{description}</D.Description>}
        {children}
      </D.Content>
    </D.Portal>
  );
}
