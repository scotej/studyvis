import * as React from 'react'
import { Switch as SwitchPrimitive } from 'radix-ui'

import { cn } from '@/lib/utils'
import { strings } from '@/strings'

// On is a solid track and off is hollow, and the word says it too, so the two
// differ without color. `sm` drops the word, for a switch with its own caption.
function Switch({
  className,
  size = 'default',
  ...props
}: React.ComponentProps<typeof SwitchPrimitive.Root> & {
  size?: 'sm' | 'default'
}) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      data-size={size}
      className={cn(
        'peer group/switch inline-flex h-8.5 shrink-0 items-center justify-end gap-2.5 text-sm font-semibold text-accent-value outline-none data-[state=unchecked]:text-text-off disabled:cursor-not-allowed disabled:text-text-disabled',
        className
      )}
      {...props}
    >
      {size === 'default' ? (
        <>
          <span className="group-data-[state=unchecked]/switch:hidden">
            {strings.common.on}
          </span>
          <span className="group-data-[state=checked]/switch:hidden">
            {strings.common.off}
          </span>
        </>
      ) : null}
      <span className="pixel-notch relative block h-4.5 w-8.5 shrink-0 group-focus-visible/switch:edge-accent-cursor group-data-[state=checked]/switch:bg-accent-default group-data-[state=checked]/switch:group-hover/switch:edge-text-primary group-data-[state=checked]/switch:group-focus-visible/switch:pixel-focus-fill group-data-[state=unchecked]/switch:edge-status-offline group-data-[state=unchecked]/switch:group-hover/switch:edge-text-primary group-data-[state=unchecked]/switch:group-focus-visible/switch:edge-accent-cursor group-disabled/switch:opacity-60">
        <SwitchPrimitive.Thumb
          data-slot="switch-thumb"
          className="pointer-events-none absolute data-[state=checked]:top-1 data-[state=checked]:right-1 data-[state=checked]:size-2.5 data-[state=checked]:bg-text-inverse data-[state=unchecked]:top-1.25 data-[state=unchecked]:left-1.25 data-[state=unchecked]:size-2 data-[state=unchecked]:bg-status-offline"
        />
      </span>
    </SwitchPrimitive.Root>
  )
}

export { Switch }
