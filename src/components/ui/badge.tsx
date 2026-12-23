import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { Slot } from 'radix-ui'

import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'pixel-notch inline-flex w-fit shrink-0 items-center justify-center gap-1 px-2 pt-0.5 pb-0.75 text-2xs font-semibold whitespace-nowrap outline-none focus-visible:pixel-focus-fill [&>svg]:pointer-events-none [&>svg]:size-3',
  {
    variants: {
      variant: {
        // The one state that matters most.
        default:
          'bg-accent-default text-text-inverse [a&]:hover:bg-accent-hover',
        // Any other state.
        secondary:
          'bg-bg-selection text-text-primary edge-border-selection [a&]:hover:edge-border-strong',
        // A cost to know before choosing. Two words at most.
        cost: 'bg-accent-badge px-2.5 font-bold text-sprite-ink pixel-bevel-badge [--step:3px]',
        destructive: 'bg-bg-danger text-status-alerted edge-status-alerted',
        outline:
          'text-text-muted edge-border-default [a&]:hover:text-text-primary',
        ghost: 'text-text-muted [a&]:hover:text-text-primary',
        link: 'text-accent-value underline-offset-4 [a&]:hover:underline',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
)

function Badge({
  className,
  variant = 'default',
  asChild = false,
  ...props
}: React.ComponentProps<'span'> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : 'span'

  return (
    <Comp
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
