import { DialogueBox, DialogueText } from '@/components/DialogueBox'
import {
  OnboardingStep,
  type OnboardingStepAction,
  type OnboardingStepProgress,
} from '@/components/OnboardingStep'
import { Sprite } from '@/components/Sprite'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { strings } from '@/strings'

import { MNEMONIC_WORD_COUNT } from '@/lib/crypto/identity'

export type RecoverErrorKind = 'empty' | 'short' | 'long' | 'invalid'

export type RecoverPhase = 'input' | 'confirm' | 'submitting' | 'done'

export type RecoverViewProps = {
  progress?: OnboardingStepProgress
  phase: RecoverPhase
  value: string
  wordCount: number
  error: RecoverErrorKind | null
  // The tokens from the last attempt that aren't in the BIP39 wordlist; names
  // them in the 'invalid' error so a misread word can be hunted down. Empty on
  // a checksum-only failure, where no single word can be pointed at.
  unknownWords?: string[]
  identityExists: boolean
  // D5 — true when the confirm being shown is for a DIFFERENT identity (the
  // escalated copy), false for the generic overwrite confirm.
  confirmDifferent?: boolean
  // D5 — true when the same identity was re-committed over itself; the done
  // copy must not claim friends need re-pairing.
  sameIdentity?: boolean
  onChange: (next: string) => void
  onSubmit: () => void
  onBack: () => void
  onConfirmOverwrite: () => void
  onCancelOverwrite: () => void
  onDone: () => void
}

function errorMessage(
  kind: RecoverErrorKind,
  wordCount: number,
  unknownWords: string[]
): string {
  const errs = strings.identity.recover.errors
  switch (kind) {
    case 'empty':
      return errs.empty
    case 'short':
      return errs.short(wordCount)
    case 'long':
      return errs.long(wordCount)
    case 'invalid':
      return unknownWords.length > 0
        ? errs.unknownWords(unknownWords.slice(0, 3), unknownWords.length)
        : errs.invalid
  }
}

// Presentational. The container owns the state machine and passes phase +
// error in; this keeps every state reachable from Storybook without firing
// the Rust keychain commands (the established View + container split).
export function RecoverView({
  progress,
  phase,
  value,
  wordCount,
  error,
  unknownWords = [],
  identityExists,
  confirmDifferent = false,
  sameIdentity = false,
  onChange,
  onSubmit,
  onBack,
  onConfirmOverwrite,
  onCancelOverwrite,
  onDone,
}: RecoverViewProps) {
  if (phase === 'confirm') {
    const confirmCopy = confirmDifferent
      ? strings.identity.recover.confirmDifferent
      : strings.identity.recover.confirm
    const primary: OnboardingStepAction = {
      label: confirmCopy.cta,
      onClick: onConfirmOverwrite,
      destructive: true,
    }
    const secondary: OnboardingStepAction = {
      label: strings.common.actions.cancel,
      onClick: onCancelOverwrite,
    }
    return (
      <OnboardingStep
        ariaLabel={confirmCopy.ariaLabel}
        progress={progress}
        title={confirmCopy.heading}
        primaryAction={primary}
        secondaryAction={secondary}
        dialogue={
          <DialogueBox sprite="warning">
            <p className="text-base text-text-primary">{confirmCopy.body}</p>
          </DialogueBox>
        }
      >
        <WordsReplaceDevice />
      </OnboardingStep>
    )
  }

  if (phase === 'done') {
    return (
      <OnboardingStep
        ariaLabel={strings.identity.recover.done.ariaLabel}
        progress={progress}
        title={strings.identity.recover.done.heading}
        primaryAction={{
          label: strings.identity.recover.done.cta,
          onClick: onDone,
        }}
        dialogue={
          <DialogueBox sprite={sameIdentity ? 'shield' : 'friends'}>
            <DialogueText
              text={
                sameIdentity
                  ? strings.identity.recover.done.bodySame
                  : strings.identity.recover.done.body
              }
            />
          </DialogueBox>
        }
      >
        <Sprite name="identity" size="xl" className="mx-auto" />
      </OnboardingStep>
    )
  }

  const submitting = phase === 'submitting'

  return (
    <OnboardingStep
      ariaLabel={strings.identity.recover.input.ariaLabel}
      progress={progress}
      title={strings.identity.recover.input.heading}
      dialogue={
        <DialogueBox sprite="key">
          <DialogueText text={strings.identity.recover.input.body} />
        </DialogueBox>
      }
      primaryAction={{
        label: strings.identity.recover.input.cta,
        onClick: onSubmit,
        busy: submitting,
      }}
      secondaryAction={{
        label: strings.common.actions.back,
        onClick: onBack,
        disabled: submitting,
      }}
    >
      <form
        className="flex w-full flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (!submitting) onSubmit()
        }}
      >
        <Label
          htmlFor="recover-mnemonic"
          className="text-base font-medium text-text-primary"
        >
          {strings.identity.recover.input.label}
        </Label>
        <Textarea
          id="recover-mnemonic"
          autoFocus
          rows={4}
          spellCheck={false}
          autoCapitalize="none"
          autoCorrect="off"
          className="min-h-36 resize-none px-4 py-3 font-mono text-base"
          placeholder={strings.identity.recover.input.placeholder}
          value={value}
          disabled={submitting}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'recover-error' : 'recover-count'}
        />
        <div className="flex items-center justify-between gap-6 text-sm">
          <span id="recover-count" className="text-text-secondary">
            {strings.identity.recover.input.countLabel(
              wordCount,
              MNEMONIC_WORD_COUNT
            )}
          </span>
          {identityExists ? (
            <span className="text-text-secondary">
              {strings.identity.recover.input.replaceNote}
            </span>
          ) : null}
        </div>
        {error ? (
          <p
            id="recover-error"
            role="alert"
            className="text-sm text-status-alerted"
          >
            {errorMessage(error, wordCount, unknownWords)}
          </p>
        ) : null}
      </form>
    </OnboardingStep>
  )
}

// What the overwrite does, as a picture. The dialogue box says it in words.
function WordsReplaceDevice() {
  const copy = strings.identity.recover.confirm
  return (
    <div className="flex items-start justify-center gap-8 text-base font-medium text-text-primary">
      <figure className="flex w-28 flex-col items-center gap-3 text-center">
        <Sprite name="key" size="xl" />
        <figcaption>{copy.from}</figcaption>
      </figure>
      <div
        aria-hidden
        className="flex h-21 items-center gap-2 text-status-alerted"
      >
        <span className="pixel-chevron" />
        <span className="pixel-chevron" />
        <span className="pixel-chevron" />
      </div>
      <figure className="flex w-28 flex-col items-center gap-3 text-center">
        <Sprite name="screen" size="xl" />
        <figcaption>{copy.to}</figcaption>
      </figure>
    </div>
  )
}
