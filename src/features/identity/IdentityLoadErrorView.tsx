import {
  OnboardingStep,
  StepChoice,
  StepHelp,
} from '@/components/OnboardingStep'
import { strings } from '@/strings'

export type IdentityLoadErrorViewProps = {
  // 'file' (D1) — identity.json unreadable; keys presumed intact, so Retry
  // leads. 'keysMissing' (#47 E1) — the keychain definitively holds no keys;
  // retrying can't fix that, so the 24-word restore leads.
  // 'keychainUnavailable' — the credential store could not be opened; Retry
  // leads and Recover is withheld because the keys may still be present.
  variant?: 'file' | 'keysMissing' | 'keysInvalid' | 'keychainUnavailable'
  retrying: boolean
  onRetry: () => void
  onRecover: () => void
}

// D1 — the calm "we couldn't read your identity file" screen. Presentational so
// Storybook renders it without the keychain commands. It deliberately offers no
// "create a new identity" path: the private keys may still be valid in the
// keychain, and a fresh identity would abandon them and strand every friend who
// knows the old pubkey.
export function IdentityLoadErrorView({
  variant = 'file',
  retrying,
  onRetry,
  onRecover,
}: IdentityLoadErrorViewProps) {
  const recoveryFirst = variant === 'keysMissing' || variant === 'keysInvalid'
  const copy =
    variant === 'keysInvalid'
      ? strings.identity.keysInvalid
      : variant === 'keysMissing'
        ? strings.identity.keysMissing
        : variant === 'keychainUnavailable'
          ? strings.identity.keychainUnavailable
          : strings.identity.loadError
  const recover = 'recoverCta' in copy ? copy : null
  const retryChoice = (
    <StepChoice
      sprite="identity"
      label={copy.retryCta}
      help={copy.retryHelp}
      autoFocus={!recoveryFirst}
      onClick={onRetry}
      disabled={retrying}
    />
  )
  const recoverChoice = recover ? (
    <StepChoice
      sprite="key"
      label={recover.recoverCta}
      help={recover.recoverHelp}
      autoFocus={recoveryFirst}
      onClick={onRecover}
    />
  ) : null
  return (
    <OnboardingStep
      ariaLabel={copy.ariaLabel}
      title={copy.heading}
      // The body and the note say what is safe and what is not, so they stay in
      // view. The box explains the choice with the cursor.
      intro={
        <>
          <p>{copy.body}</p>
          <p>{copy.recoverNote}</p>
        </>
      }
      dialogue={
        <StepHelp
          sprite="warning"
          text={recoveryFirst && recover ? recover.recoverHelp : copy.retryHelp}
        />
      }
    >
      <div className="flex flex-col gap-2">
        {recoveryFirst ? (
          <>
            {recoverChoice}
            {retryChoice}
          </>
        ) : (
          <>
            {retryChoice}
            {recoverChoice}
          </>
        )}
      </div>
    </OnboardingStep>
  )
}
