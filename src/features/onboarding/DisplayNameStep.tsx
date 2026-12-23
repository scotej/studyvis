import { useState } from 'react'

import { DialogueBox, DialogueText } from '@/components/DialogueBox'
import {
  OnboardingStep,
  type OnboardingStepProgress,
} from '@/components/OnboardingStep'
import { Sprite } from '@/components/Sprite'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { strings } from '@/strings'

export type DisplayNameStepProps = {
  progress?: OnboardingStepProgress
  initialValue?: string
  submitting: boolean
  error: string | null
  onSubmit: (name: string) => void
  onBack?: () => void
}

const MAX_LENGTH = 64

export function DisplayNameStep({
  progress,
  initialValue = '',
  submitting,
  error,
  onSubmit,
  onBack,
}: DisplayNameStepProps) {
  const [value, setValue] = useState(initialValue)
  const trimmed = value.trim()
  const disabled = submitting || trimmed.length === 0

  return (
    <OnboardingStep
      ariaLabel={strings.onboarding.displayName.ariaLabel}
      progress={progress}
      title={strings.onboarding.displayName.heading}
      dialogue={
        <DialogueBox sprite="chat">
          <DialogueText text={strings.onboarding.displayName.body} />
        </DialogueBox>
      }
      secondaryAction={
        onBack
          ? {
              label: strings.common.actions.back,
              onClick: onBack,
              disabled: submitting,
            }
          : undefined
      }
      primaryAction={{
        label: strings.common.actions.continue,
        onClick: () => {
          if (!disabled) onSubmit(trimmed)
        },
        disabled,
        busy: submitting,
      }}
    >
      <form
        className="flex items-center gap-8"
        onSubmit={(e) => {
          e.preventDefault()
          if (disabled) return
          onSubmit(trimmed)
        }}
      >
        <Sprite name="identity" size="xl" />
        <div className="flex w-full max-w-md flex-col gap-2">
          <Label
            htmlFor="onboarding-display-name"
            className="text-base font-medium text-text-primary"
          >
            {strings.onboarding.displayName.label}
          </Label>
          <Input
            id="onboarding-display-name"
            autoFocus
            className="h-12 px-4 text-lg"
            maxLength={MAX_LENGTH}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={
              error ? 'onboarding-display-name-error' : undefined
            }
          />
          {error ? (
            <p
              id="onboarding-display-name-error"
              role="alert"
              className="text-sm text-status-alerted"
            >
              {error}
            </p>
          ) : null}
        </div>
      </form>
    </OnboardingStep>
  )
}
