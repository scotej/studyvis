import type { Meta, StoryObj } from '@storybook/react-vite'

import { AuditLogRow } from '@/components/AuditLogRow'
import { tokens } from '@/design/tokens'

const NOW = 1_700_000_000_000

const meta = {
  title: 'Components/AuditLogRow',
  component: AuditLogRow,
  parameters: { layout: 'padded' },
  args: {
    name: 'Alice',
    description: 'joined',
    ts: NOW - 7_000,
    now: NOW,
  },
} satisfies Meta<typeof AuditLogRow>

export default meta
type Story = StoryObj<typeof meta>

export const Joined: Story = {
  render: (args) => (
    <ul className="m-0 list-none p-0">
      <AuditLogRow {...args} />
    </ul>
  ),
}

export const Left: Story = {
  args: { description: 'left', ts: NOW - 32_000 },
  render: (args) => (
    <ul className="m-0 list-none p-0">
      <AuditLogRow {...args} />
    </ul>
  ),
}

export const TookABreak: Story = {
  args: { description: 'took a break', ts: NOW - 4 * 60_000 },
  render: (args) => (
    <ul className="m-0 list-none p-0">
      <AuditLogRow {...args} />
    </ul>
  ),
}

export const StartedPomodoro: Story = {
  args: { description: 'started a Pomodoro', ts: NOW - 1_000 },
  render: (args) => (
    <ul className="m-0 list-none p-0">
      <AuditLogRow {...args} />
    </ul>
  ),
}

// One row for each tone: only the off-task event has a tile of its own color.
export const EveryTone: Story = {
  render: () => (
    <ul
      className="m-0 list-none bg-bg-side p-0"
      style={{ width: tokens.sizes.auditPanelWidth }}
    >
      {(
        [
          ['joined', 'joined'],
          ['set the topic', 'topic_set'],
          ['took a break', 'break_approved'],
          ['got a self-warning', 'ai_warning'],
          ['looking off-task', 'ai_alert'],
        ] as const
      ).map(([description, iconKind], index) => (
        <AuditLogRow
          key={iconKind}
          name="Alice"
          description={description}
          iconKind={iconKind}
          ts={NOW - (5 - index) * 60_000}
          now={NOW}
        />
      ))}
    </ul>
  ),
}

// Without a kind the row falls back to initials.
export const Stack: Story = {
  render: () => (
    <ul
      className="m-0 list-none bg-bg-side p-0"
      style={{ width: tokens.sizes.auditPanelWidth }}
    >
      <AuditLogRow
        name="You"
        description="joined"
        ts={NOW - 60_000}
        now={NOW}
      />
      <AuditLogRow
        name="Alice"
        description="joined"
        ts={NOW - 40_000}
        now={NOW}
      />
      <AuditLogRow name="Bo" description="joined" ts={NOW - 20_000} now={NOW} />
      <AuditLogRow
        name="Alice"
        description="took a break"
        ts={NOW - 5_000}
        now={NOW}
      />
      <AuditLogRow
        name="Alice"
        description="returned"
        ts={NOW - 1_000}
        now={NOW}
      />
    </ul>
  ),
}
