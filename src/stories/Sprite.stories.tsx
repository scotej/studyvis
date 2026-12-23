import type { Meta, StoryObj } from '@storybook/react-vite'

import { Sprite } from '@/components/Sprite'
import { SPRITES, type SpriteName } from '@/design/sprites'

const NAMES = Object.keys(SPRITES) as SpriteName[]

const meta = {
  title: 'Components/Sprite',
  component: Sprite,
  parameters: { layout: 'padded' },
  args: { name: 'companion' },
  argTypes: {
    name: { control: 'select', options: NAMES },
    size: { control: 'select', options: ['sm', 'md', 'lg', 'xl'] },
  },
} satisfies Meta<typeof Sprite>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = { args: { size: 'xl' } }

export const Sizes: Story = {
  render: ({ name }) => (
    <div className="flex items-end gap-6">
      <Sprite name={name} />
      <Sprite name={name} size="md" />
      <Sprite name={name} size="lg" />
      <Sprite name={name} size="xl" />
    </div>
  ),
}

// Every picture there is, by the name a component asks for it with.
export const All: Story = {
  render: () => (
    <ul className="grid grid-cols-3 gap-x-4 gap-y-3 sm:grid-cols-4 lg:grid-cols-6">
      {NAMES.map((name) => (
        <li key={name} className="flex items-center gap-3 text-sm">
          <Sprite name={name} size="md" />
          {name}
        </li>
      ))}
    </ul>
  ),
}
