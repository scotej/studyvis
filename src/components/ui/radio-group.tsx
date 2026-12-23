import * as React from 'react'
import { RadioGroup as RadioGroupPrimitive } from 'radix-ui'

import { cn } from '@/lib/utils'

function RadioGroup({
  className,
  ...props
}: React.ComponentProps<typeof RadioGroupPrimitive.Root>) {
  return (
    <RadioGroupPrimitive.Root
      data-slot="radio-group"
      className={cn('grid gap-2', className)}
      {...props}
    />
  )
}

function RadioGroupItem({
  className,
  ...props
}: React.ComponentProps<typeof RadioGroupPrimitive.Item>) {
  return (
    <RadioGroupPrimitive.Item
      data-slot="radio-group-item"
      className={cn(
        'pixel-ring flex size-5 shrink-0 items-center justify-center outline-none edge-status-offline hover:edge-border-strong focus-visible:edge-accent-cursor disabled:cursor-not-allowed disabled:edge-border-subtle data-[state=checked]:edge-accent-default data-[state=checked]:focus-visible:edge-accent-cursor',
        className
      )}
      {...props}
    >
      <RadioGroupPrimitive.Indicator
        data-slot="radio-group-indicator"
        className="pixel-notch block size-2 bg-accent-default"
      />
    </RadioGroupPrimitive.Item>
  )
}

// Up to four named choices between two arrows. It is a radio group, so the
// arrow keys step through it; only the chosen name shows. The pointer arrows
// repeat what the keys do, so assistive tech skips them.
function Stepper<T extends string>({
  value,
  onValueChange,
  options,
  disabled,
  className,
  ...props
}: Omit<
  React.ComponentProps<typeof RadioGroupPrimitive.Root>,
  'value' | 'onValueChange' | 'defaultValue' | 'children' | 'orientation'
> & {
  value: T
  onValueChange: (value: T) => void
  options: ReadonlyArray<{ value: T; label: string }>
}) {
  const index = options.findIndex((option) => option.value === value)
  const step = (offset: number) => {
    const next = options[(index + offset + options.length) % options.length]
    if (next) onValueChange(next.value)
  }
  return (
    <RadioGroupPrimitive.Root
      data-slot="stepper"
      orientation="horizontal"
      value={value}
      onValueChange={(next) => onValueChange(next as T)}
      disabled={disabled}
      className={cn(
        // -mr-3 puts the arrow, not the space around it, on the right edge.
        'group/stepper -mr-3 grid h-8.5 w-49 grid-cols-[2rem_minmax(0,1fr)_2rem] items-center text-sm font-semibold text-accent-value data-[disabled]:text-text-disabled',
        className
      )}
      {...props}
    >
      <StepperArrow onClick={() => step(-1)} disabled={disabled} previous />
      <div className="pixel-notch relative h-full hover:bg-bg-selection hover:text-text-primary has-focus-visible:edge-accent-cursor">
        {options.map((option) => (
          <RadioGroupPrimitive.Item
            key={option.value}
            value={option.value}
            // The chosen name fills the box; a click on it moves on, like a
            // click on the row does.
            onClick={
              option.value === value
                ? (event) => {
                    event.preventDefault()
                    step(1)
                  }
                : undefined
            }
            className="absolute inset-0 flex items-center justify-center truncate outline-none data-[state=unchecked]:pointer-events-none data-[state=unchecked]:opacity-0"
          >
            {option.label}
          </RadioGroupPrimitive.Item>
        ))}
      </div>
      <StepperArrow
        onClick={() => step(1)}
        disabled={disabled}
        data-stepper-next
      />
    </RadioGroupPrimitive.Root>
  )
}

function StepperArrow({
  previous = false,
  ...props
}: React.ComponentProps<'button'> & { previous?: boolean }) {
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-hidden="true"
      className="pixel-notch flex h-full items-center justify-center text-status-offline group-hover/stepper:text-accent-value hover:bg-bg-selection hover:text-text-primary disabled:pointer-events-none"
      {...props}
    >
      <span className={cn('pixel-chevron', previous && 'rotate-180')} />
    </button>
  )
}

export { RadioGroup, RadioGroupItem, Stepper }
