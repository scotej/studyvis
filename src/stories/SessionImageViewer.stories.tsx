import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'

import { Button } from '@/components/ui/button'
import { SessionImageViewer } from '@/features/session/SessionImageViewer'
import type { SessionImage } from '@/features/session/notesStore'
import { tokens } from '@/design/tokens'

// A page of notes, big enough to zoom into.
function drawNotes(): string {
  const canvas = document.createElement('canvas')
  canvas.width = 1200
  canvas.height = 800
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  const { paper, ink, blue } = tokens.color.sprite
  ctx.fillStyle = paper
  ctx.fillRect(0, 0, 1200, 800)
  ctx.fillStyle = blue
  ctx.fillRect(80, 80, 420, 28)
  ctx.fillStyle = ink
  for (let line = 0; line < 9; line += 1) {
    ctx.fillRect(80, 170 + line * 60, 640 + ((line * 137) % 380), 12)
  }
  return canvas.toDataURL('image/png')
}

const image: SessionImage = {
  id: 'alice:1:1',
  fromEdPubkeyHex: 'alice',
  mine: false,
  blob: new Blob([], { type: 'image/png' }),
  objectUrl: drawNotes(),
  filename: 'linear-algebra-notes.png',
  mimeType: 'image/png',
  width: 1200,
  height: 800,
  frameCount: 1,
  ts: 1,
}

function ViewerStory() {
  const [open, setOpen] = useState(true)
  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}>
        Open image
      </Button>
      <SessionImageViewer
        image={open ? image : null}
        onOpenChange={setOpen}
        resolveName={() => 'Alice'}
      />
    </>
  )
}

const meta = {
  title: 'Session/SessionImageViewer',
  component: SessionImageViewer,
  args: {
    image,
    onOpenChange: () => {},
    resolveName: () => 'Alice',
  },
  render: () => <ViewerStory />,
} satisfies Meta<typeof SessionImageViewer>

export default meta
type Story = StoryObj<typeof meta>

export const Open: Story = {}
