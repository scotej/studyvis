import { useCursorRow } from '@/components/cursor'
import { DialogueBox, DialogueText } from '@/components/DialogueBox'
import {
  OnboardingStep,
  type OnboardingStepProgress,
} from '@/components/OnboardingStep'
import { Sprite } from '@/components/Sprite'
import { Kbd } from '@/components/ui/kbd'
import type { SpriteName } from '@/design/sprites'
import {
  comboToInlineDisplay,
  DEFAULT_PTT_FRIENDS_COMBO,
  parseAccelerator,
} from '@/lib/keybindings'
import { isMacLikePlatform } from '@/lib/utils'
import { useSettingsStore } from '@/stores/settingsStore'
import { strings } from '@/strings'

export type TutorialStepProps = {
  progress?: OnboardingStepProgress
  onContinue: () => void
  onBack?: () => void
}

export function TutorialStep({
  progress,
  onContinue,
  onBack,
}: TutorialStepProps) {
  // The tutorial is replayable from Settings → Advanced after a rebind, so
  // it must show the persisted binding, not the shipped default.
  const pttFriendsAccelerator = useSettingsStore(
    (s) => s.values.pttFriendsAccelerator
  )
  const pttKey = comboToInlineDisplay(
    parseAccelerator(pttFriendsAccelerator) ?? DEFAULT_PTT_FRIENDS_COMBO,
    isMacLikePlatform() ? 'mac' : 'other'
  )
  const cards = strings.onboarding.tutorial.cards

  return (
    <OnboardingStep
      ariaLabel={strings.onboarding.tutorial.ariaLabel}
      progress={progress}
      title={strings.onboarding.tutorial.heading}
      dialogue={
        <DialogueBox sprite="book">
          <DialogueText text={strings.onboarding.tutorial.body} />
        </DialogueBox>
      }
      secondaryAction={
        onBack
          ? { label: strings.common.actions.back, onClick: onBack }
          : undefined
      }
      primaryAction={{
        label: strings.onboarding.tutorial.cta,
        onClick: onContinue,
      }}
    >
      <ol
        className="flex flex-col gap-2"
        aria-label={strings.onboarding.tutorial.listAriaLabel}
      >
        <TutorialTip
          sprite="friends"
          title={cards.invite.title}
          body={cards.invite.body}
        />
        <TutorialTip
          sprite="microphone"
          title={cards.talk.title}
          body={
            <>
              {cards.talk.bodyBeforeKbd}
              <Kbd>{pttKey}</Kbd>
              {cards.talk.bodyAfterKbd}
            </>
          }
        />
        <TutorialTip
          sprite="door"
          title={cards.leave.title}
          body={cards.leave.body}
        />
        <TutorialTip sprite="ai" title={cards.ai.title} body={cards.ai.body} />
      </ol>
    </OnboardingStep>
  )
}

// Every tip stays in view, because this page is here to be read. The cursor
// only marks the one you are on.
function TutorialTip({
  sprite,
  title,
  body,
}: {
  sprite: SpriteName
  title: string
  body: React.ReactNode
}) {
  const { rowProps } = useCursorRow()
  return (
    <li
      {...rowProps}
      className="flex min-h-18 items-center gap-5 data-[current]:pixel-cursor"
    >
      <Sprite name={sprite} size="lg" />
      <div className="flex min-w-0 flex-col gap-0.5">
        <h2 className="text-base font-semibold text-text-primary">{title}</h2>
        <p className="text-sm">{body}</p>
      </div>
    </li>
  )
}
