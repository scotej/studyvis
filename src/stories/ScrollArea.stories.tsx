import type { Meta, StoryObj } from '@storybook/react-vite'

import { ScrollArea } from '@/components/ui/scroll-area'

const meta = {
  title: 'UI/ScrollArea',
  component: ScrollArea,
  parameters: { layout: 'centered' },
} satisfies Meta<typeof ScrollArea>

export default meta
type Story = StoryObj<typeof meta>

const items = Array.from({ length: 30 }, (_, i) => ({
  name: ['Alice joined', 'Bo started a break', 'You shared a screen'][i % 3],
  when: `${i + 1}m ago`,
}))

export const Default: Story = {
  render: () => (
    <ScrollArea className="h-64 w-80 pixel-notch bg-bg-surface [--step:3px]">
      <ul className="flex flex-col gap-2.5 p-4 text-sm">
        {items.map(({ name, when }) => (
          <li key={when} className="flex justify-between gap-4">
            <span className="text-text-primary">{name}</span>
            <span className="text-text-muted tabular-nums">{when}</span>
          </li>
        ))}
      </ul>
    </ScrollArea>
  ),
}
