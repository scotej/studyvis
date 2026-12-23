// S4 — Speaker/headphone output picker for the session footer. Mirrors
// AudioDevicePicker (the mic picker) but enumerates `audiooutput` devices and
// applies the choice per-tile via HTMLMediaElement.setSinkId (wired in
// SessionView → VideoTile). setSinkId is unsupported in macOS WKWebView, so
// the component renders nothing there — feature-detected via
// setSinkIdSupported() — rather than offering a control that silently no-ops.

import { useEffect, useState } from 'react'
import { Volume2Icon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  listAudioOutputs,
  setSinkIdSupported,
  watchAudioDevices,
  type AudioInputOption,
} from '@/features/session/audioDevices'
import { logger } from '@/lib/log'

const log = logger.child('media.devices')

import { strings } from '@/strings'

export type AudioOutputPickerProps = {
  currentDeviceId: string | null
  onSelect: (deviceId: string) => void
  compact?: boolean
}

export function AudioOutputPicker({
  currentDeviceId,
  onSelect,
  compact = false,
}: AudioOutputPickerProps) {
  const [supported] = useState(() => setSinkIdSupported())
  const [devices, setDevices] = useState<AudioInputOption[]>([])

  useEffect(() => {
    if (!supported) return
    return watchAudioDevices(listAudioOutputs, setDevices, (err) =>
      log.error('enumerate.failed', { direction: 'output', err })
    )
  }, [supported])

  if (!supported) return null

  const active = devices.find((d) => d.deviceId === currentDeviceId)
  const label = active?.label ?? strings.session.output.systemDefault

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          // The size's own padding for a button with an icon is wider.
          className="has-[>svg]:px-1.5"
          aria-label={strings.session.output.ariaLabel(label)}
          title={strings.session.output.ariaLabel(label)}
        >
          <Volume2Icon />
          <span
            className={
              compact
                ? 'hidden max-w-[14ch] truncate xl:inline'
                : 'max-w-[14ch] truncate'
            }
          >
            {label}
          </span>
          <span aria-hidden="true" className="pixel-chevron rotate-90" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-64">
        <DropdownMenuLabel>
          {strings.session.output.menuLabel}
        </DropdownMenuLabel>
        {/* See AudioDevicePicker — radio semantics replace the dead
            data-active attribute; unpinned (OS default) shows no checked
            row deliberately. */}
        <DropdownMenuRadioGroup
          value={currentDeviceId ?? ''}
          onValueChange={(deviceId) => onSelect(deviceId)}
        >
          {devices.map((d) => (
            <DropdownMenuRadioItem key={d.deviceId} value={d.deviceId}>
              <span className="truncate">{d.label}</span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        {devices.length === 0 ? (
          <DropdownMenuItem disabled>
            {strings.session.output.empty}
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
