import type { Meta, StoryObj } from '@storybook/react-vite'
import { type ReactNode, useState } from 'react'
import { expect, userEvent, within } from 'storybook/test'

import { PageShell, SidebarItem } from '@/components/PageShell'
import { SettingsRow, SettingsSection } from '@/components/SettingsRow'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import type { SpriteName } from '@/design/sprites'

import { rowName } from './rowName'

const PLACES: ReadonlyArray<{ name: string; sprite: SpriteName }> = [
  { name: 'Friends', sprite: 'friends' },
  { name: 'Sessions', sprite: 'sessions' },
  { name: 'Stats', sprite: 'stats' },
  { name: 'Settings', sprite: 'settings' },
]

const ROWS = [
  {
    name: 'Camera',
    help: 'Friends see you as soon as you join. You can turn it off in the session.',
  },
  {
    name: 'Microphone',
    help: 'Friends hear you only while you hold the talk key.',
  },
  {
    name: 'Session log',
    help: 'Who joined, who left and who took a break. It stays on this computer.',
  },
]

function Demo({
  banner,
  rows = ROWS,
}: {
  banner?: ReactNode
  rows?: typeof ROWS
}) {
  const [place, setPlace] = useState('Sessions')
  const sprite = PLACES.find(({ name }) => name === place)?.sprite ?? 'sessions'
  return (
    <PageShell
      name="StudyVis"
      sidebar={
        <nav aria-label="Places">
          {PLACES.map((item) => (
            <SidebarItem
              key={item.name}
              sprite={item.sprite}
              aria-current={item.name === place ? 'page' : undefined}
              onClick={() => setPlace(item.name)}
            >
              {item.name}
            </SidebarItem>
          ))}
        </nav>
      }
      sidebarAction={<Button>Start session</Button>}
      banner={banner}
      title={place}
      titleAction={<Button variant="jagged">Export</Button>}
      sectionLabel={place}
      help={{ idle: 'Point at a row to see what it does.', sprite }}
      pageKey={place}
    >
      <SettingsSection heading="When you join">
        {rows.map(({ name, help }) => (
          <SettingsRow
            key={name}
            label={name}
            help={help}
            control={<Switch defaultChecked aria-label={name} />}
          />
        ))}
      </SettingsSection>
    </PageShell>
  )
}

const meta = {
  title: 'Components/PageShell',
  component: PageShell,
  parameters: { layout: 'fullscreen' },
  args: { name: 'StudyVis', sidebar: null, title: 'Sessions', children: null },
  render: () => <Demo />,
} satisfies Meta<typeof PageShell>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const CurrentRow: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.hover(rowName(canvasElement, 'Microphone'))
    await expect(canvas.getByRole('status')).toHaveTextContent(
      'Friends hear you only while you hold the talk key.'
    )
  },
}

// The title and the dialogue box stay put; only the rows scroll.
export const LongPage: Story = {
  render: () => (
    <Demo
      rows={Array.from({ length: 6 }, (_, i) =>
        ROWS.map((row) => ({
          ...row,
          name: i ? `${row.name} ${i + 1}` : row.name,
        }))
      ).flat()}
    />
  ),
}

export const WithBanner: Story = {
  render: () => (
    <Demo
      banner={
        <p className="bg-bg-side px-8 py-3 text-sm">
          Alice invited you to study.
        </p>
      }
    />
  ),
}
