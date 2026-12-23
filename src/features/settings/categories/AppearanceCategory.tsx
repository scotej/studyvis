import { useCallback } from 'react'
import { toast } from 'sonner'

import { SettingsRow, SettingsSection } from '@/components/SettingsRow'
import { Button } from '@/components/ui/button'
import { Stepper } from '@/components/ui/radio-group'
import { Switch } from '@/components/ui/switch'
import { useTheme } from '@/design/theme-context'
import { resetWindowToDefault } from '@/features/system'
import { useAppliedWindowStyle } from '@/lib/appliedWindowStyle'
import { useSessionStore } from '@/stores/sessionStore'
import {
  useSettingsStore,
  type ThemeMode,
  type WindowStyleMode,
} from '@/stores/settingsStore'
import { strings } from '@/strings'

const THEMES: ReadonlyArray<{ value: ThemeMode; label: string }> = [
  { value: 'dark', label: strings.settings.appearance.theme.options.dark },
  { value: 'light', label: strings.settings.appearance.theme.options.light },
  { value: 'auto', label: strings.settings.appearance.theme.options.auto },
]

const WINDOW_STYLES: ReadonlyArray<{ value: WindowStyleMode; label: string }> =
  [
    {
      value: 'system',
      label: strings.settings.appearance.windowStyle.options.system,
    },
    {
      value: 'custom',
      label: strings.settings.appearance.windowStyle.options.custom,
    },
  ]

export function AppearanceCategory() {
  const { mode, setMode } = useTheme()
  const reduceMotion = useSettingsStore((s) => s.values.reduceMotion)
  const setReduceMotion = useSettingsStore((s) => s.setReduceMotion)
  const windowStyle = useSettingsStore((s) => s.values.windowStyle)
  const setWindowStyle = useSettingsStore((s) => s.setWindowStyle)
  const relaunchApp = useSettingsStore((s) => s.relaunchApp)
  const rememberWindowLayout = useSettingsStore(
    (s) => s.values.rememberWindowLayout
  )
  const setRememberWindowLayout = useSettingsStore(
    (s) => s.setRememberWindowLayout
  )
  const clearWindowLayout = useSettingsStore((s) => s.clearWindowLayout)
  const copy = strings.settings.appearance
  const appliedWindowStyle = useAppliedWindowStyle()

  // I111 — Settings opens over a live session, so this button is reachable
  // mid-session. `system_relaunch_app` refuses there because a restart skips
  // the leave handler and loses the session whole; the check is repeated here
  // so the user gets the reason rather than a generic failure, and the reject
  // is handled either way instead of surfacing as an unhandled rejection.
  const handleRelaunch = useCallback(() => {
    if (useSessionStore.getState().status === 'active') {
      toast.error(copy.windowStyle.relaunchDuringSession)
      return
    }
    void relaunchApp().catch(() => {
      toast.error(copy.windowStyle.relaunchFailed)
    })
  }, [relaunchApp, copy.windowStyle])

  // Compare the saved choice against the frame Rust actually applied at boot.
  // The applied value is process-stable even when this pane remounts after the
  // user changes the setting, so the relaunch affordance cannot be fooled by
  // the best-effort localStorage cache changing underneath it.
  const relaunchPending = windowStyle !== appliedWindowStyle

  const handleResetWindow = async () => {
    try {
      await resetWindowToDefault()
      // Forget the tracked geometry too: with remember on, the listener
      // re-captures the fresh default in a beat; with remember off, this
      // clears the leftover so a later re-enable starts clean.
      await clearWindowLayout()
      toast(copy.window.reset.resetToast)
    } catch {
      toast.error(copy.window.reset.resetError)
    }
  }

  return (
    <>
      <SettingsSection heading={copy.heading} hideHeading>
        <SettingsRow
          label={copy.theme.label}
          help={copy.theme.help}
          control={
            <Stepper
              value={mode}
              onValueChange={setMode}
              options={THEMES}
              aria-label={copy.theme.ariaLabel}
            />
          }
        />
        <SettingsRow
          label={copy.reduceMotion.label}
          help={copy.reduceMotion.help}
          control={
            <Switch
              checked={reduceMotion}
              onCheckedChange={(checked) => void setReduceMotion(checked)}
              aria-label={copy.reduceMotion.ariaLabel}
            />
          }
        />
      </SettingsSection>
      <SettingsSection heading={copy.window.heading}>
        <SettingsRow
          label={copy.windowStyle.label}
          help={
            relaunchPending
              ? copy.windowStyle.helpRelaunchOnly
              : copy.windowStyle.helpRelaunchAndDescribe
          }
          control={
            <div className="flex items-center gap-3">
              {relaunchPending ? (
                <Button variant="outline" size="sm" onClick={handleRelaunch}>
                  {copy.windowStyle.relaunchCta}
                </Button>
              ) : null}
              <Stepper
                value={windowStyle}
                onValueChange={(next) => void setWindowStyle(next)}
                options={WINDOW_STYLES}
                aria-label={copy.windowStyle.ariaLabel}
              />
            </div>
          }
        />
        <SettingsRow
          label={copy.window.remember.label}
          help={copy.window.remember.help}
          control={
            <Switch
              checked={rememberWindowLayout}
              onCheckedChange={(checked) =>
                void setRememberWindowLayout(checked)
              }
              aria-label={copy.window.remember.ariaLabel}
            />
          }
        />
        <SettingsRow
          label={copy.window.reset.label}
          help={copy.window.reset.help}
          control={
            <Button
              variant="outline"
              size="sm"
              onClick={() => void handleResetWindow()}
              aria-label={copy.window.reset.resetAriaLabel}
            >
              {copy.window.reset.resetCta}
            </Button>
          }
        />
      </SettingsSection>
    </>
  )
}
