import type { Meta, StoryObj } from '@storybook/react-vite'
import { MicIcon } from 'lucide-react'
import { expect, userEvent, within } from 'storybook/test'

import { Button } from '@/components/ui/button'

const meta = {
  title: 'UI/Button',
  component: Button,
  parameters: { layout: 'centered' },
  args: { children: 'Button' },
  argTypes: {
    variant: {
      control: 'select',
      options: [
        'default',
        'secondary',
        'destructive',
        'outline',
        'ghost',
        'jagged',
        'link',
      ],
    },
    size: {
      control: 'select',
      options: [
        'default',
        'xs',
        'sm',
        'lg',
        'icon',
        'icon-xs',
        'icon-sm',
        'icon-lg',
      ],
    },
  },
} satisfies Meta<typeof Button>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Secondary: Story = { args: { variant: 'secondary' } }
export const Ghost: Story = { args: { variant: 'ghost' } }
export const Destructive: Story = { args: { variant: 'destructive' } }
export const Outline: Story = { args: { variant: 'outline' } }
export const Link: Story = { args: { variant: 'link' } }

// A lone button beside a page title.
export const Jagged: Story = {
  args: { variant: 'jagged', children: 'Export report' },
}

// A toggle that is on. The blue fill comes from `aria-pressed`.
export const Pressed: Story = {
  args: { variant: 'outline', 'aria-pressed': true, children: 'Always on' },
}

// The open one of a few views. The blue fill comes from `aria-current`.
export const Current: Story = {
  render: () => (
    <nav aria-label="Range" className="flex gap-1.5">
      <Button variant="outline" aria-current="true">
        Week
      </Button>
      <Button variant="outline">Month</Button>
      <Button variant="outline">Year</Button>
    </nav>
  ),
}

// Gold is keyboard focus, on a framed button and on the filled one.
export const KeyboardFocus: Story = {
  args: { children: 'Start session' },
  play: async ({ canvasElement }) => {
    await userEvent.tab()
    await expect(within(canvasElement).getByRole('button')).toHaveFocus()
  },
}

export const SmallSize: Story = { args: { size: 'sm' } }
export const LargeSize: Story = { args: { size: 'lg' } }
export const IconSize: Story = {
  args: { size: 'icon', 'aria-label': 'Microphone', children: <MicIcon /> },
}

const VARIANTS = [
  'default',
  'outline',
  'destructive',
  'ghost',
  'jagged',
  'link',
] as const

export const AllVariants: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      {VARIANTS.map((variant) => (
        <Button key={variant} variant={variant}>
          {variant}
        </Button>
      ))}
    </div>
  ),
}

export const AllDisabled: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      {VARIANTS.filter((variant) => variant !== 'link').map((variant) => (
        <Button key={variant} variant={variant} disabled>
          {variant}
        </Button>
      ))}
    </div>
  ),
}

export const AllSizes: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="outline" size="xs">
        Extra small
      </Button>
      <Button variant="outline" size="sm">
        Small
      </Button>
      <Button variant="outline">Default</Button>
      <Button variant="outline" size="lg">
        Large
      </Button>
      <Button variant="outline" size="icon-xs" aria-label="Microphone, tiny">
        <MicIcon />
      </Button>
      <Button variant="outline" size="icon-sm" aria-label="Microphone, small">
        <MicIcon />
      </Button>
      <Button variant="outline" size="icon" aria-label="Microphone">
        <MicIcon />
      </Button>
      <Button variant="outline" size="icon-lg" aria-label="Microphone, large">
        <MicIcon />
      </Button>
    </div>
  ),
}
