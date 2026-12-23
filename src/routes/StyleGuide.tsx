import { type ReactNode, useCallback, useState } from 'react'
import { MicIcon, SearchIcon, VideoIcon } from 'lucide-react'
import { toast } from 'sonner'

import { BipBackupPanel } from '@/components/BipBackupPanel'
import { moveCursor } from '@/components/cursor'
import { CursorHelp, CursorScope } from '@/components/CursorScope'
import { DialogueBox, DialogueText } from '@/components/DialogueBox'
import { FocusIndicator, type FocusState } from '@/components/FocusIndicator'
import { KeybindCapture } from '@/components/KeybindCapture'
import { Logo } from '@/components/Logo'
import { SidebarItem } from '@/components/PageShell'
import { SettingsRow, SettingsSection } from '@/components/SettingsRow'
import { Sprite } from '@/components/Sprite'
import { TitleBar } from '@/components/TitleBar'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Kbd } from '@/components/ui/kbd'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import {
  RadioGroup,
  RadioGroupItem,
  Stepper,
} from '@/components/ui/radio-group'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { Slider } from '@/components/ui/slider'
import { Toaster } from '@/components/ui/sonner'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { SPRITES, type SpriteName } from '@/design/sprites'
import { useTheme } from '@/design/theme-context'
import { tokens } from '@/design/tokens'
import { IdentitySetup } from '@/features/identity/IdentitySetup'
import {
  DEFAULT_PTT_AI_COMBO,
  DEFAULT_PTT_FRIENDS_COMBO,
  type Combo,
  type Platform,
} from '@/lib/keybindings'
import { cn } from '@/lib/utils'
import trayIcon22 from '../../src-tauri/icons/tray/22x22.png'

// The live page of the pixel UI (DESIGN-SYSTEM.md §7 rule 16). It is where a
// contributor copies a part from, so every exhibit is written the way a screen
// would write it.

// The class that paints it, and the name to write after `text-`, `bg-`, `edge-`
// or `border-`.
const COLORS = [
  ['bg-bg-base', 'bg-base'],
  ['bg-bg-side', 'bg-side'],
  ['bg-bg-surface', 'bg-surface'],
  ['bg-bg-raised', 'bg-raised'],
  ['bg-bg-sunk', 'bg-sunk'],
  ['bg-bg-selection', 'bg-selection'],
  ['bg-bg-head', 'bg-head'],
  ['bg-bg-band', 'bg-band'],
  ['bg-bg-key', 'bg-key'],
  ['bg-bg-danger', 'bg-danger'],
  ['bg-bg-disabled', 'bg-disabled'],
  ['bg-border-subtle', 'border-subtle'],
  ['bg-border-default', 'border-default'],
  ['bg-border-strong', 'border-strong'],
  ['bg-border-selection', 'border-selection'],
  ['bg-border-key', 'border-key'],
  ['bg-text-primary', 'text-primary'],
  ['bg-text-secondary', 'text-secondary'],
  ['bg-text-muted', 'text-muted'],
  ['bg-text-off', 'text-off'],
  ['bg-text-disabled', 'text-disabled'],
  ['bg-text-inverse', 'text-inverse'],
  ['bg-accent-default', 'accent-default'],
  ['bg-accent-hover', 'accent-hover'],
  ['bg-accent-value', 'accent-value'],
  ['bg-accent-cursor', 'accent-cursor'],
  ['bg-accent-badge', 'accent-badge'],
  ['bg-accent-reward', 'accent-reward'],
  ['bg-status-focused', 'status-focused'],
  ['bg-status-warning', 'status-warning'],
  ['bg-status-alerted', 'status-alerted'],
  ['bg-status-offline', 'status-offline'],
] as const

const THEMES = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
  { value: 'auto', label: 'Match system' },
] as const

const FOCUS_STATES: ReadonlyArray<[FocusState, string]> = [
  ['online', 'Online'],
  ['focused', 'Focused'],
  ['warning', 'Warning'],
  ['alerted', 'Off task'],
  ['on_break', 'On a break'],
  ['connecting', 'Connecting'],
  ['reconnecting', 'Reconnecting'],
  ['failed', "Couldn't connect"],
  ['offline', 'Offline'],
]

const SESSIONS = [
  { topic: 'Linear algebra', people: 'Alice, Bo', minutes: 82, score: 91 },
  { topic: 'Organic chemistry', people: 'Mei', minutes: 45, score: 78 },
  { topic: 'Essay draft', people: 'Alice', minutes: 120, score: 86 },
  { topic: 'Past papers', people: 'Bo, Mei', minutes: 50, score: 88 },
]

const SPRITE_NAMES = Object.keys(SPRITES) as SpriteName[]

const MOCK_MNEMONIC =
  'ocean ladder cinnamon trumpet cobalt hammock pine mirror quartz fountain pencil bridge mosaic thistle rumor saffron lantern pebble vapor oasis cipher maple garnet horizon'.split(
    ' '
  )

function Section({
  title,
  help,
  children,
}: {
  title: string
  help?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="flex flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h2 className="text-lg font-bold text-text-primary">{title}</h2>
        {help ? (
          <p className="max-w-2xl text-sm text-text-muted">{help}</p>
        ) : null}
      </header>
      {children}
    </section>
  )
}

function Heading({ children }: { children: ReactNode }) {
  return <h3 className="text-xs font-semibold text-accent-value">{children}</h3>
}

function Line({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex flex-wrap items-center gap-3', className)}>
      {children}
    </div>
  )
}

function Colors() {
  return (
    <Section
      title="Colors"
      help="Use a color for its meaning, never for its hue. Both themes have the same names."
    >
      <ul className="grid grid-cols-4 gap-x-3 gap-y-3 sm:grid-cols-6 lg:grid-cols-8">
        {COLORS.map(([fill, name]) => (
          <li key={name} className="flex min-w-0 flex-col gap-1">
            <span
              className={cn('h-10 pixel-notch edge-border-default', fill)}
            />
            <span className="truncate text-2xs text-text-secondary">
              {name}
            </span>
          </li>
        ))}
      </ul>
    </Section>
  )
}

function Rows() {
  const { mode, setMode } = useTheme()
  const [length, setLength] = useState<'25' | '50'>('25')
  return (
    <Section
      title="Rows and the dialogue box"
      help="Point at a row, or press Tab and the arrow keys. A click anywhere on a row works its control."
    >
      <CursorScope>
        <div
          className="flex flex-col gap-5"
          onKeyDown={(event) => {
            if (moveCursor(event)) event.preventDefault()
          }}
        >
          <SettingsSection heading="This page">
            <SettingsRow
              label="Theme"
              help="Switches the whole app right away."
              control={
                <Stepper
                  value={mode}
                  onValueChange={setMode}
                  options={THEMES}
                  aria-label="Theme"
                />
              }
            />
          </SettingsSection>
          <SettingsSection heading="Examples">
            <SettingsRow
              label="Custom title bar"
              badge={<Badge variant="cost">Needs restart</Badge>}
              help="StudyVis draws its own title bar. Restart StudyVis to see it."
              control={<Switch aria-label="Custom title bar" />}
            />
            <SettingsRow
              label="AI focus checks"
              help="A model on this computer looks at your camera and screen. No picture leaves it."
              control={<Switch defaultChecked aria-label="AI focus checks" />}
            />
            <SettingsRow
              label="Timer length"
              help="How long you focus before a break."
              control={
                <Stepper
                  value={length}
                  onValueChange={setLength}
                  options={[
                    { value: '25', label: '25 minutes' },
                    { value: '50', label: '50 minutes' },
                  ]}
                  aria-label="Timer length"
                />
              }
            />
            <SettingsRow
              label="Volume"
              help="How loud the alert is. Friends don't hear it."
              control={
                <Slider
                  defaultValue={[40]}
                  className="w-46"
                  aria-label="Volume"
                />
              }
            />
            <SettingsRow
              label="Display name"
              note="Friends see this name."
              help="What your friends see beside your picture."
              control={
                <Input
                  defaultValue="Alice"
                  className="w-46"
                  aria-label="Display name"
                />
              }
            />
            <SettingsRow
              label="Studied this week"
              help="Counted on this computer. A result nobody can change is never blue."
              control={
                <span className="text-sm text-text-primary tabular-nums">
                  4 h 37 min
                </span>
              }
            />
          </SettingsSection>
        </div>
        <CursorHelp
          sprite="settings"
          idle="Point at a row to see what it does."
        />
      </CursorScope>
    </Section>
  )
}

function Buttons() {
  return (
    <Section title="Buttons">
      <Line>
        <Button>Start session</Button>
        <Button variant="outline">Invite</Button>
        <Button variant="destructive">Delete</Button>
        <Button variant="jagged">Export report</Button>
        <Button variant="ghost">Not now</Button>
        <Button variant="link">Open the guide</Button>
      </Line>
      <Heading>Can't be used</Heading>
      <Line>
        <Button disabled>Start session</Button>
        <Button variant="outline" disabled>
          Invite
        </Button>
        <Button variant="destructive" disabled>
          Delete
        </Button>
        <Button variant="jagged" disabled>
          Export report
        </Button>
        <Button variant="ghost" disabled>
          Not now
        </Button>
      </Line>
      <Heading>Turned on, and the open one of a few</Heading>
      <Line>
        <Button variant="ghost" size="icon" aria-label="Camera" aria-pressed>
          <VideoIcon />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Microphone"
          aria-pressed={false}
        >
          <MicIcon />
        </Button>
        <nav aria-label="Example range" className="ml-3 flex gap-1.5">
          <Button variant="outline" aria-current="true">
            Week
          </Button>
          <Button variant="outline">Month</Button>
          <Button variant="outline">Year</Button>
        </nav>
      </Line>
      <Heading>Sizes</Heading>
      <Line>
        <Button variant="outline" size="xs">
          Extra small
        </Button>
        <Button variant="outline" size="sm">
          Small
        </Button>
        <Button variant="outline">Default</Button>
        <Button variant="outline" size="lg">
          Large
        </Button>
        <Button variant="outline" size="icon" aria-label="Search">
          <SearchIcon />
        </Button>
      </Line>
    </Section>
  )
}

function Fields() {
  return (
    <Section title="Fields">
      <div className="grid grid-cols-2 gap-x-6 gap-y-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="style-field">Study topic</Label>
          <Input id="style-field" placeholder="Linear algebra" />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="style-field-disabled">Can't be used</Label>
          <Input id="style-field-disabled" disabled placeholder="Not now" />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="style-field-error">With an error</Label>
          <Input
            id="style-field-error"
            aria-invalid
            aria-describedby="style-field-error-text"
            defaultValue="Two"
          />
          <p
            id="style-field-error-text"
            className="text-xs text-status-alerted"
          >
            Type a number from 1 to 60.
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="style-textarea">A longer note</Label>
          <Textarea id="style-textarea" placeholder="What are you stuck on?" />
        </div>
      </div>
      <Line className="gap-6">
        <Label>
          <Checkbox defaultChecked />
          I've saved these words
        </Label>
        <Label>
          <Checkbox />
          Not yet
        </Label>
        <RadioGroup
          defaultValue="auto"
          aria-label="Relay"
          className="flex gap-6"
        >
          <Label>
            <RadioGroupItem value="auto" />
            When needed
          </Label>
          <Label>
            <RadioGroupItem value="always" />
            Always
          </Label>
        </RadioGroup>
      </Line>
    </Section>
  )
}

function Tiles() {
  return (
    <Section
      title="Tiles"
      help="Small lists and grids. These fill with blue under the mouse; full-width rows never do."
    >
      <div className="-mx-2 grid grid-cols-3 gap-x-3 gap-y-0.5">
        {['Friends joining', 'Breaks', 'Focus alerts'].map((name, index) => (
          <Label
            key={name}
            className="pixel-notch min-h-10 cursor-pointer gap-3 px-2 text-text-secondary hover:bg-bg-selection hover:text-text-primary"
          >
            <Switch size="sm" defaultChecked={index < 2} />
            {name}
          </Label>
        ))}
      </div>
    </Section>
  )
}

function Navigation() {
  const [place, setPlace] = useState('Friends')
  const places: ReadonlyArray<[string, SpriteName]> = [
    ['Friends', 'friends'],
    ['Sessions', 'sessions'],
    ['Stats', 'stats'],
  ]
  return (
    <Section title="Navigation">
      <div className="flex items-start gap-12">
        <nav
          aria-label="Example places"
          className="flex w-(--sidebar-width) flex-col gap-0.5 bg-bg-side p-3"
        >
          {places.map(([name, sprite]) => (
            <SidebarItem
              key={name}
              sprite={sprite}
              aria-current={name === place ? 'page' : undefined}
              onClick={() => setPlace(name)}
            >
              {name}
            </SidebarItem>
          ))}
        </nav>
        <Tabs defaultValue="everyone" className="gap-5">
          <TabsList>
            <TabsTrigger value="everyone">Everyone</TabsTrigger>
            <TabsTrigger value="alice">Alice</TabsTrigger>
            <TabsTrigger value="ai">AI</TabsTrigger>
          </TabsList>
          <TabsContent value="everyone" className="text-sm">
            Notes to the whole session.
          </TabsContent>
          <TabsContent value="alice" className="text-sm">
            Messages only Alice can read.
          </TabsContent>
          <TabsContent value="ai" className="text-sm">
            Questions for the AI on this computer.
          </TabsContent>
        </Tabs>
      </div>
    </Section>
  )
}

function Records() {
  return (
    <Section
      title="Records"
      help="Two or more columns to compare get headings, numbers aligned right and shaded rows."
    >
      <table className="w-full text-left text-sm">
        <thead className="bg-bg-head text-xs text-text-muted">
          <tr>
            <th className="px-4 py-2 font-semibold">Topic</th>
            <th className="px-4 py-2 font-semibold">With</th>
            <th className="px-4 py-2 text-right font-semibold">Minutes</th>
            <th className="px-4 py-2 text-right font-semibold">Focus</th>
          </tr>
        </thead>
        <tbody>
          {SESSIONS.map(({ topic, people, minutes, score }) => (
            <tr key={topic} className="even:bg-bg-band">
              <td className="px-4 py-2.5 font-medium text-text-primary">
                {topic}
              </td>
              <td className="px-4 py-2.5">{people}</td>
              <td className="px-4 py-2.5 text-right text-text-primary tabular-nums">
                {minutes}
              </td>
              <td className="px-4 py-2.5 text-right text-text-primary tabular-nums">
                {score}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  )
}

function Status() {
  return (
    <Section
      title="Badges, status and meters"
      help="A color never says it alone: a mark also has its own shape, a badge its word and a meter its number."
    >
      <Line>
        <Badge>Hosting</Badge>
        <Badge variant="secondary">On a break</Badge>
        <Badge variant="outline">Offline</Badge>
        <Badge variant="destructive">Off task</Badge>
        <Badge variant="cost">Needs restart</Badge>
        <Badge variant="ghost">Quiet</Badge>
        <Badge variant="link">Link</Badge>
      </Line>
      <ul className="flex flex-wrap gap-x-6 gap-y-3 text-sm">
        {FOCUS_STATES.map(([state, name]) => (
          <li key={state} className="flex items-center gap-2">
            <FocusIndicator state={state} />
            {name}
          </li>
        ))}
      </ul>
      <Line className="gap-8">
        <Line>
          <Avatar size="sm">
            <AvatarFallback>SA</AvatarFallback>
          </Avatar>
          <Avatar>
            <AvatarFallback>AL</AvatarFallback>
          </Avatar>
          <Avatar size="lg">
            <AvatarFallback>BO</AvatarFallback>
          </Avatar>
        </Line>
        <div className="flex w-80 items-center gap-3 text-sm">
          <span id="style-meter">Downloading</span>
          <Progress value={60} aria-labelledby="style-meter" />
          <span className="text-text-primary tabular-nums">60%</span>
        </div>
        {/* Loading: the shape of what is coming, and no words. */}
        <Skeleton className="h-9 w-40" />
      </Line>
    </Section>
  )
}

function MenusAndPopups() {
  const [order, setOrder] = useState('recent')
  return (
    <Section
      title="Menus and pop-ups"
      help="They all take the large frame. One gold cursor follows the mouse and the arrow keys."
    >
      <Line>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline">
              Sort friends
              <span className="pixel-chevron rotate-90" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-56">
            <DropdownMenuLabel>Sort by</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={order} onValueChange={setOrder}>
              <DropdownMenuRadioItem value="recent">
                Last together
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="name">Name</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem>Add a friend</DropdownMenuItem>
            <DropdownMenuItem variant="destructive">
              Remove Alice
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="outline">Open a pop-up</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add a friend</DialogTitle>
              <DialogDescription>
                Paste the 12 words they sent you.
              </DialogDescription>
            </DialogHeader>
            <Input
              placeholder="ocean ladder cinnamon"
              aria-label="Pairing words"
            />
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="outline">Cancel</Button>
              </DialogClose>
              <Button>Add</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="outline">Point at me</Button>
          </TooltipTrigger>
          <TooltipContent>Shows after 400 ms.</TooltipContent>
        </Tooltip>
      </Line>
      <Heading>Inside a pop-up</Heading>
      <div className="pixel-box flex max-w-lg flex-col gap-4 p-3">
        <h4 className="text-lg leading-tight font-bold text-text-primary">
          Remove Alice?
        </h4>
        <div className="flex gap-5">
          <span className="pixel-notch flex size-24 shrink-0 items-center justify-center bg-bg-sunk [--step:3px]">
            <Sprite name="friends" size="lg" />
          </span>
          <dl className="flex flex-col gap-3">
            <div>
              <dt className="text-base font-medium text-text-primary">Alice</dt>
              <dd className="text-xs text-text-muted">Friends for 3 months</dd>
            </div>
            <div>
              <dt className="text-base font-medium text-text-primary">
                14 sessions
              </dt>
              <dd className="text-xs text-text-muted">22 hours together</dd>
            </div>
          </dl>
        </div>
        <p className="text-sm">
          You can't undo this. Your past sessions stay in Stats.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="outline">Cancel</Button>
          <Button variant="destructive">Remove friend</Button>
        </div>
      </div>
      <Heading>Toasts</Heading>
      <Line>
        <Button
          variant="outline"
          onClick={() => toast.success('Saved to disk.')}
        >
          Success
        </Button>
        <Button
          variant="outline"
          onClick={() => toast.error("Couldn't reach Alice.")}
        >
          Error
        </Button>
        <Button
          variant="outline"
          onClick={() =>
            toast('Bo joined the session.', { description: 'No timer yet.' })
          }
        >
          Notice
        </Button>
      </Line>
    </Section>
  )
}

function Cards() {
  return (
    <Section
      title="Cards and dialogue boxes"
      help="A card has no frame, because a frame inside a frame makes both matter less. A dialogue box is where a screen explains itself, so it has one at most."
    >
      <Card className="max-w-md">
        <CardHeader>
          <CardTitle>Studying with Alice</CardTitle>
          <CardDescription>No timer. Three friends are online.</CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-text-secondary">
          The page is flat, so a raised block stands out without a line.
        </CardContent>
        <CardFooter className="gap-2">
          <Button size="sm">Invite</Button>
          <Button size="sm" variant="ghost">
            Not now
          </Button>
        </CardFooter>
      </Card>
      <DialogueBox sprite="mail" action={<Button>Join</Button>}>
        <DialogueText text="Alice invited you to study. Your camera turns on when you join." />
      </DialogueBox>
    </Section>
  )
}

function Pictures() {
  return (
    <Section
      title="Sprites"
      help="For navigation, dialogue boxes and large prompts. The words beside one must make sense alone."
    >
      <ul className="grid grid-cols-4 gap-x-4 gap-y-3 lg:grid-cols-6">
        {SPRITE_NAMES.map((name) => (
          <li key={name} className="flex items-center gap-3 text-sm">
            <Sprite name={name} size="md" />
            {name}
          </li>
        ))}
      </ul>
    </Section>
  )
}

function CustomParts() {
  return (
    <Section
      title="Custom parts"
      help={
        <>
          Give a new part stepped corners with{' '}
          <code className="font-mono">pixel-notch</code> and a line in any token
          color with <code className="font-mono">edge-*</code>.
        </>
      }
    >
      <div className="pixel-notch bg-bg-selection px-4 py-3 text-sm text-text-primary edge-border-selection">
        A custom part with a 2px line
      </div>
      <ul className="flex flex-wrap items-center gap-x-8 gap-y-4 text-sm">
        <li className="flex items-center gap-3">
          <span className="pixel-chevron" /> pixel-chevron
        </li>
        <li className="flex items-center gap-3">
          <span className="pixel-tick" /> pixel-tick
        </li>
        <li className="flex items-center gap-3">
          <span className="pixel-cross" /> pixel-cross
        </li>
        <li className="flex items-center gap-3">
          <span className="pixel-ring size-5 edge-status-offline" /> pixel-ring
        </li>
        <li className="flex items-center gap-3">
          <span className="pixel-sparkle" /> pixel-sparkle
        </li>
        <li className="ml-3 pixel-cursor">pixel-cursor</li>
      </ul>
      <Separator />
      <Line className="gap-2 text-sm">
        <Kbd>⌘</Kbd>
        <Kbd>[</Kbd>
        <span className="mr-6">Push to talk on macOS</span>
        <Kbd>Ctrl</Kbd>
        <Kbd>[</Kbd>
        <span>Push to talk on Windows and Linux</span>
      </Line>
    </Section>
  )
}

function Shortcuts() {
  const [friendsCombo, setFriendsCombo] = useState<Combo>(
    DEFAULT_PTT_FRIENDS_COMBO
  )
  const [aiCombo, setAiCombo] = useState<Combo>(DEFAULT_PTT_AI_COMBO)
  const commitFriends = useCallback(async (next: Combo) => {
    setFriendsCombo(next)
  }, [])
  const commitAi = useCallback(async (next: Combo) => setAiCombo(next), [])
  const platforms: ReadonlyArray<[Platform, string]> = [
    ['mac', 'macOS'],
    ['other', 'Windows and Linux'],
  ]
  return (
    <Section
      title="Keybind capture"
      help="Press Rebind and then a modifier with another key, or Esc to stop. It changes nothing outside this page."
    >
      <CursorScope>
        <div
          className="flex flex-col gap-5"
          onKeyDown={(event) => {
            if (moveCursor(event)) event.preventDefault()
          }}
        >
          {platforms.map(([platform, name]) => (
            <SettingsSection key={platform} heading={name}>
              <SettingsRow
                label="Push to talk"
                control={
                  <KeybindCapture
                    action="ptt-friends"
                    combo={friendsCombo}
                    otherCombo={aiCombo}
                    otherAction="ptt-ai"
                    platform={platform}
                    onCommit={commitFriends}
                  />
                }
              />
              <SettingsRow
                label="Talk to AI"
                control={
                  <KeybindCapture
                    action="ptt-ai"
                    combo={aiCombo}
                    otherCombo={friendsCombo}
                    otherAction="ptt-friends"
                    platform={platform}
                    onCommit={commitAi}
                  />
                }
              />
            </SettingsSection>
          ))}
        </div>
      </CursorScope>
    </Section>
  )
}

function Brand() {
  return (
    <Section
      title="Logo, tray icon and title bar"
      help="The title bar shows only when Settings → Appearance → Window style is Custom. macOS keeps its own traffic lights; Windows and Linux get the drawn buttons."
    >
      <Line className="items-end gap-8">
        <Logo size="sm" />
        <Logo size="md" />
        <Logo size="lg" />
        <Logo size="xl" />
        <Logo size="xl" monochrome className="text-text-primary" />
        {/* macOS recolors the tray icon for its menu bar. */}
        <span className="pixel-notch bg-sprite-ink p-3">
          <img
            src={trayIcon22}
            alt="Tray icon on a dark menu bar"
            width={22}
            height={22}
          />
        </span>
        <span className="pixel-notch bg-sprite-paper p-3">
          <img
            src={trayIcon22}
            alt="Tray icon on a light menu bar"
            width={22}
            height={22}
            className="invert"
          />
        </span>
      </Line>
      <div className="flex flex-col gap-3">
        <TitleBar platform="mac" onControl={() => undefined} />
        <TitleBar platform="windows" onControl={() => undefined} />
        <TitleBar
          platform="windows"
          forceMaximized
          onControl={() => undefined}
        />
      </div>
    </Section>
  )
}

export function StyleGuide() {
  return (
    <TooltipProvider>
      <main className="min-h-full bg-bg-base text-text-secondary">
        <div
          className="mx-auto flex w-full flex-col gap-12 px-8 py-10"
          style={{ maxWidth: tokens.sizes.pageMaxWidth }}
        >
          <header className="flex flex-col gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-text-primary">
              StudyVis pixel UI
            </h1>
            <p className="max-w-2xl text-sm">
              Every part here comes from{' '}
              <code className="font-mono">src/components</code> and{' '}
              <code className="font-mono">src/design/pixel-ui.css</code>.
              <code className="font-mono whitespace-nowrap">
                DESIGN-SYSTEM.md
              </code>{' '}
              says when to use each one.
            </p>
          </header>
          <Rows />
          <Colors />
          <Buttons />
          <Fields />
          <Tiles />
          <Navigation />
          <Records />
          <Status />
          <MenusAndPopups />
          <Cards />
          <Pictures />
          <CustomParts />
          <Shortcuts />
          <Brand />
          <Section title="Recovery words" help="The 24 words are made up.">
            <BipBackupPanel mnemonic={MOCK_MNEMONIC} />
          </Section>
          <Section
            title="Identity setup"
            help="The same words, in the onboarding step that shows them."
          >
            <div className="h-160 overflow-hidden border-2 border-border-subtle">
              <IdentitySetup
                mnemonic={MOCK_MNEMONIC}
                onConfirm={() => {
                  toast.success('Identity setup finished.')
                }}
              />
            </div>
          </Section>
        </div>
        <Toaster />
      </main>
    </TooltipProvider>
  )
}
