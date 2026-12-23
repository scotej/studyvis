import type { Meta, StoryObj } from '@storybook/react-vite'

import { ScoreGauge } from '@/components/ScoreGauge'

const meta = {
  title: 'Components/ScoreGauge',
  component: ScoreGauge,
  parameters: { layout: 'centered' },
  args: {
    score: 87,
    // Animation disabled by default so the visual is deterministic across
    // story snapshots; the Reveal story explicitly enables it.
    animate: false,
  },
} satisfies Meta<typeof ScoreGauge>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const Perfect: Story = {
  args: { score: 100 },
}

export const Halfway: Story = {
  args: { score: 50 },
}

export const Low: Story = {
  args: { score: 22 },
}

export const Floor: Story = {
  args: { score: 0 },
}

export const Compact: Story = {
  args: { size: 120 },
}

export const Large: Story = {
  args: { size: 288, score: 96 },
}

// Fills the bar on mount, in the six frames of `ease-step` (DESIGN-SYSTEM.md
// §6).
export const Reveal: Story = {
  args: { animate: true },
}
