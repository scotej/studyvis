import { useState } from 'react'
import { expect, userEvent, waitFor, within } from 'storybook/test'
import { BreakCountdownBadge } from '@/components/BreakCountdownBadge'
import type { Meta, StoryObj } from '@storybook/react-vite'

import { SessionTimer } from '@/components/SessionTimer'
import type { PomodoroPreset } from '@/lib/pomodoro-types'
import { strings } from '@/strings'

const NOW = Date.now()

const meta = {
  title: 'Components/SessionTimer',
  component: SessionTimer,
  parameters: { layout: 'centered' },
  args: {
    phase: 'idle',
    preset: null,
    endsAt: null,
    iAmBroadcaster: false,
    broadcasterName: null,
    onStart: () => {},
    onStop: () => {},
  },
} satisfies Meta<typeof SessionTimer>

export default meta
type Story = StoryObj<typeof meta>

export const Idle: Story = {}

export const ActiveWork25Self: Story = {
  args: {
    phase: 'work-25',
    preset: '25/5',
    endsAt: NOW + 18 * 60_000,
    iAmBroadcaster: true,
    broadcasterName: 'you',
  },
}

export const ActiveRest5Peer: Story = {
  args: {
    phase: 'rest-5',
    preset: '25/5',
    endsAt: NOW + 3 * 60_000,
    iAmBroadcaster: false,
    broadcasterName: 'Alice',
  },
}

export const ActiveWork50Peer: Story = {
  args: {
    phase: 'work-50',
    preset: '50/10',
    endsAt: NOW + 42 * 60_000,
    iAmBroadcaster: false,
    broadcasterName: 'Bo',
  },
}

// N5 — an active custom split (45/15). Labels as Focus/Break like the legacy
// presets; the exact minutes ride in the snapshot, not the phase name.
export const ActiveCustomSelf: Story = {
  args: {
    phase: 'work-custom',
    preset: 'custom',
    endsAt: NOW + 40 * 60_000,
    iAmBroadcaster: true,
    broadcasterName: 'you',
  },
}

// The menu, with the cursor on the row under the mouse and the fields that
// Custom opens.
export const MenuOpen: Story = {
  // The button sits at the foot of the session, so the menu opens upward.
  render: (args) => (
    <div className="flex h-110 w-90 items-end justify-end">
      <SessionTimer {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await userEvent.click(
      await within(canvasElement).findByRole('button', {
        name: strings.pomodoro.triggerIdleAriaLabel,
      })
    )
    const menu = await within(document.body).findByRole('dialog', {
      name: strings.pomodoro.controlsAriaLabel,
    })
    await userEvent.click(within(menu).getByRole('radio', { name: /Custom/ }))
    await expect(
      within(menu).getByRole('spinbutton', {
        name: strings.pomodoro.custom.workAriaLabel,
      })
    ).toBeVisible()
  },
}

// The game clock, for the person who can stop it.
export const ClockOpen: Story = {
  args: ActiveWork25Self.args,
  play: async ({ canvasElement }) => {
    await userEvent.click(
      await within(canvasElement).findByRole('button', { name: /Pomodoro/ })
    )
    const menu = await within(document.body).findByRole('dialog', {
      name: strings.pomodoro.controlsAriaLabel,
    })
    // The menu fades in.
    await waitFor(() =>
      expect(
        within(menu).getByRole('button', { name: strings.pomodoro.stopCta })
      ).toBeVisible()
    )
  },
}

// Interactive: start + stop locally so the popover flow can be exercised
// in Storybook without wiring the real controller.
export const Interactive: Story = {
  render: () => {
    const [phase, setPhase] = useState<
      | 'idle'
      | 'work-25'
      | 'rest-5'
      | 'work-50'
      | 'rest-10'
      | 'work-custom'
      | 'rest-custom'
    >('idle')
    const [preset, setPreset] = useState<PomodoroPreset | null>(null)
    const [endsAt, setEndsAt] = useState<number | null>(null)
    return (
      <SessionTimer
        phase={phase}
        preset={preset}
        endsAt={endsAt}
        iAmBroadcaster={phase !== 'idle'}
        broadcasterName={phase === 'idle' ? null : 'you'}
        onStart={(args) => {
          setPreset(args.preset)
          if (args.preset === 'custom') {
            setPhase('work-custom')
            setEndsAt(Date.now() + args.workMs)
            return
          }
          setPhase(args.preset === '25/5' ? 'work-25' : 'work-50')
          const work = args.preset === '25/5' ? 25 : 50
          setEndsAt(Date.now() + work * 60_000)
        }}
        onStop={() => {
          setPhase('idle')
          setPreset(null)
          setEndsAt(null)
        }}
      />
    )
  },
}

export const CompanionMonotonicClock: Story = {
  args: {
    phase: 'work-25',
    preset: '25/5',
    endsAt: 1_505_000,
    now: () => 5000,
  },
  render: (args) => (
    <>
      <SessionTimer {...args} />
      <BreakCountdownBadge endsAt={305_000} now={() => 5000} />
    </>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByText('25:00')).toBeInTheDocument()
    await expect(
      canvas.getByText(strings.session.badges.breakRemaining('5:00'))
    ).toBeInTheDocument()
  },
}
