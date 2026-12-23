import * as React from 'react'

import { cn } from '@/lib/utils'

function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        'pixel-notch flex field-sizing-content min-h-16 w-full bg-bg-sunk px-3 py-2 text-sm text-text-primary outline-none edge-border-default placeholder:text-text-muted hover:edge-border-strong focus-visible:edge-accent-cursor disabled:cursor-not-allowed disabled:bg-bg-disabled disabled:text-text-disabled disabled:edge-border-subtle aria-invalid:edge-status-alerted aria-invalid:focus-visible:edge-accent-cursor',
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
