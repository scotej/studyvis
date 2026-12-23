import { useState } from 'react'
import { DownloadIcon, MinusIcon, PlusIcon, RotateCcwIcon } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useReduceMotion } from '@/design/reduce-motion'
import { strings } from '@/strings'

import { saveSessionImage } from './imageSave'
import type { ImageMimeType } from './images'
import type { SessionImage } from './notesStore'

const MIN_ZOOM = 0.5
const MAX_ZOOM = 4
const ZOOM_STEP = 0.25

export type SessionImageViewerProps = {
  image: SessionImage | null
  onOpenChange: (open: boolean) => void
  resolveName: (image: SessionImage) => string
}

export function SessionImageViewer({
  image,
  onOpenChange,
  resolveName,
}: SessionImageViewerProps) {
  const [zoom, setZoom] = useState(1)
  const reduceMotion = useReduceMotion()
  const copy = strings.session.images

  const download = async () => {
    if (!image) return
    try {
      const result = await saveSessionImage(
        image.blob,
        image.filename,
        image.mimeType as ImageMimeType
      )
      if (result === 'saved') toast.success(copy.downloaded)
    } catch {
      toast.error(copy.downloadFailed)
    }
  }

  return (
    <Dialog
      open={image != null}
      onOpenChange={(open) => {
        if (!open) setZoom(1)
        onOpenChange(open)
      }}
    >
      <DialogContent
        className="max-h-[92vh] max-w-[94vw] grid-rows-[auto_minmax(0,1fr)] gap-3"
        aria-describedby={undefined}
      >
        {image && (
          <>
            <div className="flex items-center justify-between gap-5 pr-10">
              <DialogHeader className="min-w-0 gap-0.5">
                <DialogTitle className="truncate pr-0">
                  {copy.viewerTitle(resolveName(image))}
                </DialogTitle>
                <span className="truncate text-xs text-text-muted">
                  {image.filename}
                </span>
              </DialogHeader>
              <div className="flex shrink-0 items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() =>
                    setZoom((value) => Math.max(MIN_ZOOM, value - ZOOM_STEP))
                  }
                  disabled={zoom <= MIN_ZOOM}
                  aria-label={copy.zoomOut}
                >
                  <MinusIcon />
                </Button>
                <span className="min-w-12 text-center text-sm font-semibold text-text-primary tabular-nums">
                  {Math.round(zoom * 100)}%
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() =>
                    setZoom((value) => Math.min(MAX_ZOOM, value + ZOOM_STEP))
                  }
                  disabled={zoom >= MAX_ZOOM}
                  aria-label={copy.zoomIn}
                >
                  <PlusIcon />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setZoom(1)}
                  disabled={zoom === 1}
                  aria-label={copy.resetZoom}
                >
                  <RotateCcwIcon />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  onClick={() => void download()}
                  aria-label={copy.download}
                  className="ml-2"
                >
                  <DownloadIcon />
                </Button>
              </div>
            </div>
            <div
              role="region"
              tabIndex={0}
              aria-label={copy.imageAlt(resolveName(image))}
              className="min-h-0 overflow-auto bg-bg-sunk p-3 focus-visible:-outline-offset-2"
            >
              {reduceMotion && image.frameCount > 1 ? (
                <div className="flex min-h-64 items-center justify-center px-4 text-center text-sm text-text-secondary">
                  {image.filename}
                </div>
              ) : (
                <img
                  src={image.objectUrl}
                  alt={copy.imageAlt(resolveName(image))}
                  style={{
                    width: `${image.width * zoom}px`,
                    maxWidth: zoom <= 1 ? '100%' : 'none',
                  }}
                  className="mx-auto h-auto object-contain"
                />
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
