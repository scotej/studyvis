import { useEffect, useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, waitFor, within } from 'storybook/test'

import {
  __resetDownloadRuntime,
  __resetEngineRuntime,
  __resetHfTokenRuntime,
  __setDownloadRuntime,
  __setEngineRuntime,
  __setHfTokenRuntime,
  clearCurrentAiHardwareIdentity,
  readEngineInfo,
  setCurrentAiHardwareIdentity,
  summariseBenchmark,
  useModelStore,
  useSidecarStore,
  type EngineInfo,
  type EngineProgressEvent,
  type ModelRecord,
} from '@/features/ai'
import { Settings } from '@/features/settings'
import { useSettingsStore } from '@/stores/settingsStore'
import { strings } from '@/strings'

// The whole Settings → AI page, in its frame, with the native side replaced.
// It mounts through Settings because the dialogue box, the cursor and the
// column widths only exist there.

const ACTIVE_ID = 'qwen2_5-vl-3b'

const ENGINE: EngineInfo = {
  supported: true,
  installed: true,
  source: 'bundled',
  version: 'b9095',
  installing: false,
  last_error: null,
  devices: [
    { id: 'Vulkan0', label: 'NVIDIA GeForce RTX 4070 Laptop GPU' },
    { id: 'Vulkan1', label: 'Intel(R) Iris(R) Xe Graphics' },
  ],
  device_error: null,
  hardware_identity: { selection: 'auto', topology: [] },
}

type PageProps = {
  aiOn: boolean
  // Installed models. The first one is in use.
  installed: ReadonlyArray<string>
  measured: boolean
  tokenSaved: boolean
  engine: Partial<EngineInfo>
  engineProgress: EngineProgressEvent | null
  crash: string | null
}

function Page(props: PageProps) {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let disposed = false
    __setEngineRuntime({
      info: async () => {
        setCurrentAiHardwareIdentity(ENGINE.hardware_identity)
        return { ...ENGINE, ...props.engine }
      },
      install: async () => {},
      subscribeProgress: async (handler) => {
        if (props.engineProgress) handler(props.engineProgress)
        return () => {}
      },
    })
    __setHfTokenRuntime({
      present: async () => props.tokenSaved,
      save: async () => {},
      clear: async () => {},
    })
    __setDownloadRuntime({
      paths: async (id) => ({
        dir: `/${id}`,
        model_path: `/${id}/model.gguf`,
        mmproj_path: `/${id}/mmproj.gguf`,
      }),
      installState: async (id) => {
        const file = { exists: props.installed.includes(id), size: 1 }
        return { model: file, mmproj: file }
      },
      subscribeProgress: async () => () => {},
      headCheck: async () => ({ status: 200, content_length: null }),
      startDownload: () => new Promise(() => {}),
      cancelDownload: async () => {},
      remove: async () => {},
    })
    // Ready, so that ThemeProvider's own hydrate doesn't put the defaults back.
    useSettingsStore.setState((s) => ({
      status: 'ready',
      values: { ...s.values, aiFeaturesEnabled: props.aiOn },
    }))
    useSidecarStore.setState({
      status: props.crash === null ? 'idle' : 'errored',
      lastError: props.crash,
    })
    void readEngineInfo().then(() => {
      if (disposed) return
      const records: Record<string, ModelRecord> = Object.fromEntries(
        props.installed.map((modelId, index) => [
          modelId,
          {
            modelId,
            installedAt: 1,
            benchmark: props.measured
              ? summariseBenchmark({
                  samplesSec: [7.1, 7.6, 8.4 + index * 7],
                  completedAtSec: 1,
                  hardwareIdentity: ENGINE.hardware_identity,
                })
              : null,
          },
        ])
      )
      useModelStore.setState({
        status: 'ready',
        error: null,
        records,
        activeModelId: props.installed[0] ?? null,
      })
      setReady(true)
    })
    return () => {
      disposed = true
      clearCurrentAiHardwareIdentity()
      __resetEngineRuntime()
      __resetHfTokenRuntime()
      __resetDownloadRuntime()
      useModelStore.setState({
        status: 'loading',
        records: {},
        activeModelId: null,
      })
      useSidecarStore.setState({ status: 'idle', lastError: null })
      useSettingsStore.setState((s) => ({
        values: { ...s.values, aiFeaturesEnabled: false },
      }))
    }
  }, [props])
  return ready ? (
    <Settings initialCategory="ai" onClose={() => undefined} />
  ) : null
}

const meta = {
  title: 'Features/Settings/AI',
  component: Page,
  parameters: { layout: 'fullscreen' },
  args: {
    aiOn: true,
    installed: [ACTIVE_ID],
    measured: true,
    tokenSaved: false,
    engine: {},
    engineProgress: null,
    crash: null,
  },
} satisfies Meta<typeof Page>

export default meta
type Story = StoryObj<typeof meta>

export const FirstVisit: Story = {
  args: { aiOn: false, installed: [], measured: false },
}

export const TurnedOn: Story = {}

export const EveryRow: Story = {
  args: {
    installed: [ACTIVE_ID, 'gemma3-4b', 'qwen2_5-vl-7b'],
    tokenSaved: true,
  },
  play: async ({ canvasElement }) => {
    const name = await within(canvasElement).findByText(
      strings.settings.ai.warnAfter.label
    )
    const row = name.closest('[data-cursor-row]')!
    row.scrollIntoView({ block: 'start' })
    await userEvent.hover(row)
  },
}

export const EngineRows: Story = {
  args: { tokenSaved: true },
  play: async ({ canvasElement }) => {
    const name = await within(canvasElement).findByText(
      strings.settings.ai.hardware.label
    )
    const row = name.closest('[data-cursor-row]')!
    row.scrollIntoView({ block: 'center' })
    await userEvent.hover(row)
  },
}

export const HardwareMenuOpen: Story = {
  play: async ({ canvasElement }) => {
    const trigger = await within(canvasElement).findByRole('button', {
      name: /AI compute hardware/,
    })
    trigger.scrollIntoView({ block: 'center' })
    await userEvent.click(trigger)
    await waitFor(() =>
      expect(within(document.body).getByRole('menu')).toBeVisible()
    )
  },
}

export const Crashed: Story = {
  args: {
    crash:
      'llama-server exited with code 1: ggml_vulkan: device memory allocation of size 3221225472 failed',
  },
}

export const EngineDownloading: Story = {
  args: {
    aiOn: false,
    installed: [],
    engine: { installed: false, source: null, devices: [] },
    engineProgress: {
      phase: 'downloading',
      bytes_received: 6_400_000,
      total_bytes: 15_800_000,
      error: null,
    },
  },
  play: async ({ canvasElement }) => {
    const name = await within(canvasElement).findByText(
      strings.settings.ai.engine.label
    )
    name.scrollIntoView({ block: 'center' })
  },
}

export const NotSupported: Story = {
  args: {
    aiOn: true,
    engine: {
      supported: false,
      support_error: 'macos_ai_requires_14',
      installed: false,
      source: null,
      devices: [],
    },
  },
}

export const BenchmarkFirst: Story = {
  args: { aiOn: false, measured: false },
  play: async ({ canvasElement }) => {
    const toggle = await within(canvasElement).findByRole('switch', {
      name: strings.settings.ai.enable.ariaLabel,
    })
    await waitFor(() => expect(toggle).toBeEnabled())
    await userEvent.click(toggle)
    await waitFor(() =>
      expect(
        within(document.body).getByRole('dialog', {
          name: strings.settings.ai.benchmarkWarning.title,
        })
      ).toBeVisible()
    )
  },
}
