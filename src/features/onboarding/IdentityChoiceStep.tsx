import {
  OnboardingStep,
  StepChoice,
  StepHelp,
  type OnboardingStepProgress,
} from '@/components/OnboardingStep'
import { strings } from '@/strings'

export type IdentityChoiceStepProps = {
  progress?: OnboardingStepProgress
  onCreate: () => void
  onRecover: () => void
  onBack?: () => void
}

// The fork that must precede key generation: a fresh identity, or restoring
// one from a 24-word backup. Presentational; the container decides what each
// choice mounts (and only then is a mnemonic generated).
export function IdentityChoiceStep({
  progress,
  onCreate,
  onRecover,
  onBack,
}: IdentityChoiceStepProps) {
  const copy = strings.onboarding.identityChoice
  return (
    <OnboardingStep
      ariaLabel={copy.ariaLabel}
      progress={progress}
      title={copy.heading}
      intro={<p>{copy.body}</p>}
      dialogue={
        <StepHelp sprite="shield" text={strings.onboarding.step.choiceIdle} />
      }
      secondaryAction={
        onBack
          ? { label: strings.common.actions.back, onClick: onBack }
          : undefined
      }
    >
      <div className="flex flex-col gap-2">
        <StepChoice
          sprite="identity"
          label={copy.createCta}
          help={copy.createHelp}
          autoFocus
          onClick={onCreate}
        />
        <StepChoice
          sprite="key"
          label={copy.recoverCta}
          help={copy.recoverHelp}
          onClick={onRecover}
        />
      </div>
    </OnboardingStep>
  )
}
