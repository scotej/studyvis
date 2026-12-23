import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, within } from 'storybook/test'

import { CursorHelp, CursorScope } from '@/components/CursorScope'
import { SettingsRow, SettingsSection } from '@/components/SettingsRow'
import { Stepper } from '@/components/ui/radio-group'
import type { CaptureDisplaysMode } from '@/stores/settingsStore'
import { strings } from '@/strings'

// V3-P4 — Standalone story for the Settings → AI "Capture displays" row.
// Rendering it outside AiCategory keeps the story focused on the one control
// and on what must stay in view beside it: where a capture of the screen goes.
// Features/Settings/AI shows the whole page.

const copy = strings.settings.ai

function StoryHarness({ initial }: { initial: CaptureDisplaysMode }) {
  const [value, setValue] = useState<CaptureDisplaysMode>(initial)
  return (
    <CursorScope>
      <SettingsSection heading={copy.headings.records}>
        <SettingsRow
          label={copy.captureDisplays.label}
          note={copy.captureDisplays.note}
          help={copy.captureDisplays.help}
          control={
            <Stepper
              value={value}
              onValueChange={setValue}
              options={[
                {
                  value: 'primary',
                  label: copy.captureDisplays.options.primary,
                },
                { value: 'all', label: copy.captureDisplays.options.all },
              ]}
              aria-label={copy.captureDisplays.ariaLabel}
            />
          }
        />
      </SettingsSection>
      <CursorHelp idle={strings.settings.dialogueIdle} sprite="ai" />
    </CursorScope>
  )
}

const meta = {
  title: 'Features/AI/CaptureDisplaysControl',
  component: StoryHarness,
  parameters: { layout: 'padded' },
  decorators: [
    (Story) => (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 p-8">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof StoryHarness>

export default meta
type Story = StoryObj<typeof meta>

export const PrimaryOnly: Story = {
  args: { initial: 'primary' },
}

export const AllDisplays: Story = {
  args: { initial: 'all' },
}

// A click anywhere on the row takes the next choice.
export const PointedAt: Story = {
  args: { initial: 'primary' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByText(copy.captureDisplays.note))
    await expect(
      canvas.getByRole('radio', { name: copy.captureDisplays.options.all })
    ).toBeChecked()
  },
}
