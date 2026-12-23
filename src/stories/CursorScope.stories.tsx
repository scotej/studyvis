import type { Meta, StoryObj } from '@storybook/react-vite'
import { type ReactNode, useState } from 'react'
import { createPortal } from 'react-dom'
import { expect, userEvent, within } from 'storybook/test'

import { moveCursor, onRowClick, useCursorRow } from '@/components/cursor'
import { CursorHelp, CursorScope } from '@/components/CursorScope'
import { DialogueText } from '@/components/DialogueBox'
import { SettingsRow } from '@/components/SettingsRow'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Stepper } from '@/components/ui/radio-group'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'

import { rowName } from './rowName'

// A list of rows with one cursor and the box that explains them. The arrow keys
// need the handler on whatever holds the rows; PageShell brings its own.
function Rows({ children }: { children: ReactNode }) {
  return (
    <CursorScope>
      <div className="mx-auto flex max-w-3xl flex-col gap-5 px-8">
        <div
          onKeyDown={(event) => {
            if (moveCursor(event)) event.preventDefault()
          }}
        >
          {children}
        </div>
        <CursorHelp
          sprite="sessions"
          idle="Point at a row to see what it does."
        />
      </div>
    </CursorScope>
  )
}

function StudyRows() {
  const [length, setLength] = useState<'25' | '50'>('25')
  return (
    <Rows>
      <SettingsRow
        label="Focus timer"
        help="Everyone in the session sees the same countdown. It starts when you press Start."
        control={<Switch defaultChecked aria-label="Focus timer" />}
      />
      <SettingsRow
        label="Length"
        help="How long you focus before a break. The break is a fifth as long."
        control={
          <Stepper
            value={length}
            onValueChange={setLength}
            options={[
              { value: '25', label: '25 minutes' },
              { value: '50', label: '50 minutes' },
            ]}
            aria-label="Length"
          />
        }
      />
      <SettingsRow
        label="Volume"
        help="How loud the end of a timer is."
        control={
          <Slider defaultValue={[40]} className="w-46" aria-label="Volume" />
        }
      />
      <SettingsRow
        label="Session length"
        note="Counted from when you joined."
        help="Only you can see this."
        control={<span className="text-sm text-text-primary">42 min</span>}
      />
    </Rows>
  )
}

const meta = {
  title: 'Components/CursorScope',
  component: CursorScope,
  parameters: { layout: 'padded' },
  args: { children: null },
} satisfies Meta<typeof CursorScope>

export default meta
type Story = StoryObj<typeof meta>

// No cursor until someone points or presses a key.
export const Idle: Story = { render: () => <StudyRows /> }

export const CurrentRow: Story = {
  render: () => <StudyRows />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.hover(rowName(canvasElement, 'Length'))
    await expect(canvas.getByRole('status')).toHaveTextContent(
      'How long you focus before a break.'
    )
  },
}

// The arrow keys move the same cursor. Right goes to the control.
export const KeyboardCursor: Story = {
  render: () => <StudyRows />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    rowName(canvasElement, 'Focus timer').focus()
    await userEvent.keyboard('{ArrowDown}{ArrowDown}')
    await expect(rowName(canvasElement, 'Volume')).toHaveFocus()
    await expect(canvas.getByRole('status')).toHaveTextContent(
      'How loud the end of a timer is.'
    )
  },
}

function FriendRow({ name, status }: { name: string; status: string }) {
  const { slot, rowProps } = useCursorRow()
  return (
    <div
      {...rowProps}
      onClick={onRowClick}
      className="group/row flex min-h-14 items-center gap-3"
    >
      <Avatar>
        <AvatarFallback>{name.slice(0, 1)}</AvatarFallback>
      </Avatar>
      <div className="flex min-w-0 flex-1 flex-col">
        <button
          type="button"
          data-cursor-name
          tabIndex={-1}
          className="text-left text-base font-medium text-text-primary outline-none group-data-[current]/row:pixel-cursor group-data-[current]/row:[--cursor-x:-3.75rem] group-data-[current]/row:font-semibold"
        >
          {name}
        </button>
        <span className="text-xs text-text-muted">{status}</span>
      </div>
      <Button variant="outline" size="sm" aria-label={`Invite ${name}`}>
        Invite
      </Button>
      {slot
        ? createPortal(
            <DialogueText
              text={`${name} is available. Invite them to start a session.`}
            />,
            slot
          )
        : null}
    </div>
  )
}

// Another kind of row: spread `rowProps`, mark the name, fill the box.
export const CustomRow: Story = {
  render: () => (
    <Rows>
      <FriendRow name="Alice" status="Studied together yesterday" />
      <FriendRow name="Bo" status="Studied together 4 days ago" />
    </Rows>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.hover(canvas.getByRole('button', { name: 'Bo' }))
    await expect(canvas.getByRole('status')).toHaveTextContent(
      'Bo is available.'
    )
  },
}
