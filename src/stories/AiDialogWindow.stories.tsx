import type { Meta, StoryObj } from '@storybook/react-vite'

import { AiDialogWindow, type AiDialogRuntime } from '@/features/ai'
import type { AgentReply } from '@/features/ai'
import { strings } from '@/strings'

const noopRuntime: AiDialogRuntime = {
  listen: async () => () => {},
  emit: async () => {},
  close: async () => {},
  now: () => Date.now(),
}

const context = {
  sessionKey: 'deadbeef',
  declaredTopic: 'Studying',
  modelId: 'ggml-org/Qwen2.5-VL-3B-Instruct-GGUF',
  recentAuditKinds: ['joined', 'pomodoro_start'],
}

const meta = {
  title: 'Features/AiDialogWindow',
  component: AiDialogWindow,
  parameters: { layout: 'fullscreen' },
  args: {
    initialContext: context,
    runtime: noopRuntime,
  },
} satisfies Meta<typeof AiDialogWindow>

export default meta
type Story = StoryObj<typeof meta>

export const Idle: Story = {}

export const Typing: Story = {
  args: {
    forceState: {
      text: '5 minute water break',
      pending: false,
      response: null,
    },
  },
}

export const Pending: Story = {
  args: {
    forceState: {
      text: '5 minute water break',
      pending: true,
      response: null,
    },
  },
}

export const Response: Story = {
  args: {
    forceState: {
      text: '',
      pending: false,
      response: {
        text: "You're 28 min in. A short break sounds reasonable.",
        tone: 'neutral',
      },
    },
  },
}

export const BreakApproved: Story = {
  args: {
    forceState: {
      text: '',
      pending: false,
      response: {
        text: strings.ai.breakReasons.approved('5 min'),
        tone: 'approved',
      },
    },
  },
}

export const BreakDenied: Story = {
  args: {
    forceState: {
      text: '',
      pending: false,
      response: {
        text: strings.ai.breakReasons.cooldown(18),
        tone: 'denied',
      },
    },
  },
}

// Nothing was decided, so it doesn't say no.
export const Failed: Story = {
  args: {
    forceState: {
      text: '5 minute water break',
      pending: false,
      response: { text: strings.ai.agent.sidecarOff, tone: 'error' },
    },
  },
}

// The window can't grow, so a long answer scrolls under the prompt line.
export const LongAnswer: Story = {
  args: {
    forceState: {
      text: '',
      pending: false,
      response: {
        text: 'Eigenvectors are the directions a matrix only stretches. Pick a vector, multiply it by the matrix, and look at whether it still points the same way. If it does, the amount it stretched by is the eigenvalue. Start with the characteristic polynomial, solve it for the eigenvalues, then put each one back to find its vectors. Try the two by two case in your notes first, and check your answer by multiplying it out.',
        tone: 'neutral',
      },
    },
  },
}

// Drives the live submit path with a canned agent reply so the story
// demonstrates the request → response transition without needing a
// sidecar. Click Enter (or the form-submit) inside the story to see it.
export const LiveTopicChange: Story = {
  args: {
    handle: async (): Promise<AgentReply> => ({
      intent: 'topic_change',
      payload: { new_topic: 'Coding' },
      reply_text: 'Topic updated to Coding.',
    }),
  },
}
