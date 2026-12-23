import {
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  BotIcon,
  GripHorizontalIcon,
  ImagePlusIcon,
  MessageCircleIcon,
  PlusIcon,
  SendIcon,
  UserIcon,
} from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { useReduceMotion } from '@/design/reduce-motion'
import {
  AiAgentError,
  getAiPlatformSupported,
  useAiPlatformSupported,
  useModelStore,
} from '@/features/ai'
import { getModelUnavailableReason } from '@/features/ai/models'
import { useIdentity } from '@/features/identity'
import { signWithKeyring } from '@/lib/db/identity'
import { cn } from '@/lib/utils'
import type { TopicAction } from '@/lib/trystero'
import { useAuditStore } from '@/stores/auditStore'
import { useSessionStore } from '@/stores/sessionStore'
import { useSettingsStore } from '@/stores/settingsStore'
import { strings } from '@/strings'
import type {
  MirrorChatControls,
  MirrorChatSnapshot,
} from '@/features/mirror/sessionBridge'
import type { PeerSnapshot } from '@/stores/sessionStore'

import {
  buildDirectMessagePayload,
  DIRECT_MESSAGE_ACTION,
  DIRECT_MESSAGE_MAX_LENGTH,
  sendDirectMessageToPeer,
  type DirectMessagePayload,
  verifyIncomingDirectMessage,
} from './directMessages'
import { NOTE_MAX_LENGTH } from './notes'
import type { SessionImage, SessionNote } from './notesStore'
import {
  handleSessionChatText,
  SESSION_CHAT_MAX_AUDIT_CONTEXT,
  SESSION_CHAT_MAX_MESSAGE_LENGTH,
  type SessionAiMessage,
} from './sessionChatAi'

const MIN_PANEL_HEIGHT = 220
const MAX_PANEL_HEIGHT = 620
const DEFAULT_PANEL_HEIGHT = 300
const MAX_DIRECT_THREAD_MESSAGES = 100
const MAX_AI_THREAD_MESSAGES = 40
const MAX_DIRECT_MESSAGE_IDS = 400

type ChatTab = 'group' | 'ai' | `dm:${string}`

type DirectMessage = {
  id: string
  mine: boolean
  text: string
  ts: number
}

type AiDisplayMessage = SessionAiMessage & {
  id: string
  failed?: boolean
}

const copy = strings.session.chat

function aiErrorCopy(error: unknown): string {
  if (!(error instanceof AiAgentError)) return copy.aiFailed
  switch (error.code) {
    case 'sidecar_unavailable':
      return copy.aiUnavailable
    case 'timeout':
      return copy.aiTimedOut
    default:
      return copy.aiFailed
  }
}

function directMessagesAllowedNow(): boolean {
  const livePeers = Object.values(useSessionStore.getState().peers)
  return livePeers.filter((peer) => peer.edPubkeyHex != null).length >= 2
}

export type SessionNotesPanelProps = {
  notes: ReadonlyArray<SessionNote>
  images: ReadonlyArray<SessionImage>
  resolveName: (item: SessionNote | SessionImage) => string
  onSend: (text: string) => void
  onSendImage: (file: File) => void
  onOpenImage: (image: SessionImage) => void
  mirror?: {
    sessionId: string
    peers: Record<string, PeerSnapshot>
    aiAvailable: boolean
    chat: MirrorChatSnapshot
    controls: MirrorChatControls
    disabled?: boolean
  }
  bridge?: {
    publish: (snapshot: MirrorChatSnapshot) => void
    register: (controls: MirrorChatControls) => () => void
    prepareAi?: () => Promise<boolean>
    notify?: (notification: {
      title: string
      body: string
      onlyWhenHidden?: boolean
    }) => void
  }
}

export function SessionNotesPanel({
  notes,
  images,
  resolveName,
  onSend,
  onSendImage,
  onOpenImage,
  mirror,
  bridge,
}: SessionNotesPanelProps) {
  const headingId = useId()
  const noteCopy = strings.session.notes
  const imageCopy = strings.session.images
  const reduceMotion = useReduceMotion()
  const { identity } = useIdentity()
  const room = useSessionStore((state) => state.room)
  const storedSessionTopic = useSessionStore((state) => state.sessionTopic)
  const storedPeers = useSessionStore((state) => state.peers)
  const sessionTopic = mirror?.sessionId ?? storedSessionTopic
  const peers = mirror?.peers ?? storedPeers
  const declaredStudyTopic = useSessionStore(
    (state) => state.declaredStudyTopic
  )
  const aiPreferenceEnabled = useSettingsStore(
    (state) => state.values.aiFeaturesEnabled
  )
  const aiPlatformSupported = useAiPlatformSupported(
    !mirror && aiPreferenceEnabled
  )
  const aiFeaturesEnabled = aiPreferenceEnabled && aiPlatformSupported === true
  const activeModelId = useModelStore((state) => state.activeModelId)
  const auditEvents = useAuditStore((state) => state.events)

  const [activeTab, setActiveTab] = useState<ChatTab>('group')
  const [openTabs, setOpenTabs] = useState<ChatTab[]>(['group'])
  const [draft, setDraft] = useState('')
  const [panelHeight, setPanelHeight] = useState(
    mirror ? 220 : DEFAULT_PANEL_HEIGHT
  )
  const [localDirectMessages, setDirectMessages] = useState<
    Record<string, DirectMessage[]>
  >({})
  const [localAiMessages, setAiMessages] = useState<AiDisplayMessage[]>([])
  const [localAiSending, setAiSending] = useState(false)
  const [localDirectSending, setDirectSending] = useState(false)
  const directMessages = mirror?.chat.directMessages ?? localDirectMessages
  const aiMessages = mirror?.chat.aiMessages ?? localAiMessages
  const aiSending = mirror?.chat.aiSending ?? localAiSending
  const directSending = mirror?.chat.directSending ?? localDirectSending
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const stopResizeRef = useRef<(() => void) | null>(null)
  const activeTabRef = useRef<ChatTab>(activeTab)
  const aiAbortRef = useRef<AbortController | null>(null)
  const aiSendingRef = useRef(false)
  const aiRequestGenerationRef = useRef(0)
  const directSendingRef = useRef(false)
  const directSendGenerationRef = useRef(0)
  const directMessageIdsRef = useRef(new Set<string>())
  const directActionRef = useRef<TopicAction<DirectMessagePayload> | undefined>(
    undefined
  )

  useLayoutEffect(() => {
    activeTabRef.current = activeTab
  }, [activeTab])

  const myEdPubkeyHex = identity?.ed_pubkey_hex ?? null
  const peerList = useMemo(
    () =>
      Object.values(peers)
        .filter(
          (peer): peer is typeof peer & { edPubkeyHex: string } =>
            peer.edPubkeyHex != null
        )
        .sort((a, b) =>
          (a.displayName ?? a.edPubkeyHex).localeCompare(
            b.displayName ?? b.edPubkeyHex
          )
        ),
    [peers]
  )
  const peerByEd = useMemo(
    () => new Map(peerList.map((peer) => [peer.edPubkeyHex, peer])),
    [peerList]
  )
  // A one-to-one session already has a private voice channel. DMs become
  // useful only when at least three people are present, matching issue #186.
  const showDirectMessageOptions = peerList.length >= 2
  const aiAvailable =
    mirror?.aiAvailable ??
    (aiFeaturesEnabled &&
      activeModelId != null &&
      !getModelUnavailableReason(activeModelId))

  const groupEntries = useMemo(
    () => [...notes, ...images].sort((a, b) => a.ts - b.ts),
    [images, notes]
  )
  const activePeerEd = activeTab.startsWith('dm:') ? activeTab.slice(3) : null
  const activePeer = activePeerEd ? peerByEd.get(activePeerEd) : undefined
  const activeDirectMessages = activePeerEd
    ? (directMessages[activePeerEd] ?? [])
    : []
  const entriesKey =
    activeTab === 'group'
      ? groupEntries.map((entry) => `${entry.id}:${entry.ts}`).join('|')
      : activeTab === 'ai'
        ? aiMessages.map((message) => message.id).join('|')
        : activeDirectMessages.map((message) => message.id).join('|')

  useLayoutEffect(() => {
    const element = scrollRef.current
    if (element) element.scrollTop = element.scrollHeight
  }, [entriesKey, activeTab])

  useEffect(() => {
    setDraft('')
  }, [activeTab])

  useEffect(() => {
    return () => stopResizeRef.current?.()
  }, [])

  useEffect(() => {
    setActiveTab('group')
    setOpenTabs(['group'])
    setDraft('')
    setDirectMessages({})
    setAiMessages([])
    setAiSending(false)
    aiSendingRef.current = false
    setDirectSending(false)
    directSendingRef.current = false
    directMessageIdsRef.current.clear()
    return () => {
      aiRequestGenerationRef.current += 1
      directSendGenerationRef.current += 1
      aiAbortRef.current?.abort()
      aiAbortRef.current = null
    }
  }, [sessionTopic])

  useEffect(() => {
    if (mirror || !room || !sessionTopic || !myEdPubkeyHex) return
    let stopped = false
    const action = room.makeAction<DirectMessagePayload>(DIRECT_MESSAGE_ACTION)
    directActionRef.current = action
    action.receive((data, peerId) => {
      if (stopped || !directMessagesAllowedNow()) return
      const expectedSender =
        useSessionStore.getState().peers[peerId]?.edPubkeyHex ?? null
      const verified = verifyIncomingDirectMessage(
        data,
        expectedSender,
        myEdPubkeyHex,
        sessionTopic
      )
      if (!verified) return
      const peerKey = verified.from_ed_pubkey
      const messageId = verified.sig
      if (directMessageIdsRef.current.has(messageId)) return
      directMessageIdsRef.current.add(messageId)
      if (directMessageIdsRef.current.size > MAX_DIRECT_MESSAGE_IDS) {
        const oldestId = directMessageIdsRef.current.values().next().value
        if (oldestId) directMessageIdsRef.current.delete(oldestId)
      }
      setDirectMessages((current) => ({
        ...current,
        [peerKey]: [
          ...(current[peerKey] ?? []),
          {
            id: messageId,
            mine: false,
            text: verified.text,
            ts: verified.ts,
          },
        ].slice(-MAX_DIRECT_THREAD_MESSAGES),
      }))
      bridge?.notify?.({
        title: strings.notifications.directMessage.title,
        body: strings.notifications.directMessage.body(
          useSessionStore.getState().peers[peerId]?.displayName ??
            strings.session.peerFallback(peerId),
          verified.text
        ),
        onlyWhenHidden: true,
      })
      setOpenTabs((current) => {
        const tab = `dm:${peerKey}` as const
        return current.includes(tab) ? current : [...current, tab]
      })
    })
    return () => {
      stopped = true
      directActionRef.current = undefined
    }
  }, [myEdPubkeyHex, room, sessionTopic, mirror, bridge])

  // Close stale DM tabs when a peer leaves; messages remain in memory only
  // until the session view unmounts, so a reconnect can restore the thread.
  useEffect(() => {
    const focusedTab = document.activeElement
      ?.closest<HTMLElement>('[data-chat-tab]')
      ?.getAttribute('data-chat-tab') as ChatTab | null | undefined
    const activeDirectTabInvalid =
      activePeerEd != null &&
      (!showDirectMessageOptions || !peerByEd.has(activePeerEd))
    setOpenTabs((current) => {
      const next = current.filter(
        (tab) =>
          !tab.startsWith('dm:') ||
          (showDirectMessageOptions && peerByEd.has(tab.slice(3)))
      )
      return next.length === current.length ? current : next
    })
    if (activeDirectTabInvalid) setActiveTab('group')
    if (
      focusedTab?.startsWith('dm:') &&
      (!showDirectMessageOptions || !peerByEd.has(focusedTab.slice(3)))
    ) {
      requestAnimationFrame(() =>
        document.getElementById(`${headingId}-tab-group`)?.focus()
      )
    }
  }, [activePeerEd, headingId, peerByEd, showDirectMessageOptions])

  const openTab = (tab: ChatTab) => {
    if (
      tab.startsWith('dm:') &&
      (!showDirectMessageOptions || !peerByEd.has(tab.slice(3)))
    ) {
      return
    }
    setOpenTabs((current) =>
      current.includes(tab) ? current : [...current, tab]
    )
    setActiveTab(tab)
  }

  const closeTab = (tab: ChatTab) => {
    if (tab === 'group') return
    const tabIndex = openTabs.indexOf(tab)
    const nextTabs = openTabs.filter((candidate) => candidate !== tab)
    const nextActive =
      activeTab === tab
        ? (nextTabs[Math.max(0, tabIndex - 1)] ?? 'group')
        : activeTab
    setOpenTabs(nextTabs)
    setActiveTab(nextActive)
    requestAnimationFrame(() =>
      document.getElementById(tabId(nextActive))?.focus()
    )
  }

  const submitGroup = () => {
    const text = draft.trim()
    if (!text) return
    onSend(text)
    setDraft('')
  }

  const submitDirectMessage = async (
    providedText = draft,
    providedRecipient = activePeerEd,
    propagateFailure = false
  ) => {
    const text = providedText.trim()
    if (mirror && providedRecipient && text) {
      setDraft('')
      await mirror.controls.sendDirectMessage(providedRecipient, text)
      return
    }
    const recipient = providedRecipient
      ? peerByEd.get(providedRecipient)
      : undefined
    if (
      !text ||
      directSendingRef.current ||
      !showDirectMessageOptions ||
      !providedRecipient ||
      !recipient ||
      !sessionTopic ||
      !myEdPubkeyHex ||
      !directActionRef.current
    ) {
      return
    }
    const requestTab = activeTab
    const requestSessionTopic = sessionTopic
    const recipientEdPubkeyHex = providedRecipient
    const recipientPeerId = recipient.peerId
    const action = directActionRef.current
    const generation = ++directSendGenerationRef.current
    directSendingRef.current = true
    setDraft('')
    setDirectSending(true)

    const requestIsCurrent = () => {
      if (directSendGenerationRef.current !== generation) return false
      const session = useSessionStore.getState()
      return (
        session.sessionTopic === requestSessionTopic &&
        session.room === room &&
        session.status === 'active' &&
        directMessagesAllowedNow() &&
        session.peers[recipientPeerId]?.edPubkeyHex === recipientEdPubkeyHex
      )
    }

    try {
      const payload = await buildDirectMessagePayload({
        sessionTopic: requestSessionTopic,
        myEdPubkeyHex,
        recipientEdPubkeyHex,
        text,
        sign: signWithKeyring,
      })
      if (!requestIsCurrent()) return
      await sendDirectMessageToPeer(action, payload, recipientPeerId)
      if (!requestIsCurrent()) return
      setDirectMessages((current) => ({
        ...current,
        [recipientEdPubkeyHex]: [
          ...(current[recipientEdPubkeyHex] ?? []),
          {
            id: payload.sig,
            mine: true,
            text: payload.text,
            ts: payload.ts,
          },
        ].slice(-MAX_DIRECT_THREAD_MESSAGES),
      }))
    } catch {
      if (!requestIsCurrent()) return
      toast.error(copy.directMessageSendFailed)
      if (activeTabRef.current === requestTab) {
        setDraft((current) => (current.length === 0 ? text : current))
      }
      if (propagateFailure) throw new Error(copy.directMessageSendFailed)
    } finally {
      if (directSendGenerationRef.current === generation) {
        directSendingRef.current = false
        setDirectSending(false)
      }
    }
  }

  const submitAi = async (providedText = draft) => {
    const text = providedText.trim()
    if (mirror && text) {
      setDraft('')
      await mirror.controls.sendAi(text)
      return
    }
    if (!text || !aiAvailable || !activeModelId || aiSendingRef.current) return
    const generation = ++aiRequestGenerationRef.current
    const requestSessionTopic = sessionTopic
    const controller = new AbortController()
    aiAbortRef.current?.abort()
    aiAbortRef.current = controller
    aiSendingRef.current = true
    const userMessage: AiDisplayMessage = {
      id: `user:${generation}:${Date.now()}`,
      role: 'user',
      content: text.slice(0, SESSION_CHAT_MAX_MESSAGE_LENGTH),
    }
    const history = aiMessages
      .filter((message) => !message.failed)
      .map(({ role, content }) => ({ role, content }))
    setAiMessages((current) =>
      [...current, userMessage].slice(-MAX_AI_THREAD_MESSAGES)
    )
    setDraft('')
    setAiSending(true)

    const requestIsCurrent = () =>
      !controller.signal.aborted &&
      aiRequestGenerationRef.current === generation &&
      useSessionStore.getState().sessionTopic === requestSessionTopic &&
      useSessionStore.getState().room === room &&
      useSessionStore.getState().status === 'active' &&
      getAiPlatformSupported() &&
      useSettingsStore.getState().values.aiFeaturesEnabled &&
      useModelStore.getState().activeModelId === activeModelId

    try {
      if (bridge?.prepareAi && !(await bridge.prepareAi()))
        throw new AiAgentError('sidecar_unavailable', copy.aiUnavailable)
      if (!requestIsCurrent()) return
      const replyText = await handleSessionChatText({
        text,
        declaredTopic: declaredStudyTopic,
        modelId: activeModelId,
        recentAuditKinds: auditEvents
          .slice(-SESSION_CHAT_MAX_AUDIT_CONTEXT)
          .reverse()
          .map((event) => event.kind),
        history,
        signal: controller.signal,
      })
      if (!requestIsCurrent()) return
      setAiMessages((current) =>
        [
          ...current,
          {
            id: `assistant:${generation}:${Date.now()}`,
            role: 'assistant' as const,
            content: replyText,
          },
        ].slice(-MAX_AI_THREAD_MESSAGES)
      )
      bridge?.notify?.({
        title: strings.notifications.aiReply.title,
        body: strings.notifications.aiReply.body(replyText),
        onlyWhenHidden: true,
      })
    } catch (error) {
      if (!requestIsCurrent()) return
      setAiMessages((current) =>
        [
          ...current.map((message) =>
            message.id === userMessage.id
              ? { ...message, failed: true }
              : message
          ),
          {
            id: `assistant-error:${generation}:${Date.now()}`,
            role: 'assistant' as const,
            content: aiErrorCopy(error),
            failed: true,
          },
        ].slice(-MAX_AI_THREAD_MESSAGES)
      )
    } finally {
      if (aiRequestGenerationRef.current === generation) {
        aiAbortRef.current = null
        aiSendingRef.current = false
        setAiSending(false)
      }
    }
  }

  const chatControlsRef = useRef<MirrorChatControls | null>(null)
  useLayoutEffect(() => {
    // Browser controls must only use handlers from a committed desktop render.
    chatControlsRef.current = {
      sendDirectMessage: (recipient, text) =>
        submitDirectMessage(text, recipient, true),
      sendAi: (text) => submitAi(text),
    }
  })
  useEffect(() => {
    if (!bridge) return
    return bridge.register({
      sendDirectMessage: (recipient, text) =>
        chatControlsRef.current?.sendDirectMessage(recipient, text) ??
        Promise.resolve(),
      sendAi: (text) =>
        chatControlsRef.current?.sendAi(text) ?? Promise.resolve(),
    })
  }, [bridge])
  useEffect(() => {
    bridge?.publish({
      directMessages: localDirectMessages,
      aiMessages: localAiMessages,
      aiSending: localAiSending,
      directSending: localDirectSending,
    })
  }, [
    bridge,
    localDirectMessages,
    localAiMessages,
    localAiSending,
    localDirectSending,
  ])

  useEffect(() => {
    if (!mirror) return
    setOpenTabs((current) => {
      const incoming = Object.keys(mirror.chat.directMessages)
        .filter((key) => peerByEd.has(key) && showDirectMessageOptions)
        .map((key) => `dm:${key}` as const)
      const next = [...new Set([...current, ...incoming])]
      return next.length === current.length ? current : next
    })
  }, [mirror, peerByEd, showDirectMessageOptions])

  const submit = () => {
    if (activeTab === 'group') submitGroup()
    else if (activeTab === 'ai') void submitAi()
    else void submitDirectMessage()
  }

  const beginResize = (event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault()
    stopResizeRef.current?.()
    const startY = event.clientY
    const startHeight = panelHeight
    const onMove = (moveEvent: PointerEvent) => {
      setPanelHeight(
        Math.min(
          MAX_PANEL_HEIGHT,
          Math.max(MIN_PANEL_HEIGHT, startHeight + startY - moveEvent.clientY)
        )
      )
    }
    const stop = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', stop)
      window.removeEventListener('pointercancel', stop)
      stopResizeRef.current = null
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', stop)
    window.addEventListener('pointercancel', stop)
    stopResizeRef.current = stop
  }

  const tabLabel = (tab: ChatTab) => {
    if (tab === 'group') return copy.group
    if (tab === 'ai') return copy.ai
    const key = tab.slice(3)
    return peerByEd.get(key)?.displayName ?? key.slice(0, 8)
  }

  const panelId = `${headingId}-panel`
  const tabId = (tab: ChatTab) => `${headingId}-tab-${tab.replace(':', '-')}`
  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).getAttribute('role') !== 'tab') return
    const currentIndex = openTabs.indexOf(activeTab)
    if (currentIndex < 0) return
    let nextIndex: number
    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % openTabs.length
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + openTabs.length) % openTabs.length
    } else if (event.key === 'Home') {
      nextIndex = 0
    } else if (event.key === 'End') {
      nextIndex = openTabs.length - 1
    } else {
      return
    }
    event.preventDefault()
    const nextTab = openTabs[nextIndex]
    setActiveTab(nextTab)
    requestAnimationFrame(() =>
      document.getElementById(tabId(nextTab))?.focus()
    )
  }

  const inputPlaceholder =
    activeTab === 'group'
      ? noteCopy.placeholder
      : activeTab === 'ai'
        ? copy.aiPlaceholder
        : copy.dmPlaceholder
  const activePeerLabel = activePeer
    ? (activePeer.displayName ?? activePeer.edPubkeyHex.slice(0, 8))
    : null
  const inputAriaLabel =
    activeTab === 'group'
      ? noteCopy.inputAriaLabel
      : activeTab === 'ai'
        ? copy.aiInputAriaLabel
        : activePeerLabel
          ? copy.dmInputAriaLabel(activePeerLabel)
          : copy.dmPlaceholder
  const sendAriaLabel =
    activeTab === 'group'
      ? noteCopy.sendAriaLabel
      : activeTab === 'ai'
        ? copy.sendAiAriaLabel
        : activePeerLabel
          ? copy.sendDirectAriaLabel(activePeerLabel)
          : copy.sendDirectFallbackAriaLabel
  const inputDisabled =
    Boolean(mirror?.disabled) ||
    (activeTab === 'ai' && !aiAvailable) ||
    (activeTab.startsWith('dm:') && (!showDirectMessageOptions || !activePeer))
  const sendDisabled =
    inputDisabled ||
    (activeTab === 'ai' && aiSending) ||
    (activeTab.startsWith('dm:') && directSending)

  return (
    <section
      aria-labelledby={headingId}
      // It shrinks before it overflows: at the window minimum the tallest
      // panel is taller than the column it sits in.
      className="relative flex min-h-0 shrink flex-col bg-bg-side"
      style={{ height: panelHeight }}
    >
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label={copy.resize}
        aria-valuemin={MIN_PANEL_HEIGHT}
        aria-valuemax={MAX_PANEL_HEIGHT}
        aria-valuenow={panelHeight}
        tabIndex={0}
        onPointerDown={beginResize}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
          event.preventDefault()
          setPanelHeight((current) =>
            Math.min(
              MAX_PANEL_HEIGHT,
              Math.max(
                MIN_PANEL_HEIGHT,
                current + (event.key === 'ArrowUp' ? 24 : -24)
              )
            )
          )
        }}
        className="group/resize absolute -top-2 left-0 z-10 flex h-4 w-full cursor-row-resize items-center justify-center focus-visible:-outline-offset-2"
      >
        <span
          aria-hidden="true"
          className="absolute inset-x-5 top-1.75 h-0.5 bg-border-subtle group-hover/resize:bg-border-strong"
        />
        <GripHorizontalIcon className="relative h-4 w-7 bg-bg-side text-text-muted group-hover/resize:text-text-primary" />
      </div>

      <header className="flex shrink-0 items-center gap-2 pt-3 pr-3 pl-5">
        <h2 id={headingId} className="sr-only">
          {copy.heading}
        </h2>
        {/* Own only the tabs so their adjacent close buttons remain ordinary
            buttons outside the tablist in the accessibility tree. */}
        <div
          role="tablist"
          aria-label={copy.conversations}
          aria-owns={openTabs.map(tabId).join(' ')}
          className="absolute"
        />
        <div
          onKeyDown={handleTabKeyDown}
          className="flex min-w-0 flex-1 gap-4 overflow-x-auto overscroll-x-contain [scrollbar-width:none]"
        >
          {openTabs.map((tab) => {
            const selected = tab === activeTab
            const label = tabLabel(tab)
            return (
              <div
                key={tab}
                ref={selected ? revealTab : undefined}
                data-chat-tab={tab}
                // Names over a bar, like Tabs. The bar runs under the close
                // button too, so the two read as one tab.
                className={cn(
                  'flex max-w-36 min-w-12 shrink-0 items-center gap-0.5 pb-1.5',
                  selected && 'underbar-accent-default',
                  'has-[[role=tab]:focus-visible]:underbar-accent-cursor'
                )}
              >
                <button
                  type="button"
                  role="tab"
                  id={tabId(tab)}
                  aria-controls={panelId}
                  aria-selected={selected}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setActiveTab(tab)}
                  className="group/tab flex h-7 min-w-0 flex-1 items-center gap-1.5 text-sm font-medium text-text-muted hover:text-text-primary focus-visible:-outline-offset-2 aria-selected:font-semibold aria-selected:text-accent-value"
                >
                  {tab === 'group' ? (
                    <MessageCircleIcon className="size-3.5 shrink-0" />
                  ) : tab === 'ai' ? (
                    <BotIcon className="size-3.5 shrink-0" />
                  ) : (
                    <UserIcon className="size-3.5 shrink-0" />
                  )}
                  <span className="truncate">{label}</span>
                </button>
                {tab !== 'group' && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => closeTab(tab)}
                    aria-label={copy.close(label)}
                    className="size-6"
                  >
                    <span aria-hidden="true" className="pixel-cross scale-75" />
                  </Button>
                )}
              </div>
            )
          })}
        </div>

        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={copy.addConversation}
              className="mb-1"
            >
              <PlusIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-72">
            <DropdownMenuLabel>{copy.conversations}</DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => openTab('ai')}>
              <BotIcon />
              <span className="flex flex-col">
                <span>{copy.ai}</span>
                <span className="text-xs font-normal text-text-muted">
                  {copy.aiDescription}
                </span>
              </span>
            </DropdownMenuItem>
            {showDirectMessageOptions && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>{copy.directMessages}</DropdownMenuLabel>
                {peerList.map((peer) => (
                  <DropdownMenuItem
                    key={peer.edPubkeyHex}
                    onSelect={() => openTab(`dm:${peer.edPubkeyHex}`)}
                  >
                    <UserIcon />
                    <span className="min-w-0 truncate">
                      {peer.displayName ?? peer.edPubkeyHex.slice(0, 8)}
                    </span>
                  </DropdownMenuItem>
                ))}
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      <div
        ref={scrollRef}
        tabIndex={0}
        role="tabpanel"
        id={panelId}
        aria-labelledby={tabId(activeTab)}
        className="min-h-0 flex-1 overflow-y-auto px-5 focus-visible:-outline-offset-2"
      >
        {activeTab === 'group' ? (
          groupEntries.length === 0 ? (
            <EmptyChat>{noteCopy.empty}</EmptyChat>
          ) : (
            <div role="log" aria-live="polite" aria-relevant="additions">
              <ul className="flex flex-col gap-2.5 py-3">
                {groupEntries.map((entry) => (
                  <Message
                    key={entry.id}
                    name={resolveName(entry)}
                    mine={entry.mine}
                  >
                    {'text' in entry ? (
                      entry.text
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenImage(entry)}
                        className="group/image mt-1 block w-full text-left"
                        aria-label={imageCopy.openImage(resolveName(entry))}
                      >
                        {reduceMotion && entry.frameCount > 1 ? (
                          <span className="pixel-notch flex min-h-24 items-center justify-center bg-bg-sunk px-3 text-center text-xs text-text-secondary">
                            {entry.filename}
                          </span>
                        ) : (
                          <span className="pixel-notch block bg-bg-sunk">
                            <img
                              src={entry.objectUrl}
                              alt={imageCopy.imageAlt(resolveName(entry))}
                              className="max-h-40 w-full object-contain"
                            />
                          </span>
                        )}
                        <span className="mt-1 block truncate text-xs text-accent-value group-hover/image:underline">
                          {entry.filename}
                        </span>
                      </button>
                    )}
                  </Message>
                ))}
              </ul>
            </div>
          )
        ) : activeTab === 'ai' ? (
          !aiAvailable ? (
            <EmptyChat>{copy.aiDisabled}</EmptyChat>
          ) : aiMessages.length === 0 ? (
            <EmptyChat>{copy.aiEmpty}</EmptyChat>
          ) : (
            <div role="log" aria-live="polite">
              <ul className="flex flex-col gap-2.5 py-3">
                {aiMessages.map((message) => (
                  <Message
                    key={message.id}
                    name={message.role === 'user' ? copy.you : copy.ai}
                    mine={message.role === 'user'}
                    // A failed question keeps its own look; the answer under
                    // it is the one that says what went wrong.
                    failed={message.failed && message.role !== 'user'}
                  >
                    {message.content}
                  </Message>
                ))}
                {aiSending && (
                  <Message name={copy.ai} mine={false}>
                    <span className="text-text-muted">{copy.thinking}</span>
                  </Message>
                )}
              </ul>
            </div>
          )
        ) : !activePeer ? (
          <EmptyChat>{copy.peerUnavailable}</EmptyChat>
        ) : activeDirectMessages.length === 0 ? (
          <EmptyChat>{copy.dmEmpty}</EmptyChat>
        ) : (
          <div role="log" aria-live="polite">
            <ul className="flex flex-col gap-2.5 py-3">
              {activeDirectMessages.map((message) => (
                <Message
                  key={message.id}
                  name={
                    message.mine
                      ? copy.you
                      : (activePeer.displayName ??
                        activePeer.edPubkeyHex.slice(0, 8))
                  }
                  mine={message.mine}
                >
                  {message.text}
                </Message>
              ))}
            </ul>
          </div>
        )}
      </div>

      <form
        className="flex shrink-0 items-center gap-1.5 px-5 py-2"
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        {activeTab === 'group' && (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="sr-only"
              tabIndex={-1}
              aria-hidden="true"
              disabled={inputDisabled}
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file && !inputDisabled) onSendImage(file)
              }}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={inputDisabled}
              aria-label={imageCopy.attachImage}
              className="-ml-2"
            >
              <ImagePlusIcon />
            </Button>
          </>
        )}
        <Input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={inputPlaceholder}
          aria-label={inputAriaLabel}
          maxLength={
            activeTab === 'group'
              ? NOTE_MAX_LENGTH
              : activeTab === 'ai'
                ? SESSION_CHAT_MAX_MESSAGE_LENGTH
                : DIRECT_MESSAGE_MAX_LENGTH
          }
          disabled={inputDisabled}
        />
        <Button
          type="submit"
          variant="outline"
          size="icon"
          disabled={sendDisabled || draft.trim().length === 0}
          aria-label={sendAriaLabel}
          className="size-9"
        >
          <SendIcon />
        </Button>
      </form>
    </section>
  )
}

// Runs when a tab becomes the open one: the strip scrolls sideways once a few
// conversations are open, and a tab opened from the menu starts out of view.
function revealTab(tab: HTMLDivElement | null) {
  const strip = tab?.parentElement
  if (!tab || !strip) return
  const start = tab.offsetLeft - strip.offsetLeft
  const end = start + tab.offsetWidth
  if (start < strip.scrollLeft) strip.scrollLeft = start
  else if (end > strip.scrollLeft + strip.clientWidth)
    strip.scrollLeft = end - strip.clientWidth
}

function EmptyChat({ children }: { children: ReactNode }) {
  return <p className="py-3 text-sm text-text-muted">{children}</p>
}

// One message: who, then what they said. Yours is a filled tile set to the
// right and a friend's is open text on the left, so whose it is never depends
// on the name or the color alone.
function Message({
  name,
  mine,
  failed = false,
  children,
}: {
  name: string
  mine: boolean
  failed?: boolean
  children: ReactNode
}) {
  return (
    <li
      className={cn(
        'text-sm text-text-secondary',
        mine && 'pixel-notch ml-8 bg-bg-selection px-3 py-2',
        failed && 'pixel-notch mr-8 bg-bg-danger px-3 py-2'
      )}
    >
      <span
        className={cn(
          'block text-xs font-semibold',
          mine ? 'text-text-secondary' : 'text-text-primary'
        )}
      >
        {name}
      </span>
      <div className="break-words whitespace-pre-wrap">{children}</div>
    </li>
  )
}
