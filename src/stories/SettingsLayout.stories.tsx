import { useState, type CSSProperties } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, within } from 'storybook/test'

import { SettingsLayout } from '@/components/SettingsLayout'
import { SettingsRow, SettingsSection } from '@/components/SettingsRow'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Stepper } from '@/components/ui/radio-group'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { strings } from '@/strings'

import { rowName } from './rowName'

import { SettingsPage, type SettingsPageId } from './settingsPage'

const meta = {
  title: 'Components/SettingsLayout',
  // SettingsPage is SettingsLayout with the shipped list of sections.
  component: SettingsLayout,
  parameters: { layout: 'fullscreen' },
} satisfies Meta

export default meta
type Story = StoryObj

const THEMES = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
  { value: 'auto', label: 'Match system' },
] as const
type Theme = (typeof THEMES)[number]['value']

// One row of every kind, so the story shows how a pane reads: point at a row,
// or use the arrow keys.
function DemoPane({ active }: { active: SettingsPageId }) {
  const [theme, setTheme] = useState<Theme>('dark')
  const [volume, setVolume] = useState([40])
  return (
    <>
      <SettingsSection heading={strings.settings.nav[active]} hideHeading>
        <SettingsRow
          label="Theme"
          help="Changes the whole app straight away."
          control={
            <Stepper
              value={theme}
              onValueChange={setTheme}
              options={THEMES}
              aria-label="Theme"
            />
          }
        />
        <SettingsRow
          label="Reduce motion"
          help="Replaces movement with a fade. If your computer already asks for less motion, StudyVis follows it."
          control={<Switch aria-label="Reduce motion" />}
        />
        <SettingsRow
          label="On-device AI"
          badge={<Badge variant="cost">4 GB</Badge>}
          help="Checks whether you look focused. Everything stays on this computer."
          control={<Switch aria-label="On-device AI" defaultChecked />}
        />
      </SettingsSection>
      <SettingsSection heading="Sound">
        <SettingsRow
          label="Volume"
          help="How loud your friends are."
          control={
            <Slider
              className="w-46"
              value={volume}
              onValueChange={setVolume}
              aria-label="Volume"
            />
          }
        />
        <SettingsRow
          label="Display name"
          help="What your friends see on your tile."
          control={
            <Input className="w-46" defaultValue="Sam" aria-label="Name" />
          }
        />
        <SettingsRow
          label="Study history"
          help="Deletes every past session from this computer."
          note="12 sessions saved"
          control={
            <Button variant="destructive" size="sm">
              Clear history
            </Button>
          }
        />
      </SettingsSection>
    </>
  )
}

const demo = (active: SettingsPageId) => <DemoPane active={active} />

export const Appearance: Story = {
  render: () => <SettingsPage page="appearance">{demo}</SettingsPage>,
}

export const NoCloseButton: Story = {
  render: () => (
    <SettingsPage page="identity" closable={false}>
      {demo}
    </SettingsPage>
  ),
}

// The fit contract at the window minimum (DESIGN-SYSTEM §12: 1024×640): all
// eleven sections must be visible without the sidebar scrolling, at the width
// the sidebar has there. The pin matters because --sidebar-width uses 20.5vw,
// which resolves against the Storybook preview viewport, not this frame.
export const MinimumWindow: Story = {
  render: () => (
    <div
      className="overflow-hidden"
      style={
        {
          width: 1024,
          height: 640,
          '--sidebar-width': '13.125rem',
        } as CSSProperties
      }
    >
      <SettingsPage page="appearance">{demo}</SettingsPage>
    </div>
  ),
}

// The promises of DESIGN-SYSTEM.md §4, "Rows and the dialogue box": one cursor
// for the mouse and the keyboard, and the keys always work the marked row.
export const KeyboardAndMouse: Story = {
  render: Appearance.render,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const rowOf = (name: string) => rowName(canvasElement, name)
    const marked = () =>
      [...canvasElement.querySelectorAll('[data-current]')].map(
        (row) => row.querySelector('[data-cursor-name]')?.textContent
      )
    const motion = canvas.getByRole('switch', { name: 'Reduce motion' })
    const page = canvas.getByRole('button', {
      name: strings.settings.nav.appearance,
    })

    page.focus()
    await userEvent.keyboard('{ArrowRight}')
    await expect(marked()).toEqual(['Theme'])
    await userEvent.keyboard('{ArrowDown}')
    await expect(marked()).toEqual(['Reduce motion'])
    await userEvent.keyboard('{ArrowRight}')
    await expect(motion).toBeChecked()
    await userEvent.keyboard('{ArrowLeft}')
    await expect(motion).not.toBeChecked()

    // The focus follows the mouse, so Enter can't work the row it came from.
    await userEvent.hover(rowOf('On-device AI'))
    await expect(marked()).toEqual(['On-device AI'])
    await expect(rowOf('On-device AI')).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    await expect(motion).not.toBeChecked()
    await expect(
      canvas.getByRole('switch', { name: 'On-device AI' })
    ).not.toBeChecked()

    // A click on a row flips a switch, but only points at a button.
    await userEvent.click(rowOf('Reduce motion'))
    await expect(motion).toBeChecked()
    await userEvent.click(rowOf('Study history'))
    await expect(
      canvas.getByRole('button', { name: 'Clear history' })
    ).toHaveFocus()

    // Right goes to the choice you can see, never to a hidden one.
    await userEvent.click(rowOf('Theme'))
    await expect(canvas.getByRole('radio', { name: 'Light' })).toBeChecked()
    rowOf('Theme').focus()
    await userEvent.keyboard('{ArrowRight}')
    await expect(canvas.getByRole('radio', { name: 'Light' })).toHaveFocus()

    await userEvent.click(rowOf('Reduce motion'))
    await userEvent.keyboard('/')
    await expect(
      canvas.getByRole('textbox', { name: strings.settings.search.ariaLabel })
    ).toHaveFocus()
    await expect(marked()).toEqual([])
  },
}

// Nav search filtering the sidebar to the panes whose label, group, or keywords
// match the query — here 'window', which hits Appearance's keywords.
export const SearchFiltered: Story = {
  render: () => (
    <SettingsPage page="appearance" initialQuery="window">
      {demo}
    </SettingsPage>
  ),
}

// The empty state when nothing matches — a calm line, no sections.
export const SearchNoResults: Story = {
  render: () => (
    <SettingsPage page="identity" initialQuery="qwerty">
      {demo}
    </SettingsPage>
  ),
}
