import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, within } from 'storybook/test'

import {
  SessionOverlayWindow,
  type SessionOverlayRuntime,
} from '@/features/session/SessionOverlayWindow'
import {
  SESSION_OVERLAY_WINDOW_WIDTH,
  type SessionOverlayTone,
} from '@/features/session/sessionOverlay'
import { strings } from '@/strings'

const runtime: SessionOverlayRuntime = {
  listen: async () => () => {},
  emit: async () => {},
  close: async () => {},
}

const meta = {
  title: 'Features/SessionOverlayWindow',
  component: SessionOverlayWindow,
  decorators: [
    (Story) => (
      <div style={{ width: SESSION_OVERLAY_WINDOW_WIDTH }}>
        <Story />
      </div>
    ),
  ],
  parameters: { layout: 'centered' },
} satisfies Meta<typeof SessionOverlayWindow>

export default meta
type Story = StoryObj<typeof meta>

function snapshot(tone: SessionOverlayTone, body?: string) {
  return {
    item: {
      id: tone,
      title:
        tone === 'neutral'
          ? 'Notes'
          : tone === 'warning'
            ? 'Heads up, looking off-task.'
            : 'Off task',
      body:
        body ??
        (tone === 'neutral'
          ? 'Sam: I will be back in five minutes.'
          : 'The current screen does not appear related to the study topic.'),
      tone,
      category: tone === 'neutral' ? ('chat' as const) : undefined,
      createdAt: Date.now(),
      expiresAt: Date.now() + 60_000,
    },
    queued: 0,
  }
}

export const Message: Story = {
  args: { initialSnapshot: snapshot('neutral'), runtime },
}

// An app notice that isn't a message, such as a friend joining.
export const Notice: Story = {
  args: {
    initialSnapshot: {
      item: {
        ...snapshot('neutral').item,
        title: 'StudyVis',
        body: 'Alice joined the session.',
        category: undefined,
      },
      queued: 0,
    },
    runtime,
  },
}

export const Warning: Story = {
  args: { initialSnapshot: snapshot('warning'), runtime },
}

export const Alert: Story = {
  args: { initialSnapshot: snapshot('alerted'), runtime },
}

export const LongMessage: Story = {
  args: {
    initialSnapshot: snapshot(
      'warning',
      [
        'The current screen does not appear related to the study topic.',
        'This explanation deliberately spans several lines to exercise the same variable-length content that previously overflowed the fixed-height notification window.',
        'The card should grow naturally until its bounded, keyboard-scrollable body region is reached.',
      ].join('\n\n')
    ),
    runtime,
  },
}

// The window floats over whatever app is open: nothing may show around the
// frame, and the words have to read on any background.
export const OverAnotherApp: Story = {
  args: { initialSnapshot: snapshot('alerted'), runtime },
  decorators: [
    (Story) => (
      <div className="bg-text-primary">
        <Story />
      </div>
    ),
  ],
}

export const CloseButton: Story = {
  args: { initialSnapshot: snapshot('neutral'), runtime },
  play: async ({ canvasElement }) => {
    const close = within(canvasElement).getByRole('button', {
      name: strings.common.actions.close,
    })
    close.focus()
    await expect(close).toHaveFocus()
  },
}
