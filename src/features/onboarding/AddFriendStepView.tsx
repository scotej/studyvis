import {
  OnboardingStep,
  StepChoice,
  StepHelp,
  type OnboardingStepProgress,
} from '@/components/OnboardingStep'
import { Sprite } from '@/components/Sprite'
import { strings } from '@/strings'

export type AddFriendStepViewProps = {
  progress?: OnboardingStepProgress
  justAdded: boolean
  onAdd: () => void
  onContinue: () => void
  onBack?: () => void
}

// Presentational shell for the "add first friend" step. The container in
// `AddFriendStep.tsx` snapshots the friends-store baseline + drives the real
// AddFriendDialog; this component is the pure rendering surface that
// Storybook can consume without the store or pairing infrastructure.
export function AddFriendStepView({
  progress,
  justAdded,
  onAdd,
  onContinue,
  onBack,
}: AddFriendStepViewProps) {
  const copy = strings.onboarding.addFriend
  return (
    <OnboardingStep
      ariaLabel={copy.ariaLabel}
      progress={progress}
      title={justAdded ? copy.pairedHeading : copy.heading}
      secondaryAction={
        onBack
          ? { label: strings.common.actions.back, onClick: onBack }
          : undefined
      }
      // Skipping and continuing are the same exit with honest copy. Before a
      // friend is paired it is one of the two choices; after, it is the way on.
      primaryAction={
        justAdded
          ? { label: strings.common.actions.continue, onClick: onContinue }
          : undefined
      }
      // One live box for both states, so the news of a pairing is read out.
      dialogue={
        <StepHelp
          sprite="mail"
          text={justAdded ? copy.paired : copy.body}
          detail={justAdded ? copy.pairedDetail : copy.bodyDetail}
        />
      }
    >
      {justAdded ? (
        <div className="flex justify-center">
          <Sprite name="friends" size="xl" />
          <span aria-hidden className="pixel-sparkle" />
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <StepChoice
            sprite="friends"
            label={copy.addCta}
            help={copy.body}
            detail={copy.bodyDetail}
            onClick={onAdd}
          />
          <StepChoice
            sprite="door"
            label={strings.common.actions.skipForNow}
            help={copy.skipHelp}
            onClick={onContinue}
          />
        </div>
      )}
    </OnboardingStep>
  )
}
