import {
  CircleCheckIcon,
  InfoIcon,
  OctagonXIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import { Toaster as Sonner, type ToasterProps } from 'sonner'

import { useTheme } from '@/design/theme-context'

// `toast.loading()` is intentionally unstyled here per DESIGN-SYSTEM.md §10
// (no spinners). Async progress should be shown via Skeleton placeholders in
// the affected UI, not as a toast.
const Toaster = ({ ...props }: ToasterProps) => {
  const { mode, resolved } = useTheme()
  const sonnerTheme: ToasterProps['theme'] =
    mode === 'auto' ? 'system' : resolved

  return (
    <Sonner
      theme={sonnerTheme}
      // The bottom of a page belongs to its dialogue box, and to the controls in
      // a session. The middle, just under the title row, is free on every screen:
      // names are on the left and controls on the right.
      position="top-center"
      offset={{ top: 64 }}
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
      }}
      style={
        {
          '--normal-bg': 'var(--bg-raised)',
          '--normal-text': 'var(--text-primary)',
          '--normal-border': 'var(--border-strong)',
        } as React.CSSProperties
      }
      {...props}
    />
  )
}

export { Toaster }
