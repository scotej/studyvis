import type { Meta, StoryObj } from '@storybook/react-vite'

import { AiResponseBubble } from '@/components/AiResponseBubble'
import { strings } from '@/strings'

const meta = {
  title: 'Components/AiResponseBubble',
  component: AiResponseBubble,
  parameters: { layout: 'centered' },
  args: { text: strings.ai.breakReasons.approved('5 min'), tone: 'approved' },
  decorators: [
    (Story) => (
      <div className="pixel-box w-96 px-3">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof AiResponseBubble>

export default meta
type Story = StoryObj<typeof meta>

export const Approved: Story = {
  args: { tone: 'approved' },
}

export const Denied: Story = {
  args: {
    tone: 'denied',
    text: strings.ai.breakReasons.cooldown(18),
  },
}

export const Neutral: Story = {
  args: {
    tone: 'neutral',
    text: strings.ai.agent.topicUpdated('Coding'),
  },
}

export const Failed: Story = {
  args: {
    tone: 'error',
    text: strings.ai.agent.timeout,
  },
}
