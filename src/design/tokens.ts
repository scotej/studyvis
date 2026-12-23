// The pixel UI (DESIGN-SYSTEM.md): a game menu, dark or light, with stepped
// corners, one gold cursor and a dialogue box that explains things. Colors match
// Ankimon's pixel UI so the two apps read as one family. Every value here has a
// twin in src/design/index.css; tests/unit/design-tokens.test.ts fails on drift.
export const tokens = {
  color: {
    bg: {
      base: '#0D1117',
      side: '#090D12', // sidebars and the bars around a page
      surface: '#161B22', // raised parts, and a nav item under the mouse
      raised: '#121D2A', // inside the large frame: dialogue box, pop-ups, menus
      sunk: '#080A0C', // inside fields and buttons
      selection: '#162A41', // a tile under the mouse, or the chosen one
      band: '#131A23', // every second row of a table
      head: '#1B2532', // table headings
      key: '#1A2431', // keycap face
      danger: '#3A1A20', // a destructive button under the mouse
      disabled: '#131922',
    },
    border: {
      subtle: '#26303B', // empty part of a meter, a disabled frame
      default: '#3B495C', // frame of a field or button
      strong: '#7D9AB9', // the same frame under the mouse, and the large frame
      selection: '#2D527B', // frame of the current section
      key: '#33445A',
    },
    text: {
      primary: '#F1F5FB', // names and titles
      secondary: '#C9D1D9', // body text
      muted: '#A1AEC0', // captions
      off: '#9AA7B8', // a switch or choice that is off
      disabled: '#8C9BAD',
      inverse: '#081422', // on an accent fill
    },
    accent: {
      default: '#58A6FF', // on, selected, and the one main button
      hover: '#7AB8FF',
      shade: '#2F6FB5', // lower and upper bevel of the main button
      shine: '#A9D2FF',
      value: '#77BAFF', // values you can change, small headings and links
      // Where you are, for the mouse and the keyboard alike. Never use it for
      // anything else that can be selected.
      cursor: '#FFCE63',
      // A cost to know first. Its bevel is shared by both themes.
      badge: '#F0BD5B',
      reward: '#FFE066', // something good is waiting
    },
    status: {
      focused: '#5FD068',
      warning: '#F0BD5B',
      alerted: '#FF8E8E',
      offline: '#7F8DA1',
      online: '#5FD068',
    },
    overlay: {
      scrim: '#080A0CB3',
      glass: '#080A0CD9',
    },
    // Sprites bring their own colors, so both themes share them.
    sprite: {
      ink: '#1B2230',
      paper: '#F4F7FC',
      steel: '#A9B7C9',
      slate: '#5E6F86',
      sky: '#77BAFF',
      blue: '#3F83CF',
      gold: '#FFCE63',
      amber: '#C9822B',
      rose: '#FF8E8E',
      red: '#C8414F',
      leaf: '#7BD88F',
      moss: '#3C8F56',
    },
  },

  font: {
    family: {
      sans: '"Outfit Variable", -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif',
      mono: '"JetBrains Mono", ui-monospace, "SF Mono", Menlo, monospace',
    },
    // Outfit is small for its size, so the scale runs a little larger than
    // Tailwind's. In px; index.css carries the rem twins.
    size: {
      '2xs': 12,
      xs: 13.6,
      sm: 14.72,
      base: 16,
      lg: 17.6,
      xl: 21.6,
      '2xl': 27.2,
      '3xl': 40,
    },
    weight: {
      regular: 400,
      medium: 500,
      semibold: 600,
      bold: 700,
    },
    lineHeight: {
      tight: 1.25,
      snug: 1.4,
      normal: 1.5,
    },
    letterSpacing: {
      tight: '-0.01em',
      normal: '0em',
      wide: '0.04em',
    },
  },

  space: {
    0: 0,
    1: 4,
    2: 8,
    3: 12,
    4: 16,
    5: 24,
    6: 32,
    7: 48,
    8: 64,
    9: 96,
  },

  // Corners are stepped, never rounded: see `pixel-notch` in pixel-ui.css.
  radius: {
    none: 0,
  },

  pixel: {
    line: 2, // frames, drawn inside the part
    step: 2, // one step of a small part's corner
    frame: 12, // the large frame's border
  },

  motion: {
    duration: {
      instant: 0,
      fast: 150,
      base: 200,
      slow: 300,
      reveal: 450,
    },
    easing: {
      out: 'cubic-bezier(0.16, 1, 0.3, 1)',
      inOut: 'cubic-bezier(0.65, 0, 0.35, 1)',
      // Meters and gauges move in whole frames, like a sprite.
      step: 'steps(6)',
    },
  },

  zIndex: {
    base: 0,
    sticky: 10,
    dropdown: 100,
    popover: 200,
    overlay: 300,
    modal: 400,
    toast: 500,
    tooltip: 600,
    aiDialog: 700,
  },

  sizes: {
    windowMinHeight: 640,
    // Every page with a title, rows and a dialogue box (Home, Settings, Report,
    // onboarding) shares one measure, so names and controls end at the same edges. The gold
    // cursor joins a name to its control across it.
    pageMaxWidth: 940,
    sidebarWidth: 248,
    // Floor of the fluid sidebar (DESIGN-SYSTEM §12):
    // clamp(sidebarMinWidth, 20.5vw, sidebarWidth). 210 clears the longest
    // label ("Notifications") plus its sprite and paddings. The clamp itself is
    // --sidebar-width in src/design/index.css, because a functional value can't
    // ride a numeric style prop; keep the endpoints in lockstep.
    sidebarMinWidth: 210,
    auditPanelWidth: 320,
    // #47 B6 — cap on the in-session notes list before it scrolls internally.
    sessionNotesListMaxHeight: 180,
    // Legibility floor for a session tile. #95 removed the matching 360 ceiling
    // — tiles now grow to fill whatever the session view has left over, and a
    // cap is the thing that used to stop two people from filling the window.
    videoTileMinHeight: 180,
    // Default width of the post-session health bar (ScoreGauge). The report's hero
    // draws it 1.5 times as wide.
    scoreGaugeSize: 192,
    // #187 — the post-session timeline is a bounded reading surface rather
    // than an ever-growing page. Its bottom separator lets pointer and keyboard
    // users trade overview for detail while the themed ScrollArea owns overflow.
    reportTimelineMinHeight: 240,
    reportTimelineDefaultHeight: 360,
    reportTimelineMaxHeight: 640,
    // V3-P6 custom window chrome (opt-in). The TitleBar band height is shared
    // across platforms so the wordmark sits at the same vertical centre on
    // macOS (overlapped onto the system traffic-light area via
    // TitleBarStyle::Overlay) and Windows (a frameless top band with our own
    // min/restore/close cluster). 38 was picked to comfortably contain the
    // macOS traffic lights (≈14 px diameter, ~12 px top inset on Sonoma).
    titleBarHeight: 38,
    // Left inset on macOS reserved for the system traffic lights when the
    // custom chrome is on: 12 px left margin + 3 × 14 px buttons + 2 × 8 px
    // gaps + 12 px calm gap before the wordmark ≈ 78 px. Windows uses 0.
    titleBarMacInset: 78,
  },
}

export type Tokens = typeof tokens

// Light theme — first-class, not a fallback. Every text/background pairing
// here clears WCAG AA (scripts/check-contrast.ts runs both themes). Accents and
// the gold cursor are deeper so that they show on white. Token shape mirrors
// :root.light in src/design/index.css.
export const lightTokens: Tokens = {
  ...tokens,
  color: {
    ...tokens.color,
    bg: {
      base: '#F6F8FA',
      side: '#EAEEF2',
      surface: '#FFFFFF',
      raised: '#FFFFFF',
      sunk: '#EAEEF2',
      selection: '#D9E8FA',
      band: '#EAEEF2',
      head: '#D9E1EA',
      key: '#FFFFFF',
      danger: '#FBDCDC',
      disabled: '#E3E8ED',
    },
    border: {
      subtle: '#CCD5DE',
      default: '#8A98A8',
      strong: '#4F6B8A',
      selection: '#7FB0E6',
      key: '#A3B1C0',
    },
    text: {
      primary: '#0B0F14',
      secondary: '#1F2328',
      muted: '#4B535D',
      off: '#525C68',
      disabled: '#5F6975',
      inverse: '#FFFFFF',
    },
    accent: {
      default: '#0757BA',
      hover: '#0A4796',
      shade: '#053A7D',
      shine: '#4D8FDD',
      value: '#0757BA',
      cursor: '#B87500',
      badge: '#F0BD5B',
      reward: '#9A6B00',
    },
    status: {
      focused: '#116329',
      warning: '#7D5200',
      alerted: '#B91C28',
      offline: '#6B7787',
      online: '#116329',
    },
    overlay: {
      scrim: '#1F232880',
      glass: '#F6F8FAE6',
    },
  },
}
