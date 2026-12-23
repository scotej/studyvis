import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, userEvent, within } from 'storybook/test'
import { MirrorHostPanel } from '@/features/mirror/MirrorHostPanel'
import { strings } from '@/strings'

const config = {
  urls: ['https://192.168.1.12:8443/', 'https://127.0.0.1:8443/'],
  password: 'DEMOPA55',
  fingerprint: 'abcd'.repeat(16),
  certificateUrl: 'http://192.168.1.12:8444/certificate.crt',
  certificateUrls: ['http://192.168.1.12:8444/certificate.crt'],
  expiresAt: Date.UTC(2029, 0, 1),
  generation: 'demo-generation',
}
const meta = {
  title: 'Session/BrowserCompanionHost',
  component: MirrorHostPanel,
  args: {
    config: null,
    starting: false,
    connected: false,
    takeover: false,
    onStart: fn(async () => {}),
    onStop: fn(async () => {}),
  },
  decorators: [
    (Story) => (
      // The desktop pop-up it lives in: same frame, width and title.
      <div className="pixel-box flex max-w-lg flex-col gap-4 p-3">
        <h2 className="text-lg leading-tight font-bold text-text-primary">
          {strings.mirror.title}
        </h2>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof MirrorHostPanel>
export default meta
type Story = StoryObj<typeof meta>
export const Start: Story = {}
export const Pairing: Story = { args: { config } }
export const MultipleInterfaces: Story = {
  args: {
    config: {
      ...config,
      urls: ['https://10.0.0.4:8443', 'https://192.168.1.12:8443'],
      certificateUrl: 'http://10.0.0.4:8444/certificate.crt',
      certificateUrls: [
        'http://10.0.0.4:8444/certificate.crt',
        'http://192.168.1.12:8444/certificate.crt',
      ],
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const links = canvas.getAllByRole('textbox', { name: strings.mirror.link })
    await expect(links).toHaveLength(1)
    await expect(links[0]).toHaveValue('https://10.0.0.4:8443')
    await expect(
      canvas.queryByRole('textbox', {
        name: strings.mirror.certificateDownload,
      })
    ).not.toBeInTheDocument()
  },
}
export const SwitchAddress: Story = {
  args: MultipleInterfaces.args,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByText(strings.mirror.otherAddresses))
    await userEvent.click(
      canvas.getByRole('button', {
        name: `${strings.mirror.useAddress}: 192.168.1.12`,
      })
    )
    await expect(
      canvas.getByRole('textbox', { name: strings.mirror.link })
    ).toHaveValue('https://192.168.1.12:8443')
  },
}
export const LoopbackOnly: Story = {
  args: {
    config: {
      ...config,
      urls: ['https://127.0.0.1:8443/'],
      certificateUrl: 'http://127.0.0.1:8444/certificate.crt',
      certificateUrls: ['http://127.0.0.1:8444/certificate.crt'],
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByRole('alert')).toHaveTextContent(
      strings.mirror.loopbackOnly
    )
  },
}
export const BlockedNetwork: Story = {
  args: {
    config,
    diagnostic: {
      address: '100.72.4.9',
      problem: 'blocked_network',
      at: 0,
    },
  },
}
export const CertificateNotTrusted: Story = {
  args: {
    config,
    diagnostic: { address: '192.168.1.40', problem: 'certificate', at: 0 },
  },
}
// The disclosures are rows: one gold cursor, and the arrow keys move it.
export const CurrentRow: Story = {
  args: MultipleInterfaces.args,
  play: async ({ canvasElement }) => {
    await userEvent.hover(
      within(canvasElement).getByText(strings.mirror.certificateSetup)
    )
  },
}
export const Troubleshooting: Story = {
  args: { config },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByText(strings.mirror.troubleshooting))
  },
}
export const CertificateSetup: Story = {
  args: { config },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByText(strings.mirror.certificateSetup))
  },
}
export const Connected: Story = {
  args: { config, connected: true, takeover: true },
}
export const Expired: Story = {
  args: { config: { ...config, expiresAt: 1 }, takeover: true },
}
export const Starting: Story = { args: { starting: true } }
