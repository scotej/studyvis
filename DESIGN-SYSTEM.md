# StudyVis — Design System

> Companion to `PLAN.md` and `ARCHITECTURE.md`. This file is the visual + interaction source of truth. Everything that renders in the app obeys what's written here. If you're tempted to introduce a new color, a new font weight, or a new spacing value: don't — extend the token file instead, with reasoning.

## 1. Direction

**A pixel game menu, dark or light.** StudyVis uses the pixel UI of [Ankimon](https://github.com/h0tp-ftw/ankimon/blob/main/docs/design-system.md): stepped corners, 2px lines, one gold cursor and a dialogue box that explains things. The two apps should read as one family.

Reasoning, in order:
1. **Calm.** This is a focused-work app. A menu that shows names and values, and explains one thing at a time in one place, is quieter than a page of helper text.
2. **Personal.** Friends only. A small game world is warmer than a dashboard.
3. **Dark by default.** Sessions skew to the evening. Light is first-class.
4. **Native chrome by default; opt-in custom chrome.** Settings → Appearance → Window style → Custom draws our own title bar. It needs a relaunch, and the setting says so.
5. **Motion sparingly.** Things snap, or move in whole frames like a sprite. Nothing floats or bounces, and only the sparkle and a loading placeholder repeat.

What it is **not**: a pixel font (body text is Outfit, because people read here for hours), a Pokémon theme (no Pokémon, Poké Balls or item sprites: they are Nintendo's, and our sprites are our own), or nostalgia for its own sake. If a pixel detail makes something harder to read, drop the detail.

## 2. Tokens

`src/design/tokens.ts` is the single source of truth, and `src/design/index.css` holds the same values as CSS variables, which Tailwind's utilities read. `tests/unit/design-tokens.test.ts` fails if the two drift. No raw color, spacing or font value appears anywhere else (`scripts/check-tokens.ts`).

### Colors

Use a color for its meaning, never for its hue. Both themes have the same names.

| Utility | Use it for |
|-|-|
| `bg-bg-base`, `bg-bg-side`, `bg-bg-surface` | Page; sidebar and the bars around a page; raised parts |
| `bg-bg-raised` | Inside the large frame. `pixel-box` paints it, so don't add it yourself |
| `bg-bg-sunk` | Inside fields and buttons, and behind video |
| `bg-bg-selection`, `edge-border-selection` | A tile under the mouse, the chosen view, the open section |
| `bg-bg-head`, `bg-bg-band` | Table headings, every second table row |
| `edge-border-default`, `edge-border-strong` | Frame of a field or button; the same frame under the mouse |
| `border-subtle` | The empty part of a meter, a disabled frame |
| `text-text-primary` | Names, titles, and results nobody can change |
| `text-text-secondary` | Body text |
| `text-text-muted` | Captions |
| `text-text-off`, `text-text-disabled` | A choice that is off; a control that can't be used |
| `text-accent-value` | Values you can change, small headings and links |
| `bg-accent-default` | On, selected, and the one main button. Its text is `text-text-inverse` |
| `accent-cursor` | The gold cursor and keyboard focus. Nothing else |
| `accent-badge` | A cost to know first, through `<Badge variant="cost">` |
| `accent-reward` | Something good is waiting, through `pixel-sparkle` |
| `status-focused`, `status-online` | Focused, connected, done |
| `status-warning`, `status-alerted` | A warning; off task, an error, or something that can't be undone |
| `status-offline` | Offline, and the frame of an unchecked control |
| `sprite-*` | Inside sprites only. The same in both themes |

### Type, space and size

- **Text:** `text-2xs` 12, `text-xs` 13.6, `text-sm` 14.7, `text-base` 16, `text-lg` 17.6, `text-xl` 21.6, `text-2xl` 27.2, `text-3xl` 40. Outfit is small for its size, so the scale runs a little larger than Tailwind's. Row names are `text-base font-medium`, controls and body text `text-sm`, captions `text-xs`, page titles `text-2xl font-bold tracking-tight`, section titles `text-lg font-bold`.
- **Numbers** that tick or line up in a column get `tabular-nums`. Mono is only for recovery words, keys, links and logs.
- **Space** is `tokens.space` (4, 8, 12, 16, 24, 32, 48, 64, 96).
- **Corners and shadows:** Tailwind's `rounded-*` and `shadow-*` scales are switched off, and `check-tokens` rejects them.
- **Motion:** `duration-fast` 150, `duration-base` 200, `duration-slow` 300, `duration-reveal` 450. `ease-step` moves in six frames.

A `theme: "dark" | "light" | "auto"` setting decides which map is active. Switching theme swaps the variables; no component branches on it.

## 3. Stack and pinned versions

| Concern | Choice | Version floor | Notes |
|-|-|-|-|
| UI framework | React | 19.x | Vite 8+ |
| CSS engine | Tailwind CSS | v4.x | Native CSS layers, variable-based theming |
| Component primitives | shadcn/ui (Radix) | latest as of V1-P2 | Vendored under `src/components/ui/` |
| Icons | lucide-react | latest | 2px line and square ends, set once in `index.css` (§9) |
| Font (sans) | Outfit Variable | via @fontsource-variable/outfit | Bundled, no CDN. The same file Ankimon ships. |
| Font (mono) | JetBrains Mono | via @fontsource-variable/jetbrains-mono | Recovery words, keys, links and logs only. |
| Motion | Tailwind transitions, `tw-animate-css` | (built-in) | The few uses in §6. |
| State | Zustand | 5.x | Picked default; Jotai acceptable substitute |

Bumps are fine; downgrades are not without reason.

## 4. Component inventory

### Parts of the pixel UI

`src/design/pixel-ui.css` holds the shapes, as Tailwind utilities. They carry geometry only, so colors stay in the markup where `check-contrast` can see them.

| Utility | What it is | Notes |
|-|-|-|
| `pixel-notch` | Stepped corners for a small part | `[--step:3px]` for larger steps on a part with no frame |
| `edge-*` | A 2px frame inside the part, in a token color | `edge-border-default hover:edge-border-strong focus-visible:edge-accent-cursor` |
| `pixel-box` | The large stepped frame | Dialogue boxes, pop-ups, open menus. At most one of each per screen. It paints its own fill, so give it no background, and takes 12px a side |
| `pixel-ring` | Deeper corner steps with an unbroken line, colored by `edge-*` | Radio buttons, hollow dots, and `<Button variant="jagged">` |
| `pixel-cursor` | The gold cursor, in the left margin | On the name of the current row. `[--cursor-x:6px]` moves it inside a menu item |
| `pixel-bevel`, `pixel-focus-fill` | The main button's edges; focus on a filled part | Already in `Button` |
| `pixel-chevron`, `pixel-tick`, `pixel-cross` | Small pictures in the text color | `rotate-180` turns the chevron |
| `pixel-sparkle` | Something good is waiting | Never for an error or a cost |
| `underbar-*` | The bar under the open tab | Already in `Tabs` |

Two things to know when you build a part:
- `pixel-notch` clips everything outside the part, so an outline or an outset ring disappears. Turn the outline off and use `focus-visible:edge-accent-cursor`. On anything without stepped corners, leave focus alone: the base style already draws a gold outline.
- It also makes the part a layer of its own. An icon laid over a field must come after it in the markup.

### Rows and the dialogue box

This is how a page of settings, friends or sessions works. Use `PageShell`, or `CursorScope` with `CursorHelp` inside another layout.

- A row is a name on the left and its control on the right, with no box, stripe or line. `SettingsRow` does all of it. For another kind of row, call `useCursorRow()`, spread `rowProps`, put `data-cursor-name` on the name, and portal its explanation into `slot`.
- One gold cursor marks the row in use. The mouse, a click and the keyboard move the same one. There is none until someone points or presses a key.
- The dialogue box explains the row with the cursor. Its first sentence says what happens to you; the rest is the detail.
- Keep a **note** under the name for what must be in view whatever the cursor is on: an error, a live status, or a consequence for privacy or for data. A description is never a note.
- A click anywhere on a row works its control: it flips the switch, takes the next choice or goes to the field. A plain button only takes the focus, so a stray click never deletes anything.
- The arrow keys work like a D-pad: sections on the left, rows on the right. Left and right turn a switch off and on. Enter and Space work the row. Escape closes a pop-up, or Settings during a session. The focus follows the cursor, so the keys always work the row that is marked.

Two layers of components, with a wall between them.

### `src/components/ui/` — primitives (vendored shadcn)

These are the only components allowed to read raw HTML / Radix primitives. Modify only via tokens. Never reach past this layer when building features.

| Component | Notes |
|-|-|
| `Button` | `default` is the one main action of a screen. `outline` and `secondary` are the framed button. `ghost` has no frame until it's used: icons in a bar, quiet ways out. `destructive` can't be undone. `jagged` is a lone button beside a page title. `link`. Mark a toggle with `aria-pressed` and the open one of a few views with `aria-current="true"`; the button then draws itself as chosen. |
| `Input` | Single-line text. |
| `Textarea` | |
| `Label` | |
| `Dialog` | Pop-up in the large frame, over the scrim. Actions sit at the bottom right, the main one last. |
| `Sheet` | Side-panel sliding modal. |
| `Popover` | The large frame, anchored. |
| `DropdownMenu` | The large frame. The gold cursor follows the mouse and the arrow keys; the chosen item is in the value color with a tick. |
| `Tooltip` | Default delay 400 ms. |
| `Toast` | `sonner`-backed (`src/components/ui/sonner.tsx`). The large frame in the middle, just under the title row, which is free on every screen. Auto-dismiss 4 s default. |
| `Avatar` | Initials on a stepped tile, sizes 24/32/48. |
| `Badge` | `default` for the one state that matters most, `secondary` or `outline` for any other, `destructive`, and `cost` for something to know before choosing. Two words at most. |
| `Switch` | On is solid, off is hollow, and it says On or Off. `size="sm"` drops the word, for a switch with its own caption. |
| `Checkbox` | Square check control (distinct from `Switch`; boolean opt-in). |
| `Slider` | |
| `RadioGroup` | One of a list, when each choice needs a line of explanation. |
| `Stepper` | Up to four short named choices between two arrows. A radio group underneath. Never for on/off. |
| `Tabs` | Names over a bar; the open one is in the value color. |
| `ScrollArea` | Custom scrollbars, themed. |
| `Separator` | |
| `Card` | A raised block with no frame. |
| `Progress` | A flat meter. Put the number beside it. |
| `Skeleton` | Loading placeholder block. The only loading affordance: no spinners (§6, §10). |
| `Kbd` | A keycap. |

### `src/components/` — app-specific (composed, never raw)

These components only import from `ui/`, `design/tokens.ts`, and shared utilities. They do not touch Radix, raw HTML beyond layout, or arbitrary colors.

| Component | Purpose |
|-|-|
| `PageShell`, `SidebarItem` | The frame of a full page: sidebar, title row, scrolling rows and the dialogue box (§12). Home and Settings use it. |
| `DialogueBox`, `DialogueText` | The large frame with a sprite, one sentence and an optional detail. |
| `CursorScope`, `CursorRows`, `CursorHelp`, `CursorIdle`, `useCursorRow` | The one gold cursor of a list, the arrow keys that move it, and the dialogue box that explains the row it is on. `CursorIdle` gives the box a page's own words before there is a cursor. |
| `RecordTable` | Records to compare: headings, shaded rows, numbers on the right and the cursor in the margin. |
| `Figure` | A big read-only number over its plain name, explained in the dialogue box. |
| `Sprite` | A pixel picture from `src/design/sprites.ts` (§9). |
| `VideoTile` | One peer's video + name + per-tile status dot + PTT indicator. `variant="screen"` renders a shared screen instead of a face: letterboxed rather than cropped, no status dot / PTT / volume, and an expand control. Remote camera tiles also expose fullscreen while video is available. |
| `VideoGrid` | Mesh layout of tiles. 1–8 children, since each of the (max 4) people can publish a screen alongside their camera. Aspect-aware. |
| `ScreenShareViewer` | Native fullscreen view of one shared screen or friend's camera, opened from the tile's expand control. The extra video is muted so playback retains the grid tile's output and volume settings. The modal fills the webview as a browser fallback; Escape or leaving native fullscreen closes it rather than arming leave-the-session. |
| `WaitingTile` | Calm "waiting for your friend" tile shown beside the self tile when alone in an active session. §10 empty-state pattern, no spinner. `invite` / `reconnect` variants. |
| `AudioOutputPicker` | Speaker/headphone output selector for the session footer (`setSinkId`). Feature-detected — renders nothing where unsupported (macOS WKWebView). |
| `AudioDevicePicker` | Session-footer dropdown that swaps the active microphone mid-session without renegotiating SDP; refreshes on `devicechange`. |
| `FocusIndicator` | Per-tile dot: `focused` / `warning` / `alerted` / `offline`. |
| `PttIndicator` | Visible while a peer is transmitting audio. |
| `SelfWarningBadge` | Silent warning that only the person who is off task sees. In a session it sits between the log and the chat, so it covers neither; `aria-live=polite`, presentational (TTL owned by the alerts store). Hover/focus reveals a dismiss X that clears it early. |
| `BreakCountdownBadge` | Countdown while an approved break is active, in the same place; ticks mm:ss once per second. |
| `MediaErrorBanner` | Dialogue box when camera/mic acquisition fails at session join; calm copy keyed on the error name + "Try again". |
| `ScreenCapturePermissionOverlay` | Dialog tutorial for the macOS screen-recording grant when `getDisplayMedia` is denied; deep-links to System Settings, textual fallback elsewhere. |
| `AuditLogPanel` | Right-rail panel listing `AuditEvent`s. |
| `AuditLogRow` | Single event with avatar + action + timestamp. |
| `AiStatusChip` | Persistent read-out of whether the camera is being analyzed (`off` / `active` / `paused` / `error`); status by icon + label, never color alone. |
| `AiTextBox` | The `>` prompt line of the floating `Ctrl+]` AI dialog. Renders in an always-on-top window. |
| `AiResponseBubble` | The AI's answer as dialogue text, with a tick, a cross or a warning. |
| `ScoreGauge` | The post-session focus score: the number over a health bar. |
| `SessionTimer` | Pomodoro timer with phase indicator, broadcaster badge if you're broadcasting. |
| `PairQrCode` | Renders an arbitrary string as a scannable QR image (`Skeleton` placeholder while encoding). Generic — knows nothing about pairing. |
| `PairQrScanner` | Opens the webcam and scans each frame for a QR code, firing `onDecode` with the raw payload; releases the camera on unmount / first decode. |
| `RelayDiagnostics` | Settings → Network: one row that says how many relays are connected, and opens to a table for each transport. Status by glyph + text, never color alone. |
| `OnboardingStep` | The frame of every screen with one thing to do (onboarding, recovery, a load error, an interrupted session): title, the step, a dialogue box and the ways on. Exports `StepChoice`, a large menu row, and `StepHelp`, the box for a step with rows. |
| `BipBackupPanel` | Mono-font 24-word display + copy + "I've saved them" confirmation. Standalone component (`src/components/BipBackupPanel.tsx`), imported by `IdentitySetup.tsx`, with its own Storybook story. |
| `SettingsLayout` | Settings sections, the search field and the page they open, in a `PageShell`. |
| `SettingsRow` | Name on the left, control on the right. `help` goes to the dialogue box; `note` stays in view. |
| `KeybindCapture` | Listens for next key combo, displays `Kbd`s. |
| `Disclosure` | Collapsed-by-default section (Settings → Network, the browser companion). On a page with a dialogue box it is a row with the cursor. Opens at once, no transition. |
| `TitleBar` | Opt-in custom window chrome: §15 wordmark left, OS-correct controls (macOS keeps the native traffic lights; Windows and Linux render min / restore / close), drag region between. |
| `UpdateReadyBanner` | Quiet "update ready" banner (X6) shown once the new version is downloaded and signature-verified; `Restart now` / `Later`, never mid-session. |
| `ErrorBoundary` | Class-component render-fault boundary: catches an uncaught render throw, keeps the app shell mounted, offers a retry that remounts the subtree. |
| `Logo` | App mark: a stepped square with the focus dot in it, sizes 24/32/48/96, `monochrome` variant. |

Feature-owned surfaces — the friends list, the add-friend flow, the model picker (its download and benchmark progress render inline on the card, not as a separate component), cross-session focus insights, the identity-load-error screen, and the onboarding / settings / session views — live under `src/features/*` and obey the same wall (`eslint.config.js` applies the Radix restriction tree-wide). New modules must have stories; 33 feature components that predate the gate remain a frozen, explicitly listed coverage baseline in `scripts/check-stories.ts`.

## 5. Themes

Three modes wired through the same token map:

- **Dark** (default) — `tokens` from §2.
- **Light** — `lightTokens` from §2.
- **Auto** — follows OS via Tauri's `theme()` helper and the `prefers-color-scheme` media query.

Theme switch is purely a re-render of the variable layer; component logic does not branch on theme.

There is no decorative texture or gradient. The page is flat, so the frames and the cursor stand out.

## 6. Motion

State changes snap: a frame turns gold, a switch flips, a row takes the cursor. There are no transitions on hover, focus or selection. Motion has four uses:

1. **Pop-ups, menus and the AI dialog** fade in and out over `fast`. No zoom and no slide.
2. **Side panels** slide from their edge over `base`.
3. **Meters and the score** move in whole frames: `ease-step`, over `base`, or `reveal` for the post-session score.
4. **The sparkle** twinkles, frame by frame, on something good that is waiting. It and the pulse of a `Skeleton` are the only things that repeat.

Everything else is instant. No lifts, bounces or spinners; loading uses `Skeleton`. Recharts runs with `isAnimationActive={false}`. `[data-reduce-motion='true']` on `<html>` is the global kill switch and collapses every transition and animation to ~1ms through `@layer base` in `index.css`, so a new motion site is gated by default.

## 7. Rules that keep it consistent

How a screen looks:

1. **Show, don't decorate.** Leave rows without boxes, stripes or dividing lines. Group them with space and a small heading. Only a table shades its rows, so that the eye can follow them across.
2. **Use one cursor.** Gold means "you are here", for the mouse and the keyboard alike. Never use it for anything else that can be selected.
3. **Step the corners.** Never use `rounded-*`. Lines are 2px and drawn inside the part. A corner with a gap in its line looks broken: use `pixel-ring` or `pixel-box` for deeper steps.
4. **Line things up.** Names start under the page title. Controls end at the same right edge. The cursor hangs in the left margin.
5. **Explain in the dialogue box.** Don't put a description under each row, and don't add text that appears and moves the page.
6. **Use few boxes.** A frame inside a frame makes both matter less. Line things up or dim the page before you draw another box.
7. **Fill only small things with blue.** Tiles, the open section and chosen buttons get a filled highlight. Full-width rows get the cursor alone.
8. **Make read-only look read-only.** Blue text is something you can change or press. Results, counts and times are `text-text-primary`.
9. **Put records in a table.** Two or more columns to compare get headings, numbers aligned right and shaded rows. Loose text pushed to both edges loses the eye.
10. **Fit the page.** Nothing should scroll for a few pixels. Move a long list behind a button before you squeeze the rows.
11. **Say it in words too.** Never rely on color alone.

How the code keeps it that way:

12. **All color, space, font and motion values come from `tokens.ts`.** No hex codes, `px` literals, `cubic-bezier` strings, `rounded-*` or `shadow-*` outside the design folder. `scripts/check-tokens.ts` fails the build.
13. **All primitives come from `src/components/ui/`.** Application code imports from `components/`, `components/` imports from `ui/`. Reverse imports are an ESLint error.
14. **One typeface, one accent.** A second of either is a redesign, not a hex value.
15. **Every new primitive and composed component gets a Storybook story.** `npm run check-a11y` runs axe-core over every story that exists in CI, and `npm run check-stories` (pre-commit + CI) is the coverage half: it resolves coverage by import across `src/components/**` and `src/features/**`, so a new component without a story fails the build rather than relying on review. Three older component-level exceptions (one UI primitive and two composed components) and the 33 feature components that predate the gate are frozen in explicit lists in `scripts/check-stories.ts`; those lists may only shrink.
16. **`/style` is a curated dev-only primitive/status gallery.** Smoke-check it before each release; it is visible in dev builds and hidden in production. Storybook is the canonical exhibit for covered components.
17. **No inline `style={...}` with raw values.** Inline `style` is only for genuinely dynamic numbers, such as a tile's width; ESLint forbids string literals in `style`.

## 8. Wireframes (ASCII)

`╔═╗` is the large stepped frame, `┌─┐` a small stepped part, `▶` the gold cursor and `[■]` a sprite.

### 8.1 Onboarding — recovery words

A step the person must take next gets its own screen. The title and the controls share the page's left edge; the dialogue box asks for the step, and the way forward is at the bottom right.

```
┌──────────────────────────────────────────────────────────────────────┐
│                                                                      │
│   Save these 24 words                                   ■ ■ ■ □ □    │
│                                                                      │
│    1 ocean        9 quartz      17 lantern                           │
│    2 ladder      10 fountain    18 pebble                            │
│    3 cinnamon    11 pencil      19 vapor                             │
│    4 trumpet     12 bridge      20 oasis                             │
│    5 cobalt      13 mosaic      21 cipher                            │
│    6 hammock     14 thistle     22 maple                             │
│    7 pine        15 rumor       23 garnet                            │
│    8 mirror      16 saffron     24 horizon            ┌ Copy ┐       │
│                                                                      │
│   ☐ I've saved these words                                           │
│                                                                      │
│  ╔════════════════════════════════════════════════════════════════╗  │
│  ║ [■]  These words are the only way to get your identity back.   ║  │
│  ║      Pen and paper. There is no cloud copy.                    ║  │
│  ╚════════════════════════════════════════════════════════════════╝  │
│                                              ┌ Back ┐  ┌ Continue ┐  │
└──────────────────────────────────────────────────────────────────────┘
```

### 8.2 Home

```
┌────────────────┬─────────────────────────────────────────────────────┐
│ STUDYVIS       │  Friends                                            │
│                │                                                     │
│ ┌────────────┐ │  Name                 Last together                 │
│ │[■] Friends │ │ ▶■ Alice              yesterday          ┌ Invite ┐ │
│ └────────────┘ │    Available                                        │
│  [■] Calls     │  ■ Bo                 4 days ago         ┌ Invite ┐ │
│  [■] Sessions  │    Available                                        │
│  [■] Stats     │  □ Mei                2 weeks ago                   │
│  [■] Settings  │    Offline                                          │
│                │                                                     │
│                │ ╔═════════════════════════════════════════════════╗ │
│ ┌────────────┐ │ ║ [■]  Alice is available.                        ║ │
│ │ Add friend │ │ ║      Invite them to start a session.            ║ │
│ └────────────┘ │ ╚═════════════════════════════════════════════════╝ │
└────────────────┴─────────────────────────────────────────────────────┘
```

The dot is solid green online, solid amber on a limited connection and hollow offline, and the words under the name say the same. Invite is on every online row. Calls is a page of its own with the same rows, where the button is Call and the main action is New call. Sessions, Stats and Settings open Settings at that section.

### 8.3 Session

```
┌──────────────────────────────────────────────────────────────────────┐
│ Linear algebra                         Settings  Invite   ┌ Leave ┐  │
├───────────────────────────────────────────────────┬──────────────────┤
│ ┌───────────────────┐  ┌───────────────────┐      │ Session log      │
│ │                   │  │                   │      │ [■] You joined   │
│ │      [video]      │  │      [video]      │      │     just now     │
│ │ ■ You             │  │ ■ Alice           │      │ [■] Alice joined │
│ └───────────────────┘  └───────────────────┘      │     3m ago       │
│          ┌───────────────────┐                    │                  │
│          │      [video]      │                    ├──────────────────┤
│          │ ■ Bo              │                    │ Notes            │
│          └───────────────────┘                    │ ┌──────────────┐ │
├───────────────────────────────────────────────────┴─┴──────────────┴─┤
│ [⌘][[] Hold to talk   ┌mic┐┌cam┐┌screen┐      Focus 25:00  ┌Timer ⌄┐ │
└──────────────────────────────────────────────────────────────────────┘
```

Video comes first. The bars around it are `bg-bg-side` and carry no frames of their own. A tile's frame turns red when its person is off task, and says why.

### 8.4 Floating AI dialog (V2, `Ctrl+]`)

```
                    ╔══════════════════════════════════╗
                    ║ [■]  Ask the AI                × ║
                    ║                                  ║
                    ║  > 5 minute water break please   ║
                    ║                                  ║
                    ║ [✓]  Take your break             ║
                    ║      Approved: 5 min.            ║
                    ╚══════════════════════════════════╝
```

This window:
- Transparent, no decorations, always-on-top.
- macOS: `canJoinAllSpaces | fullScreenAuxiliary`.
- Centered on the active screen.
- `Esc` closes; `Enter` submits; click outside also closes.

### 8.5 Settings — appearance page

```
┌────────────────┬─────────────────────────────────────────────────────┐
│ ‹ SETTINGS     │  Appearance                       ┌ Search      / ┐ │
│                │                                                     │
│  [■] Identity  │  Theme                              ‹   Dark   ›    │
│  [■] Friends   │ ▶Reduce motion                          Off [▪  ]   │
│                │                                                     │
│  [■] Sessions  │  Window                                             │
│  [■] Stats     │  Window style                       ‹  System  ›    │
│  [■] AI        │  Remember size and position              On [  ▪]   │
│ ┌────────────┐ │  Window size                             ┌ Reset ┐  │
│ │[■] Appear… │ │                                                     │
│ └────────────┘ │                                                     │
│  [■] Notific…  │ ╔═════════════════════════════════════════════════╗ │
│  [■] Shortcuts │ ║ [■]  Takes the movement out of menus, meters    ║ │
│                │ ║      and pop-ups. If your computer already asks ║ │
│  [■] Network   │ ║      for less motion, StudyVis follows it.      ║ │
│  [■] Advanced  │ ╚═════════════════════════════════════════════════╝ │
│  [■] About     │                                                     │
└────────────────┴─────────────────────────────────────────────────────┘
```

Eleven sections in four groups — You (Identity, Friends), Study (Sessions, Stats, AI), App (Appearance, Notifications, Shortcuts), System (Network, Advanced, About) — with a gap between groups. `/` goes to the search field from anywhere. The search filters the sections by label, group and a set of concept keywords, so "theme", "window size", "ptt" and "relay" each resolve: every word of the query must land in some searchable text. Type, `ArrowDown` into the sections, `Enter` to open the first match, `Esc` to clear the query before it bubbles up and closes Settings. No match shows "No settings match."; a polite live region announces the count. Stats is computed on this device and sends nothing.

### 8.6 Calls

```
┌──────────────────────────────────────────────────────────────────────┐
│ ┌──────────────────────────────────────────────────┐ ┌─────────────┐ │
│ │                                                  │ │ You         │ │
│ │                                                  │ └─────────────┘ │
│ │                 [shared screen]                  │ ┌─────────────┐ │
│ │                                                  │ │ Alice       │ │
│ │                                                  │ └─────────────┘ │
│ └──────────────────────────────────────────────────┘ ┌─────────────┐ │
│ [■] Alice is presenting                        ┌ ⛶ ┐ │ Bo          │ │
├──────────────────────────────────────────────────────┴─────────────┴─┤
│ mic ⌄  speaker ⌄      ┌mic┐┌cam┐┌screen┐  ┌ Leave ┐       Add people │
└──────────────────────────────────────────────────────────────────────┘
```

The layout follows Google Meet, in this system's parts. The lobby is an `OnboardingStep`: your own camera, the two switches under it, and one dialogue box that says who is there or which device is blocked. In the call:

- **One friend** fills the window and you sit in the rail. **Three or four people** share the grid. **A shared screen** takes the stage and everyone moves to the rail (`w-52`).
- **Nothing covers a shared screen.** Its caption and the full-screen button sit under it. While you present, you see a note instead of your own screen, or beside a friend's caption when they present as well. With two or more screens, the rail starts with one button for each.
- **Tiles are plain rectangles.** `pixel-notch` clips the video, which about doubled the GPU work of a tile in Chromium. The frame is the figure showing around the picture, not a layer over it, and it turns `accent-default` while that person talks. The name plate is small and opaque, and carries the crossed microphone or the talking mark, so neither state rests on color.
- **The bar** is one 64 px `bg-bg-side` strip. The middle group never changes width, so Leave stays put. On is `aria-pressed`, and the icon changes with it.
- **Not carried over from Meet**: round or red buttons, a floating or sliding bar, and a self view over the other person's video.

## 9. Pictures

- **Sprites** (`<Sprite name="…">`, `src/design/sprites.ts`) are for navigation, dialogue boxes and large prompts. They are 14 × 14 grids drawn at 28, 42, 56 or 84, so every pixel is whole. The art is ours: no Pokémon, Poké Balls or other borrowed characters. Pick the one that shows the subject, and don't show the same one twice on a screen for two different things. They are decorative, so the words beside them must make sense alone.
- **Icons** (`lucide-react`) are for small controls: a microphone, a camera, a paperclip. Sizes 14, 16 (default), 20. `index.css` gives them all a 2px line with square ends, so don't pass `strokeWidth`.
- **Shapes** (`pixel-chevron`, `pixel-tick`, `pixel-cross`) replace the lucide chevron, check and X.
- **Color:** icons take the text color. A status icon may take a status color.

## 10. Empty / loading / error states

Every component that fetches or computes anything async ships three states:

- **Empty**: one line of `text-text-muted`, and the action that fills it when there is one. On a page with a dialogue box, the box says it: *"Add a friend to start studying together."*
- **Loading**: `Skeleton` shaped like the eventual content. No spinners. No "loading…" text.
- **Error**: a toast for something that passes. For something that blocks, a line of `text-status-alerted` where the content would be, with a Retry button. Never a modal-of-doom.

## 11. Accessibility

- Every interactive element keyboard-reachable (Tab order matches DOM order; `tabIndex={0}` only when needed).
- Focus is always gold. The base style in `index.css` outlines whatever has keyboard focus. Parts with stepped corners clip an outline, so they turn it off and draw `focus-visible:edge-accent-cursor`; a row shows the cursor instead. Never remove one without the other. The axe-core gate covers DOM and ARIA semantics; whether focus can be seen needs a manual walk-through on the live app.
- In a row, the control is the tab stop. The name takes focus from the arrow keys, and is a tab stop of its own only when the row has nothing else to focus. It has no role: the control already says what it is and whether it is on. The dialogue box is a `role="status"`, so moving the cursor reads the explanation out.
- Icon-only buttons get `aria-label`.
- Color contrast ≥ WCAG AA on all text + background pairings (verified by `scripts/check-contrast.ts` over both themes; V3-P5).
- Dynamic events (audit log) use `role="log"` + `aria-live="polite"`; alerts use `role="alert"` + `aria-live="assertive"`; status surfaces (AI response bubble, self-warning badge, break countdown) use `role="status"` + `aria-live="polite"`.
- Dialog focus trap + focus-restore-on-close via Radix.
- No information conveyed by color alone — status dots are also solid or hollow, or have a label; a switch also says On or Off.
- One `h1` per route, no skipped levels. In a `PageShell` it is the sidebar title and the page title is the `h2`. `SessionView` uses a visually-hidden `h1`.
- Reduced motion (V3-P7): `[data-reduce-motion='true']` on the document element collapses every animation and transition to ~1ms via a `@layer base` CSS rule. The attribute is set OR-of-two-sources (the V1-P11 setting and `prefers-reduced-motion: reduce`), pre-painted by an inline script in `index.html` / `ai-dialog.html`, kept in sync after hydration by `<ApplyReduceMotion />` (the central source in `src/design/reduce-motion.ts`). Because the kill switch is CSS-driven and not per-component, new motion sites are gated by default — no future component can forget.

V3 includes screen-reader semantics, reduced-motion mode, and an axe-core CI gate over every existing Storybook story. Axe is a static rendered audit, not proof of a full screen-reader interaction pass; changed flows still require a manual assistive-technology walk-through. Customizable font sizing is **deferred to post-1.0**.

## 12. Layout grids

A full page uses `PageShell`: a sidebar, then a title row, rows that scroll and a dialogue box that stays put. The title, the rows and the box share one left and right edge. Screens where the person must do one thing (onboarding, recovery, an interrupted session) drop the sidebar and keep the rest. The session is the exception: video gets the room.

The LAN companion (#365) reuses the session's video, chat, audit, timer and report
components. Its session rail stacks below video on tablet widths instead of
requiring the desktop window minimum. Pairing and reconnect states retain the
same theme tokens, labels and keyboard focus rules. Hold-to-talk is reachable
by pointer, touch and keyboard; audio playback and capture permission requests
remain explicit user gestures. Missing browser capabilities receive text
guidance, and disconnected controls are disabled while the last view stays
visible. Keep-awake is opt-in and never replaces the disconnected status.

Session actions (Settings, browser companion on desktop, Invite, Leave) sit in
the top-right header. Media controls and session status/timer share a single
footer row at laptop widths; audio device names collapse to labelled icons
below `xl`. The browser footer may wrap on narrower screens. Browser keyboard
hold-to-talk uses the desktop's configured binding while the tab is focused.
An explicit Keep mic on control allows background talking until muted or
disconnected; focus loss releases temporary holds without reopening them.
The browser header's bell opens a dedicated notifications dialog; the
settings button opens settings only. A short reconnect keeps the browser's
camera, microphone and screen with a "Reconnecting" status rather than the
pairing form. While a friend sets up or reconnects a browser companion, their
tile shows a "Connecting browser companion" placeholder instead of a frozen
frame or the plain camera-off label. The desktop companion panel shows one
preferred link, other addresses behind a disclosure, connection-problem hints,
and a "Can't connect?" checklist.

- **Calls**: the stage or the grid fills everything above the bar, with no header and no side panel. The rail is 208 wide; four faces fit in it at the window minimum.
- **Window minimum**: 1024 × 640.
- **Window default on first launch**: 1280 × 800.
- **Page max width** (Home, Settings, Report, onboarding and any page of rows): 940 (`sizes.pageMaxWidth`).
- **Audit log panel**: fixed 320 wide, full height of session view.
- **Post-session report timeline**: up to 360 high by default, as short as its rows, resizable from 240 to 640 (`sizes.reportTimeline*`). Overflow stays inside the themed `ScrollArea`; its narrow scrollbar appears only while the timeline is hovered or actively scrolled, so long reports remain readable without adding a permanent visual rail.
- **Sidebar**: fluid — `clamp(210px, 20.5vw, 248px)` (`sizes.sidebarMinWidth` → `sizes.sidebarWidth`, expressed as `--sidebar-width` in `src/design/index.css`). All eleven Settings sections fit in it at the 640 minimum height.
- **Video grid**: flex-wrap, filling everything the session view has between the media banner and the footer. Tiles are always 16:9, and are sized to the largest they can be: the grid measures its slot and picks the row/column split that maximizes tile size for the current tile count, so two people in a window shorter than 32:9 of usable area stack rather than sit side by side (#95). Floor of 180 px tall (`sizes.videoTileMinHeight`) — reachable only with several screen shares open at the window minimum, and the grid scrolls internally rather than shrink past it. The floor protects against the *height* running out, not the width: a tile is never widened past its own column to reach it, because that costs a whole column the moment a scrollbar appears. The grid also reserves a stable scrollbar gutter, so its measured width doesn't move when it starts scrolling. No ceiling.
- **Spacing**: page margin `space.6` (32), which the cursor hangs in; 72 for the title row; rows at least 50 tall; 20 between groups of rows; inline gap `space.3` (12).
- **Custom titlebar (V3-P6, opt-in)**: 38 px tall (`sizes.titleBarHeight`). macOS reserves 78 px on the left (`sizes.titleBarMacInset`) for the system traffic-light cluster; the wordmark sits to its right. Windows and Linux host the app-painted min/restore/close cluster on the right edge. Native chrome is the default; this row of the grid only applies when the user has opted in.

## 13. Sound

V1 sounds:
- Incoming invite notification: OS-native via `tauri-plugin-notification`.
- Peer-alert ping (V2): a short, soft tone — designed in V2-P6 with a focus on "noticeable but not jarring." Stored as `assets/sounds/peer_alert.opus`.

No background music, no UI click sounds, no error chimes.

## 14. Copy and tone

Short, direct, second person, no hype. The product is for friends; sound like a friend wrote it. Every user-facing string lives in `src/strings.ts` — that's the single source of truth (V3-P8). The `scripts/check-strings.ts` guard runs in pre-commit and fails the build when raw `toast(…)` / `sendNotification(…)` literals slip into components; hoist them into the strings module and reference.

| Avoid | Prefer |
|-|-|
| "Welcome to StudyVis! 🎉" | "Let's set you up." |
| "Oops, something went wrong." | "Couldn't reach Alice. Try again?" |
| "You have successfully created your identity." | "Identity ready." |
| "Click here to add a friend!" | "Add a friend" (button label) |
| "Your AI focus score is 87/100" | "87 / 100" (on the score gauge) |
| "Could not save your name." | "Couldn't save your name." (use contractions) |
| "AI failed to start" | "AI failed to start." (period on full sentences) |

Period at the end of full sentences, none on labels, none on button text. Use contractions — "Couldn't" reads as a friend; "Could not" reads as a form letter.

Rows and the dialogue box have a few rules of their own:

- Names are two to four words in sentence case: "Reduce motion".
- An explanation says what happens to you, in one sentence. Put a detail in a second sentence only if it's needed.
- Name choices by their effect: "Match system", not "Auto".
- Say why something can't be done, and what happens instead.
- Write times as "12 hours ago". Leave exact times out unless they're needed.
- Leave out a sentence that repeats what the screen already shows.

## 15. Brand mark

- Wordmark: "studyvis", bold. In capitals as the title of the Home sidebar, lowercase in the title bar.
- Standalone mark: a square with stepped corners and the focus dot in it. The installer, dock and tray icons still use the original rounded mark; changing them is a release decision of its own.
- Tray icon: monochrome, 16/20/22/24 px depending on OS, white on dark systems, dark on light.

## 16. What changes when

- **Token additions**: bump a minor version number in `tokens.ts` comment header. Note in `CHANGELOG.md` (added in V1 polish).
- **Token replacements** (e.g. accent hue changes): require updating wireframes here, reviewing affected components, and a `/style` page diff.
- **New component in `ui/`**: requires a Storybook story and a `/style` page entry.
- **New component in `components/`**: requires a Storybook story.
- **Theme variant additions** (e.g. sepia): treated as a new release feature, not a tokens.ts edit.

## 17. Keybindings

Three global shortcuts are registered in the system layer via `tauri-plugin-global-shortcut`. They fire unfocused on macOS, Windows, and X11. Native Wayland deliberately blocks X11 global grabs while another native client owns focus, so Linux also exposes an in-session hold-to-talk button and a Settings → Shortcuts button for the AI dialog. Their registration windows differ (#47 B5):

| Action | macOS | Windows / Linux | Registered |
| --- | --- | --- | --- |
| Push to talk · friends | `⌘ [` | `Ctrl [` | Only while a session or call is live — registered on its start, released on its end, so a tray-idle StudyVis never swallows `⌘ [` ("back" in Safari/Finder/IDEs) system-wide. |
| Toggle always-on microphone | `⌘ \` | `Ctrl \` | Only while a session or call is live; resets when leaving, and remains enabled while StudyVis is in the background. Defaults off in a session. A call starts with what its lobby showed. |
| Talk to AI | `⌘ ]` | `Ctrl ]` | For the app's lifetime, gated by the AI-features flag; opens the floating AI dialog window (V2-P7). |

**In a call and its lobby**, `⌘ D` / `Ctrl D` switches the microphone and `⌘ E` / `Ctrl E` the camera, the keys people know from Google Meet. These two are fixed, and work only while the window has the keyboard.

**Conflicts to know about.** During a session or call on macOS, Windows, or X11, the friends-PTT shortcut wins over app-level `⌘ [` bindings in whatever app is foreground. Native Wayland clients use the visible fallbacks above. All three global shortcuts are rebindable in Settings → Shortcuts (V3-P3).

**Microphone controls.** The session footer has an explicit always-on microphone toggle with a visible state label and `aria-pressed`. Its tooltip shows the saved shortcut. PTT releases and the stuck-key cutoff affect held PTT only; the explicit always-on mode stays enabled until toggled off or the session ends. Switching to or from browser capture resets microphone consent. Shortcut capture suspends native actions until recording ends. On upgrade, an occupied new default falls back to an unused modified Backslash shortcut without changing existing bindings.

**Surface in the UI.** Show the active binding via `<Kbd>` in any session-time UI that mentions PTT (the wireframe footer in §8.3, the onboarding tutorial). The label derives from the persisted binding — never hardcode the default. Use the `⌘` glyph on macOS, the literal `Ctrl` on other platforms — match the OS-native rendering convention.
