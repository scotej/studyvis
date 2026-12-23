import type { Meta, StoryObj } from '@storybook/react-vite'
import { userEvent, within } from 'storybook/test'

import { CursorHelp, CursorScope } from '@/components/CursorScope'
import { ChartTooltip, StatSection } from '@/features/stats/StatSection'
import { StatsSkeleton } from '@/features/stats/StatsSkeleton'

const meta = {
  title: 'Features/Stats/StatSection',
  component: StatSection,
  parameters: { layout: 'padded' },
  args: {
    title: 'Study minutes · last 30 days',
    help: 'One bar for each day. Point at a bar for its minutes.',
    aside: 'Studied 27 of the last 30 days',
    children: <ChartTooltip title="Tue, May 12, 2026" value="75 minutes" />,
  },
} satisfies Meta<typeof StatSection>

export default meta
type Story = StoryObj<typeof meta>

// No dialogue box, so the explanation sits under the title.
export const ExplainedInPlace: Story = {}

export const WithCursor: Story = {
  decorators: [
    (Story) => (
      <CursorScope>
        <div className="flex flex-col gap-8 px-6 py-4">
          <Story />
          <CursorHelp idle="Point at a row to find out more." sprite="stats" />
        </div>
      </CursorScope>
    ),
  ],
  play: async ({ canvasElement, args }) => {
    await userEvent.hover(within(canvasElement).getByText(args.title))
  },
}

// What the page shows while its numbers load.
export const Loading: Story = {
  render: () => <StatsSkeleton label="Loading stats" />,
}
