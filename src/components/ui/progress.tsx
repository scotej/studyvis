'use client'

import * as React from 'react'
import { Progress as ProgressPrimitive } from 'radix-ui'

import { cn } from '@/lib/utils'

function Progress({
  className,
  value,
  ...props
}: React.ComponentProps<typeof ProgressPrimitive.Root>) {
  return (
    <ProgressPrimitive.Root
      data-slot="progress"
      value={value}
      className={cn(
        'relative h-1.5 w-full overflow-hidden bg-border-subtle',
        className
      )}
      {...props}
    >
      <ProgressPrimitive.Indicator
        data-slot="progress-indicator"
        className="h-full w-full flex-1 bg-accent-default transition-transform duration-base ease-step"
        style={{
          transform: `translateX(-${100 - Math.min(100, Math.max(0, value ?? 0))}%)`,
        }}
      />
    </ProgressPrimitive.Root>
  )
}

export { Progress }
