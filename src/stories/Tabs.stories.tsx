import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, within } from 'storybook/test'

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

const meta = {
  title: 'UI/Tabs',
  component: Tabs,
  parameters: { layout: 'centered' },
} satisfies Meta<typeof Tabs>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  render: () => (
    <Tabs defaultValue="a" className="w-96 gap-5">
      <TabsList>
        <TabsTrigger value="a">Everyone</TabsTrigger>
        <TabsTrigger value="b">Alice</TabsTrigger>
        <TabsTrigger value="c">AI</TabsTrigger>
      </TabsList>
      <TabsContent value="a" className="text-sm text-text-secondary">
        Notes to the whole session.
      </TabsContent>
      <TabsContent value="b" className="text-sm text-text-secondary">
        Messages only Alice can read.
      </TabsContent>
      <TabsContent value="c" className="text-sm text-text-secondary">
        Questions for the AI on this computer.
      </TabsContent>
    </Tabs>
  ),
}

// The bar under a tab turns gold while the keyboard is on it.
export const KeyboardFocus: Story = {
  ...Default,
  play: async ({ canvasElement }) => {
    await userEvent.tab()
    await userEvent.keyboard('{ArrowRight}')
    await expect(
      within(canvasElement).getByRole('tab', { name: 'Alice' })
    ).toHaveFocus()
  },
}

export const Disabled: Story = {
  render: () => (
    <Tabs defaultValue="a" className="gap-5">
      <TabsList>
        <TabsTrigger value="a">Everyone</TabsTrigger>
        <TabsTrigger value="b" disabled>
          AI
        </TabsTrigger>
      </TabsList>
      <TabsContent value="a" className="text-sm text-text-secondary">
        Notes to the whole session.
      </TabsContent>
    </Tabs>
  ),
}
