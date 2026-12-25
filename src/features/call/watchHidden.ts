// Long enough that switching windows for a moment changes nothing.
const HIDDEN_GRACE_MS = 2_000

// Tells when the window has gone out of sight (minimized, or closed to the tray)
// and when it is back.
export function watchHidden(onChange: (hidden: boolean) => void): () => void {
  let hidden = false
  let timer: ReturnType<typeof setTimeout> | undefined
  const set = (next: boolean) => {
    if (next === hidden) return
    hidden = next
    onChange(next)
  }
  const update = () => {
    clearTimeout(timer)
    if (document.visibilityState === 'hidden') {
      timer = setTimeout(() => set(true), HIDDEN_GRACE_MS)
    } else {
      set(false)
    }
  }
  document.addEventListener('visibilitychange', update)
  update()
  return () => {
    clearTimeout(timer)
    document.removeEventListener('visibilitychange', update)
  }
}
