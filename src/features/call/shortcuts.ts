// The two shortcuts people already know from other calls. They work while the
// window has the keyboard; the app-wide push-to-talk and mic shortcuts work
// everywhere.

import { useEffect } from 'react'

import { isMacLikePlatform } from '@/lib/utils'

type CallShortcut = { code: string; key: string; aria: string }

export const CALL_SHORTCUTS = {
  mic: { code: 'KeyD', key: 'D', aria: 'Meta+D Control+D' },
  camera: { code: 'KeyE', key: 'E', aria: 'Meta+E Control+E' },
} satisfies Record<string, CallShortcut>

export function shortcutLabel(shortcut: CallShortcut): string {
  return isMacLikePlatform() ? `⌘${shortcut.key}` : `Ctrl+${shortcut.key}`
}

export function useCallShortcuts(
  onToggleMic: () => void,
  onToggleCamera: () => void
): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.shiftKey || event.altKey) return
      const wanted = isMacLikePlatform()
        ? event.metaKey && !event.ctrlKey
        : event.ctrlKey && !event.metaKey
      if (!wanted) return
      if (event.code === CALL_SHORTCUTS.mic.code) onToggleMic()
      else if (event.code === CALL_SHORTCUTS.camera.code) onToggleCamera()
      else return
      event.preventDefault()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onToggleMic, onToggleCamera])
}
