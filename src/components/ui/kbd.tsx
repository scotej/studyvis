import * as React from 'react'

import { cn } from '@/lib/utils'

function Kbd({ className, ...props }: React.ComponentProps<'kbd'>) {
  return (
    <kbd
      data-slot="kbd"
      className={cn(
        'pixel-notch inline-flex h-6.5 min-w-6.5 items-center justify-center bg-bg-key px-2 pb-1 font-sans text-xs leading-none font-semibold text-text-primary pixel-key',
        className
      )}
      {...props}
    />
  )
}

export { Kbd }
