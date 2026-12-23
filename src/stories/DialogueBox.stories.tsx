import type { Meta, StoryObj } from '@storybook/react-vite'

import { DialogueBox, DialogueText } from '@/components/DialogueBox'
import { Button } from '@/components/ui/button'

const meta = {
  title: 'Components/DialogueBox',
  component: DialogueBox,
  parameters: { layout: 'padded' },
  decorators: [
    (Story) => (
      <div className="mx-auto max-w-3xl">
        <Story />
      </div>
    ),
  ],
  args: { sprite: 'friends', children: null },
} satisfies Meta<typeof DialogueBox>

export default meta
type Story = StoryObj<typeof meta>

// The first sentence says what happens to you; the rest is the detail.
export const Default: Story = {
  args: {
    children: (
      <DialogueText text="Alice is available. Invite them to start a session." />
    ),
  },
}

export const OneSentence: Story = {
  args: {
    sprite: 'settings',
    children: <DialogueText text="Point at a setting to see what it does." />,
  },
}

// A control that answers the box.
export const WithAction: Story = {
  args: {
    sprite: 'sessions',
    children: (
      <DialogueText
        text="Your session is still open."
        detail="Linear algebra, started 12 minutes ago."
      />
    ),
    action: <Button>Rejoin</Button>,
  },
}

export const LongText: Story = {
  args: {
    sprite: 'shield',
    children: (
      <DialogueText text="These 24 words are the only way to get your identity back. Write them on paper and keep it somewhere safe. StudyVis has no cloud copy, no account and no reset link, so losing this computer and the words means losing your friends list too." />
    ),
  },
}
