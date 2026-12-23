import { DialogueBox } from '@/components/DialogueBox'
import { Logo } from '@/components/Logo'
import {
  OnboardingStep,
  type OnboardingStepProgress,
} from '@/components/OnboardingStep'
import { strings } from '@/strings'

export type WelcomeStepProps = {
  progress?: OnboardingStepProgress
  onContinue: () => void
}

// The title screen: the mark, the name, and the first words in the box.
export function WelcomeStep({ progress, onContinue }: WelcomeStepProps) {
  return (
    <OnboardingStep
      ariaLabel={strings.onboarding.welcome.ariaLabel}
      progress={progress}
      primaryAction={{
        label: strings.onboarding.welcome.cta,
        onClick: onContinue,
      }}
      dialogue={
        <DialogueBox sprite="book">
          <h1 className="text-lg font-bold text-text-primary">
            {strings.onboarding.welcome.heading}
          </h1>
          <p className="mt-0.5 text-sm text-text-secondary">
            {strings.onboarding.welcome.body}
          </p>
        </DialogueBox>
      }
    >
      <div className="flex flex-col items-center gap-5">
        <Logo size="xl" />
        <p
          aria-hidden="true"
          className="text-3xl font-bold tracking-tight text-text-primary"
        >
          {strings.chrome.titleBar.wordmark}
        </p>
      </div>
    </OnboardingStep>
  )
}
