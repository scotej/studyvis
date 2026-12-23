import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, within } from 'storybook/test'

import { SettingsRow, SettingsSection } from '@/components/SettingsRow'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { Stepper } from '@/components/ui/radio-group'
import { Switch } from '@/components/ui/switch'
import { strings } from '@/strings'

import { SettingsPage } from './settingsPage'

import { rowName } from './rowName'

const meta = {
  title: 'Components/SettingsRow',
  parameters: { layout: 'padded' },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const SwitchRow: Story = {
  render: () => (
    <div className="mx-auto w-full max-w-3xl">
      <SettingsSection heading="Notifications">
        <SettingsRow
          label="Incoming invite notifications"
          help="OS-level prompt when a friend invites you to study."
          control={
            <Switch
              defaultChecked
              aria-label={strings.settings.notifications.invites.ariaLabel}
            />
          }
        />
        <SettingsRow
          label="Minimize to tray on close"
          help="Closing the window keeps StudyVis running in the tray."
          control={
            <Switch
              defaultChecked
              aria-label={strings.settings.notifications.tray.ariaLabel}
            />
          }
        />
      </SettingsSection>
    </div>
  ),
}

// A few short names step between two arrows.
export const StepperRow: Story = {
  render: () => {
    const [style, setStyle] = useState<'system' | 'custom'>('system')
    return (
      <div className="mx-auto w-full max-w-3xl">
        <SettingsSection heading="Window">
          <SettingsRow
            label="Window style"
            help="Custom swaps your computer's title bar for our own."
            control={
              <Stepper
                value={style}
                onValueChange={setStyle}
                options={[
                  { value: 'system', label: 'System' },
                  { value: 'custom', label: 'Custom' },
                ]}
                aria-label="Window style"
              />
            }
          />
        </SettingsSection>
      </div>
    )
  },
}

// On a page with a dialogue box: the cursor is on a row, the box explains it,
// and only the notes stay under the names.
export const Current: Story = {
  parameters: { layout: 'fullscreen' },
  render: () => (
    <SettingsPage page="identity">
      <SettingsSection heading="Identity" hideHeading>
        <SettingsRow
          label="Recovery phrase"
          note="StudyVis never saved your 24 words. If you lose them, they're gone."
          help="Swaps this identity for another one, using its own 24 words. The words for this one were shown once, during setup."
          control={
            <Button variant="outline" size="sm">
              Restore a different identity
            </Button>
          }
        />
        <SettingsRow
          label="Public key"
          help="Friends recognize you by this key and your name."
          control={
            <code className="font-mono text-2xs text-text-primary">
              {'3f9a61c0'.repeat(8)}
            </code>
          }
        />
        <SettingsRow
          label="Launch at login"
          help="Starts StudyVis when you log in."
          note={
            <span className="text-status-alerted">
              Autostart error: permission denied for
              /Users/sam/Library/LaunchAgents/com.studyvis.app.autostart.plist
            </span>
          }
          control={<Switch aria-label="Launch at login" />}
        />
      </SettingsSection>
    </SettingsPage>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.hover(rowName(canvasElement, 'Recovery phrase'))
    await expect(
      canvas.getByText(
        'Swaps this identity for another one, using its own 24 words.'
      )
    ).toBeVisible()
  },
}

export const Disabled: Story = {
  render: () => (
    <div className="mx-auto w-full max-w-3xl">
      <SettingsSection heading="Identity">
        <SettingsRow
          label="Recovery phrase"
          help="Your 24-word backup is shown once during setup and never saved here. Keep the original safe. It's the only way to recover this identity, by re-deriving it on a fresh install."
          disabled
        />
      </SettingsSection>
    </div>
  ),
}

export const ShortcutDisplay: Story = {
  render: () => (
    <div className="mx-auto w-full max-w-3xl">
      <SettingsSection heading="Shortcuts">
        <SettingsRow
          label="Push to talk · friends"
          help="Hold to unmute your microphone for everyone in the session."
          control={
            <span className="flex items-center gap-1">
              <Kbd>⌘</Kbd>
              <Kbd>[</Kbd>
            </span>
          }
        />
      </SettingsSection>
    </div>
  ),
}
