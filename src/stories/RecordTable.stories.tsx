import type { Meta, StoryObj } from '@storybook/react-vite'
import { userEvent, within } from 'storybook/test'

import { CursorHelp, CursorScope } from '@/components/CursorScope'
import {
  RecordCell,
  RecordGroup,
  RecordRow,
  RecordTable,
} from '@/components/RecordTable'

const PARTNERS = [
  { name: 'Alice', sessions: 19 },
  { name: 'Bo', sessions: 12 },
  { name: 'Mei', sessions: 3 },
]

const meta = {
  title: 'Components/RecordTable',
  component: RecordTable,
  parameters: { layout: 'padded' },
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
  args: { columns: [] },
} satisfies Meta<typeof RecordTable>

export default meta
type Story = StoryObj<typeof meta>

// A number drawn as a bar too. The second row has the cursor.
export const WithBars: Story = {
  render: () => (
    <RecordTable
      aria-label="Top study partners"
      columns={[{ label: 'Friend' }, { label: 'Sessions', numeric: true }]}
    >
      <RecordGroup>
        {PARTNERS.map((p) => (
          <RecordRow
            key={p.name}
            name={p.name}
            help="Sessions you were both in, over your whole history."
          >
            <RecordCell numeric share={p.sessions / PARTNERS[0].sessions}>
              {p.sessions}
            </RecordCell>
          </RecordRow>
        ))}
      </RecordGroup>
    </RecordTable>
  ),
  play: async ({ canvasElement }) => {
    await userEvent.hover(within(canvasElement).getByText('Bo'))
  },
}

// Rows that belong to different people, under the same headings.
export const Grouped: Story = {
  render: () => (
    <RecordTable
      aria-label="Timeline"
      columns={[{ label: 'When' }, { label: 'What happened' }]}
    >
      {['You', 'Alice'].map((who) => (
        <RecordGroup key={who} title={who} columnCount={2}>
          <RecordRow name="00:00">
            <RecordCell className="w-full">joined</RecordCell>
          </RecordRow>
          <RecordRow name="25:00">
            <RecordCell className="w-full">left</RecordCell>
          </RecordRow>
        </RecordGroup>
      ))}
    </RecordTable>
  ),
}
