import type { Meta, StoryObj } from '@storybook/react-vite'

import { StyleGuide } from '@/routes/StyleGuide'

const meta = {
  title: 'Design/PixelUI',
  component: StyleGuide,
  parameters: {
    layout: 'fullscreen',
    // The page shows title bars and a whole onboarding step as exhibits, so it
    // has landmarks that no screen would have together. Each passes these rules
    // in its own story.
    a11y: {
      config: {
        rules: [
          'landmark-banner-is-top-level',
          'landmark-main-is-top-level',
          'landmark-no-duplicate-banner',
          'landmark-no-duplicate-main',
          'landmark-unique',
        ].map((id) => ({ id, enabled: false })),
      },
    },
  },
} satisfies Meta<typeof StyleGuide>

export default meta
type Story = StoryObj<typeof meta>

// The /style page: every part of the pixel UI, live.
export const Default: Story = {}
