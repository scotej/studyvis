import * as React from 'react'

import { cn } from '@/lib/utils'

function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        'pixel-notch h-9 w-full min-w-0 bg-bg-sunk px-3 py-1 text-sm text-text-primary outline-none edge-border-default selection:bg-accent-default selection:text-text-inverse file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-text-primary placeholder:text-text-muted hover:edge-border-strong focus-visible:edge-accent-cursor disabled:cursor-not-allowed disabled:bg-bg-disabled disabled:text-text-disabled disabled:edge-border-subtle aria-invalid:edge-status-alerted aria-invalid:focus-visible:edge-accent-cursor',
        className
      )}
      {...props}
    />
  )
}

export { Input }
