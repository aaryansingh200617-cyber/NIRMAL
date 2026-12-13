import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/utils/cn';

const variants = cva(
  'inline-flex items-center justify-center gap-2 rounded-full font-medium transition-[background-color,color,transform] duration-150 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-primary text-white hover:bg-primary-dark',
        outline: 'border border-line bg-surface text-ink hover:bg-mint/50',
        secondary: 'bg-mint text-primary-dark hover:bg-mint/70',
        ghost: 'text-ink hover:bg-mint/60',
        danger: 'bg-danger-soft text-danger-ink border border-danger hover:bg-danger/30',
      },
      size: { default: 'min-h-10 px-4 py-2 text-sm', sm: 'min-h-8 px-3 py-1 text-sm', lg: 'min-h-12 px-6 text-base', icon: 'size-10' },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

export function Button({ className, variant, size, asChild, type, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof variants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : 'button';
  return <Comp className={cn(variants({ variant, size }), className)} type={asChild ? undefined : (type ?? 'button')} {...props} />;
}
