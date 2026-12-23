import { useEffect, useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, within } from 'storybook/test'

import { CursorHelp, CursorScope } from '@/components/CursorScope'
import { Toaster } from '@/components/ui/sonner'
import {
  ModelPicker,
  ModelGuide,
  emptyPickerState,
  INFERENCE_ENGINE_FINGERPRINT,
  SUPPORTED_MODELS,
  clearCurrentAiHardwareIdentity,
  setCurrentAiHardwareIdentity,
  type PickerStateForModel,
  type ModelRecord,
} from '@/features/ai'
import { strings } from '@/strings'

function makeRecord(p95Sec: number, p50Sec = p95Sec * 0.85): ModelRecord {
  const samplesSec = [p50Sec, p50Sec * 1.05, p95Sec]
  return {
    modelId: 'mock',
    benchmark: {
      samplesSec,
      p50Sec,
      p95Sec,
      sampleIntervalSec: Math.max(5, Math.ceil(p95Sec + 1)),
      completedAtSec: Math.floor(Date.now() / 1000),
      engineFingerprint: INFERENCE_ENGINE_FINGERPRINT,
      hardwareIdentity: { selection: 'auto', topology: [] },
    },
    installedAt: Date.now(),
  }
}

type StoryArgs = {
  installed: Record<string, ModelRecord | null>
  activeModelId?: string | null
  hfTokenPresent: boolean
  pickerOverrides?: Record<string, Partial<PickerStateForModel>>
  actionsLocked?: boolean
}

function Harness({
  installed,
  activeModelId,
  hfTokenPresent,
  pickerOverrides,
  actionsLocked,
}: StoryArgs) {
  const [hfPresent, setHfPresent] = useState(hfTokenPresent)
  // Storybook does not mount the native engine/sidecar bridges. Seed the same
  // resolved identity used by the speed records before ModelPicker renders,
  // so its non-reactive benchmark freshness check cannot see an initial null.
  // The effect is cleanup only between story switches.
  const [identityReady] = useState(() => {
    setCurrentAiHardwareIdentity({ selection: 'auto', topology: [] })
    return true
  })
  useEffect(() => {
    return () => clearCurrentAiHardwareIdentity()
  }, [])
  if (!identityReady) return null
  const baseline = emptyPickerState()
  const perModel: Record<string, PickerStateForModel> = Object.fromEntries(
    SUPPORTED_MODELS.map((spec) => {
      const installState =
        installed[spec.id] != null
          ? { modelExists: true, mmprojExists: true }
          : { modelExists: false, mmprojExists: false }
      return [
        spec.id,
        {
          ...baseline[spec.id],
          installState,
          record: installed[spec.id] ?? null,
          ...(pickerOverrides?.[spec.id] ?? {}),
        } satisfies PickerStateForModel,
      ]
    })
  )
  const records = Object.fromEntries(
    Object.entries(installed)
      .filter((entry): entry is [string, ModelRecord] => entry[1] != null)
      .map(([id, record]) => [id, record])
  )
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-5 p-8">
      <CursorScope>
        <ModelPicker
          perModel={perModel}
          activeModelId={activeModelId}
          hfTokenPresent={hfPresent}
          actionsLocked={actionsLocked}
          guide={<ModelGuide records={records} />}
          actions={{
            onDownload: () => undefined,
            onActivate: () => undefined,
            onBenchmark: () => undefined,
            onCancel: () => undefined,
            onRemove: () => undefined,
            onSaveHfToken: () => setHfPresent(true),
            onClearHfToken: () => setHfPresent(false),
          }}
        />
        <CursorHelp idle={strings.settings.dialogueIdle} sprite="ai" />
      </CursorScope>
      <Toaster />
    </div>
  )
}

const meta = {
  title: 'Features/ModelPicker',
  component: Harness,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof Harness>

export default meta
type Story = StoryObj<typeof meta>

// ── Variants ──────────────────────────────────────────────────────────

export const NothingInstalled: Story = {
  args: {
    installed: {},
    hfTokenPresent: false,
  },
}

export const OneInstalled: Story = {
  args: {
    installed: {
      'qwen2_5-vl-3b': {
        ...makeRecord(8.4, 7.1),
        modelId: 'qwen2_5-vl-3b',
      },
    },
    activeModelId: 'qwen2_5-vl-3b',
    hfTokenPresent: false,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const card = canvas.getByRole('article', { name: 'Qwen 2.5-VL 3B' })
    expect(within(card).getByText('8.4 s')).toBeVisible()
    expect(
      canvas.queryByText(strings.ai.picker.staleBenchmark)
    ).not.toBeInTheDocument()
    // The row with the cursor says more in the dialogue box.
    await userEvent.hover(card)
    expect(
      canvas.getByText(/Speed on your machine: 8.4 seconds per check/)
    ).toBeVisible()
  },
}

export const InstalledUnbenchmarked: Story = {
  args: {
    installed: {
      'qwen2_5-vl-3b': {
        modelId: 'qwen2_5-vl-3b',
        benchmark: null,
        installedAt: Date.now(),
      },
    },
    activeModelId: null,
    hfTokenPresent: false,
  },
}

export const ActiveUnbenchmarked: Story = {
  args: {
    installed: {
      'qwen2_5-vl-3b': {
        modelId: 'qwen2_5-vl-3b',
        benchmark: null,
        installedAt: Date.now(),
      },
    },
    activeModelId: 'qwen2_5-vl-3b',
    hfTokenPresent: false,
  },
}

export const AllInstalledWithSpeeds: Story = {
  args: {
    installed: {
      moondream2: { ...makeRecord(3.2, 2.7), modelId: 'moondream2' },
      'qwen2_5-vl-3b': {
        ...makeRecord(8.4, 7.1),
        modelId: 'qwen2_5-vl-3b',
      },
      'gemma3-4b': { ...makeRecord(12.8, 11.2), modelId: 'gemma3-4b' },
      'qwen2_5-vl-7b': {
        ...makeRecord(24.6, 21.3),
        modelId: 'qwen2_5-vl-7b',
      },
    },
    activeModelId: 'gemma3-4b',
    hfTokenPresent: true,
  },
}

// A benchmark persisted before the current engine (no/other fingerprint —
// e.g. CPU-era numbers after the Metal-offload update) renders with the
// re-measure hint instead of presenting the speed as current.
export const StaleBenchmark: Story = {
  args: {
    installed: {
      'qwen2_5-vl-3b': {
        ...makeRecord(26.0, 22.5),
        modelId: 'qwen2_5-vl-3b',
        benchmark: {
          ...makeRecord(26.0, 22.5).benchmark!,
          engineFingerprint: undefined,
        },
      },
    },
    activeModelId: 'qwen2_5-vl-3b',
    hfTokenPresent: false,
  },
}

// #47 B2 made Settings reachable mid-session; the picker's mutating actions
// are locked while a session is live so a re-benchmark can't stomp the live
// sample loop's sidecar.
export const LockedDuringSession: Story = {
  args: {
    installed: {
      'qwen2_5-vl-3b': {
        ...makeRecord(8.4, 7.1),
        modelId: 'qwen2_5-vl-3b',
      },
    },
    activeModelId: 'qwen2_5-vl-3b',
    hfTokenPresent: false,
    actionsLocked: true,
  },
}

export const DownloadingMidway: Story = {
  args: {
    installed: {},
    hfTokenPresent: false,
    pickerOverrides: {
      'qwen2_5-vl-3b': {
        phase: 'downloading-model',
        downloadProgress: 0.42,
      },
    },
  },
}

export const Benchmarking: Story = {
  args: {
    installed: {
      'gemma3-4b': { ...makeRecord(12.0), modelId: 'gemma3-4b' },
    },
    hfTokenPresent: true,
    pickerOverrides: {
      'qwen2_5-vl-3b': {
        installState: { modelExists: true, mmprojExists: true },
        phase: 'benchmark-running',
        benchmarkSampleIndex: 2,
        benchmarkSampleTotal: 3,
      },
    },
  },
}

export const PartiallyInstalled: Story = {
  args: {
    installed: {},
    hfTokenPresent: false,
    pickerOverrides: {
      'qwen2_5-vl-3b': {
        installState: { modelExists: true, mmprojExists: false },
        phase: 'idle',
      },
    },
  },
}

// Gemma's row offers three quant levels behind one stepper; installing a
// non-default variant pins the row to it.
// (The old GatedNeedsToken story retired with the gating itself: the
// ggml-org Gemma GGUF mirror needs no Hugging Face token.)
export const QuantVariantInstalled: Story = {
  args: {
    installed: {
      'gemma3-4b-q8_0': {
        ...makeRecord(16.2, 14.0),
        modelId: 'gemma3-4b-q8_0',
      },
    },
    activeModelId: 'gemma3-4b-q8_0',
    hfTokenPresent: false,
  },
}

// The stepper shows one quant level at a time, so the row says which others are
// on disk and which one is in use.
export const SeveralQuantVariantsInstalled: Story = {
  args: {
    installed: {
      'gemma3-4b': { ...makeRecord(12.8, 11.2), modelId: 'gemma3-4b' },
      'gemma3-4b-q8_0': {
        ...makeRecord(16.2, 14.0),
        modelId: 'gemma3-4b-q8_0',
      },
      'gemma3-4b-f16': {
        modelId: 'gemma3-4b-f16',
        benchmark: null,
        installedAt: Date.now(),
      },
    },
    activeModelId: 'gemma3-4b',
    hfTokenPresent: false,
  },
  play: async ({ canvasElement }) => {
    const card = within(
      within(canvasElement).getByRole('article', { name: 'Gemma 3 4B' })
    )
    expect(card.getByText('In use')).toBeVisible()
    await userEvent.click(card.getByRole('radio', { name: 'Q4_K_M' }))
    expect(card.getByText('In use: Q4_K_M.')).toBeVisible()
    expect(card.getByText('Also installed: f16.')).toBeVisible()
  },
}

// No model in the catalog is gated today. This keeps the token form and the
// blocked download inside the a11y gate for when one is.
export const GatedNeedsToken: Story = {
  args: {
    installed: {},
    hfTokenPresent: false,
    pickerOverrides: {
      'qwen2_5-vl-3b': {
        spec: {
          ...SUPPORTED_MODELS.find((spec) => spec.id === 'qwen2_5-vl-3b')!,
          gated: true,
        },
      },
    },
  },
}

export const Verifying: Story = {
  args: {
    installed: {},
    hfTokenPresent: false,
    pickerOverrides: { 'qwen2_5-vl-3b': { phase: 'verifying' } },
  },
}

export const CancelFailed: Story = {
  args: {
    installed: {},
    hfTokenPresent: false,
    pickerOverrides: {
      'qwen2_5-vl-3b': {
        phase: 'cancelling',
        errorMessage: 'Cancellation IPC failed',
      },
    },
  },
}

export const FailedDownload: Story = {
  args: {
    installed: {},
    hfTokenPresent: false,
    pickerOverrides: {
      'qwen2_5-vl-7b': {
        phase: 'failed',
        errorMessage:
          'Server reported 4683072100 bytes for model but the manifest expects 4683072032. The model manifest may be stale.',
      },
    },
  },
}

// A4 — an interrupted download with a known partial on disk: the primary
// action reads "Resume download" (backend Range-resumes the `.tmp`) and a
// note shows how much already landed.
export const ResumableDownload: Story = {
  args: {
    installed: {},
    hfTokenPresent: false,
    pickerOverrides: {
      'qwen2_5-vl-3b': {
        phase: 'idle',
        record: {
          modelId: 'qwen2_5-vl-3b',
          benchmark: null,
          installedAt: null,
          interruptedDownload: {
            bytesReceived: 2_900_000_000,
            at: Date.now(),
          },
        },
      },
    },
  },
}

// The guide open: a closed table isn't in the document, so this story keeps it
// inside the a11y gate.
export const GuideExpanded: Story = {
  args: {
    installed: {},
    hfTokenPresent: false,
  },
  render: () => (
    <div className="mx-auto max-w-4xl p-8">
      <ModelGuide records={{}} defaultOpen />
    </div>
  ),
}

export const UnavailableSelectedModel: Story = {
  args: {
    installed: {
      moondream2: { ...makeRecord(3.2, 2.7), modelId: 'moondream2' },
    },
    activeModelId: 'moondream2',
    hfTokenPresent: false,
    actionsLocked: true,
  },
  play: async ({ canvasElement }) => {
    const card = within(canvasElement).getByRole('article', {
      name: 'Moondream 2',
    })
    expect(within(card).getByText('Unavailable')).toBeVisible()
    expect(within(card).getByText('Previously selected')).toBeVisible()
    expect(
      within(card).getByRole('button', { name: 'Remove Moondream 2' })
    ).toBeEnabled()
    expect(
      within(card).queryByRole('button', { name: 'Use model' })
    ).not.toBeInTheDocument()
    expect(within(card).queryByText('In use')).not.toBeInTheDocument()
    expect(
      within(card).queryByRole('button', { name: /[Bb]enchmark/ })
    ).not.toBeInTheDocument()
  },
}

export const UnavailableInterruptedModel: Story = {
  args: {
    installed: {},
    hfTokenPresent: false,
    pickerOverrides: {
      moondream2: {
        record: {
          modelId: 'moondream2',
          benchmark: null,
          installedAt: null,
          interruptedDownload: { bytesReceived: 1024, at: 1 },
        },
      },
    },
  },
  play: async ({ canvasElement }) => {
    const card = within(canvasElement).getByRole('article', {
      name: 'Moondream 2',
    })
    expect(
      within(card).getByRole('button', { name: 'Remove Moondream 2' })
    ).toBeEnabled()
    expect(
      within(card).queryByRole('button', { name: 'Resume download' })
    ).not.toBeInTheDocument()
  },
}
