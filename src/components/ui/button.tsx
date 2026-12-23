import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { Slot } from 'radix-ui'

import { cn } from '@/lib/utils'

// Frames are inset and corners are stepped, so focus is the frame turning gold.
const framed =
  'pixel-notch bg-bg-sunk text-text-secondary edge-border-default hover:text-text-primary hover:edge-border-strong focus-visible:edge-accent-cursor aria-invalid:edge-status-alerted disabled:bg-bg-disabled disabled:text-text-disabled disabled:edge-border-subtle'

// One of a few views, or a control that is on. The frame shows it's a choice.
const chosen =
  'aria-pressed:bg-bg-selection aria-pressed:text-accent-value aria-pressed:edge-border-selection aria-pressed:focus-visible:edge-accent-cursor aria-[current=true]:bg-bg-selection aria-[current=true]:text-accent-value aria-[current=true]:edge-border-selection aria-[current=true]:focus-visible:edge-accent-cursor'

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 text-sm font-medium whitespace-nowrap outline-none disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        // The one main action of a screen.
        default:
          'pixel-notch bg-accent-default font-semibold text-text-inverse pixel-bevel hover:bg-accent-hover focus-visible:pixel-focus-fill disabled:bg-bg-disabled disabled:text-text-disabled disabled:edge-border-subtle',
        // Something that can't be undone.
        destructive: cn(
          framed,
          'text-status-alerted hover:bg-bg-danger hover:text-status-alerted hover:edge-status-alerted'
        ),
        outline: cn(framed, chosen),
        secondary: cn(framed, chosen),
        // A lone button beside a page title.
        jagged:
          'pixel-ring text-text-secondary edge-border-default hover:text-text-primary hover:edge-border-strong focus-visible:edge-accent-cursor disabled:text-text-disabled disabled:edge-border-subtle',
        // No frame until it is used: icons in a bar, and quiet ways out.
        ghost: cn(
          'pixel-notch text-text-muted hover:bg-bg-selection hover:text-text-primary focus-visible:text-text-primary focus-visible:edge-accent-cursor disabled:text-text-disabled',
          chosen
        ),
        link: 'text-accent-value underline-offset-4 outline-offset-2 outline-accent-cursor hover:underline focus-visible:outline-2 focus-visible:outline-solid',
      },
      size: {
        default: 'h-9.5 px-4 has-[>svg]:px-3',
        xs: "h-7 gap-1 px-2 text-xs has-[>svg]:px-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        sm: 'h-8.5 gap-1.5 px-3 has-[>svg]:px-2.5',
        lg: 'h-11 px-6 text-base has-[>svg]:px-4',
        icon: 'size-9.5',
        'icon-xs': "size-7 [&_svg:not([class*='size-'])]:size-3.5",
        'icon-sm': 'size-8.5',
        'icon-lg': 'size-11',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
)

function Button({
  className,
  variant = 'default',
  size = 'default',
  asChild = false,
  ...props
}: React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : 'button'

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
