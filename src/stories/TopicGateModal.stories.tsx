import type { Meta, StoryObj } from '@storybook/react-vite'
import { userEvent, within } from 'storybook/test'

import { TopicGateModal } from '@/features/session/TopicGateModal'

// V2-P9 — the question before a session with AI on.
const meta = {
  title: 'Session/TopicGateModal',
  component: TopicGateModal,
  args: { open: true, onSubmit: () => {}, onCancel: () => {} },
} satisfies Meta<typeof TopicGateModal>

export default meta
type Story = StoryObj<typeof meta>

export const Empty: Story = {}

export const Filled: Story = {
  play: async () => {
    const field = await within(document.body).findByRole('textbox')
    await userEvent.type(field, 'Linear algebra')
  },
}
