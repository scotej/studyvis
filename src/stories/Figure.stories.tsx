import type { Meta, StoryObj } from '@storybook/react-vite'
import { userEvent, within } from 'storybook/test'

import { CursorHelp, CursorScope } from '@/components/CursorScope'
import { Figure } from '@/components/Figure'

const meta = {
  title: 'Components/Figure',
  component: Figure,
  parameters: { layout: 'padded' },
  args: { value: '25', unit: 'min', label: 'Studied' },
} satisfies Meta<typeof Figure>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

// Without a dialogue box on the page, the explanation goes under the label.
export const ExplainedInPlace: Story = {
  args: {
    size: 'lg',
    value: '9',
    unit: 'days',
    label: 'Current streak',
    help: 'Days in a row with a session of at least 25 minutes.',
  },
}

// The second figure has the cursor, and a caveat that stays in view.
export const WithDialogueBox: Story = {
  render: () => (
    <CursorScope>
      <div className="flex flex-col gap-8 px-6 py-4">
        <div className="grid grid-cols-4 gap-8">
          <Figure
            size="lg"
            value="9"
            unit="days"
            label="Current streak"
            help="Days in a row with a session of at least 25 minutes."
          />
          <Figure
            size="lg"
            value="87"
            unit="/ 100"
            label="Average score"
            help="The average focus score of 2 sessions the AI scored."
            note="From 2 of 40 sessions"
          />
        </div>
        <CursorHelp idle="Point at a row to find out more." sprite="stats" />
      </div>
    </CursorScope>
  ),
  play: async ({ canvasElement }) => {
    await userEvent.hover(within(canvasElement).getByText('Average score'))
  },
}
