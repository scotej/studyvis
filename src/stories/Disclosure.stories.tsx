import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, waitFor, within } from 'storybook/test'

import { Disclosure } from '@/components/Disclosure'
import { SettingsRow, SettingsSection } from '@/components/SettingsRow'

import { SettingsPage } from './settingsPage'

import { rowName } from './rowName'

const meta = {
  title: 'Components/Disclosure',
  component: Disclosure,
} satisfies Meta<typeof Disclosure>

export default meta
type Story = StoryObj<typeof meta>

// On a page with a dialogue box it is one of the page's rows: the cursor finds
// it, the box says what is inside, and the value tells you something while it is
// closed.
export const SettingsRowVariant: Story = {
  parameters: { layout: 'fullscreen' },
  args: {
    summary: 'Signaling relays',
    value: '7 of 9 connected',
    help: 'StudyVis finds your friends through these relays.',
    summaryClassName: 'min-h-12.5 text-base font-medium',
    children: <SettingsRow label="Revealed row" help="Only here while open." />,
  },
  render: (args) => (
    <SettingsPage page="network">
      <SettingsSection heading="Network" hideHeading>
        <SettingsRow label="Row above" help="The arrow keys move past it." />
        <Disclosure {...args} />
        <SettingsRow label="Row below" help="The arrow keys move past it." />
      </SettingsSection>
    </SettingsPage>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.queryByText('Revealed row')).toBeNull()

    // Down from the row above, then right to open it, as with a switch.
    rowName(canvasElement, 'Row above').focus()
    await userEvent.keyboard('{ArrowDown}{ArrowRight}')
    await expect(await canvas.findByText('Revealed row')).toBeVisible()
    await userEvent.keyboard('{ArrowLeft}')
    await waitFor(() => expect(canvas.queryByText('Revealed row')).toBeNull())
    // Enter on the name opens it too, and only once.
    await userEvent.keyboard('{Enter}')
    await expect(await canvas.findByText('Revealed row')).toBeVisible()
  },
}

// Away from a dialogue box, the help sits under the name.
export const Plain: Story = {
  args: {
    defaultOpen: true,
    summary: 'Other addresses',
    help: 'For a phone on a different network.',
    summaryClassName: 'text-sm font-medium',
    children: (
      <p className="mt-3 text-sm text-text-secondary">Revealed content.</p>
    ),
  },
}
