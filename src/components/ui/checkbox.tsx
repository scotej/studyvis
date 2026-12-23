import * as React from 'react'
import { Checkbox as CheckboxPrimitive } from 'radix-ui'

import { cn } from '@/lib/utils'

function Checkbox({
  className,
  ...props
}: React.ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        'peer pixel-notch size-5 shrink-0 bg-bg-sunk outline-none edge-status-offline hover:edge-border-strong focus-visible:edge-accent-cursor disabled:cursor-not-allowed disabled:bg-bg-disabled disabled:edge-border-subtle data-[state=checked]:bg-accent-default data-[state=checked]:text-text-inverse data-[state=checked]:edge-none data-[state=checked]:focus-visible:pixel-focus-fill',
        className
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="flex items-center justify-center text-current"
      >
        <span className="pixel-tick" />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  )
}

export { Checkbox }
