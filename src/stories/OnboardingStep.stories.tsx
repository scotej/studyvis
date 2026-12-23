import type { Meta, StoryObj } from '@storybook/react-vite'

import { DialogueBox, DialogueText } from '@/components/DialogueBox'
import {
  OnboardingStep,
  StepChoice,
  StepHelp,
} from '@/components/OnboardingStep'
import { Sprite } from '@/components/Sprite'

const meta = {
  title: 'Components/OnboardingStep',
  component: OnboardingStep,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof OnboardingStep>

export default meta
type Story = StoryObj<typeof meta>

const noop = () => undefined

const base = {
  title: 'One thing to do',
  children: <Sprite name="lamp" size="xl" className="mx-auto" />,
  dialogue: (
    <DialogueBox sprite="book">
      <DialogueText
        text="This box says what the step is for."
        detail="The detail goes on a second line."
      />
    </DialogueBox>
  ),
}

export const PrimaryOnly: Story = {
  args: {
    ...base,
    primaryAction: { label: 'Continue', onClick: noop },
  },
}

export const PrimaryAndSecondary: Story = {
  args: {
    ...base,
    primaryAction: { label: 'Continue', onClick: noop },
    secondaryAction: { label: 'Skip', onClick: noop },
  },
}

export const WithProgress: Story = {
  args: {
    ...base,
    progress: { current: 3, total: 6 },
    primaryAction: { label: 'Continue', onClick: noop },
  },
}

export const PrimaryDisabled: Story = {
  args: {
    ...base,
    progress: { current: 1, total: 6 },
    primaryAction: {
      label: 'Continue',
      onClick: noop,
      disabled: true,
    },
  },
}

// One of a few ways on. The first choice has the focus, so the gold cursor is
// on it and the box explains it.
export const Choices: Story = {
  args: {
    title: 'Which way?',
    intro: <p>What the person must know before they choose.</p>,
    progress: { current: 3, total: 6 },
    secondaryAction: { label: 'Back', onClick: noop },
    dialogue: <StepHelp sprite="shield" text="Point at a choice." />,
    children: (
      <div className="flex flex-col gap-2">
        <StepChoice
          sprite="friends"
          label="Add a friend"
          help="You swap a code."
          detail="After that, sessions are one click."
          autoFocus
          onClick={noop}
        />
        <StepChoice
          sprite="door"
          label="Skip for now"
          help="You can do this later."
          onClick={noop}
        />
        <StepChoice
          sprite="moon"
          label="Not available yet"
          help="This one is disabled."
          disabled
          onClick={noop}
        />
      </div>
    ),
  },
}

// Can't be undone, so the way forward is red and Cancel comes first.
export const Destructive: Story = {
  args: {
    ...base,
    title: 'Replace what is here?',
    primaryAction: { label: 'Replace', onClick: noop, destructive: true },
    secondaryAction: { label: 'Cancel', onClick: noop },
  },
}
