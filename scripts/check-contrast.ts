#!/usr/bin/env tsx
// Token-pair contrast audit for the StudyVis design system. Verifies that
// every foreground/background pairing the UI actually uses meets WCAG 2.1 AA
// (4.5:1 for normal text, 3:1 for non-text + large text). Runs over both the
// dark and light token maps from src/design/tokens.ts.
//
// Why a custom script rather than axe-core / pa11y: those tools crawl a live
// DOM and rely on computed-style readback (jsdom or a headless browser). Our
// inputs are a fixed, enumerable set of token pairs — no DOM, no alpha
// blending the browser has to guess. The W3C relative-luminance formula
// (https://www.w3.org/TR/WCAG21/#dfn-relative-luminance) handles every
// pairing here directly, and DESIGN-SYSTEM §11 specifically calls for a
// "color-pair check script" rather than an accessibility engine.
//
// Composited backgrounds (e.g. bg-status-warning/15 over bg-surface) are
// handled by alpha-compositing the tint over the parent surface first, then
// computing the ratio against the foreground.

import { readdir, readFile } from 'node:fs/promises'
import { join, relative, resolve as resolvePath, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

import { tokens, lightTokens } from '../src/design/tokens'

type Rgb = { r: number; g: number; b: number; a: number }

function hexToRgb(hex: string): Rgb {
  let s = hex.replace('#', '').trim()
  if (s.length === 3)
    s = s
      .split('')
      .map((c) => c + c)
      .join('')
  if (s.length === 4)
    s = s
      .split('')
      .map((c) => c + c)
      .join('')
  if (s.length === 6) s += 'ff'
  if (s.length !== 8) throw new Error(`bad hex: ${hex}`)
  return {
    r: parseInt(s.slice(0, 2), 16) / 255,
    g: parseInt(s.slice(2, 4), 16) / 255,
    b: parseInt(s.slice(4, 6), 16) / 255,
    a: parseInt(s.slice(6, 8), 16) / 255,
  }
}

function blend(fg: Rgb, bg: Rgb): Rgb {
  const a = fg.a + bg.a * (1 - fg.a)
  if (a === 0) return { r: 0, g: 0, b: 0, a: 0 }
  return {
    r: (fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / a,
    g: (fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / a,
    b: (fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / a,
    a,
  }
}

function withAlpha(rgb: Rgb, a: number): Rgb {
  return { ...rgb, a }
}

function luminance({ r, g, b }: Rgb): number {
  const f = (v: number) =>
    v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}

function contrast(fg: Rgb, bg: Rgb): number {
  const L1 = luminance(fg)
  const L2 = luminance(bg)
  const [lo, hi] = L1 < L2 ? [L1, L2] : [L2, L1]
  return (hi + 0.05) / (lo + 0.05)
}

type ThemeName = 'dark' | 'light'

type Pairing = {
  id: string
  // Component / area this pairing appears in, for the audit report.
  where: string
  // Foreground token path (e.g. ['text', 'primary']) or a literal hex.
  fg: ColorRef
  // Background stack — composited from last (opaque parent) to first (top
  // tinted layer). If the topmost layer is opaque, no compositing happens.
  bg: ColorRef[]
  // What this pairing represents — gates the AA threshold (text vs UI).
  kind: 'text-normal' | 'text-large' | 'icon' | 'border' | 'ui-component'
  // Some pairings are inherently informational (e.g. status-offline grey on a
  // grey context), not load-bearing for readability. Marked as `info` to
  // surface without failing the build.
  severity?: 'block' | 'info'
}

type ColorRef =
  | { kind: 'token'; path: readonly [string, string]; alpha?: number }
  | { kind: 'hex'; value: string }

function tok(path: readonly [string, string], alpha?: number): ColorRef {
  return { kind: 'token', path, alpha }
}

function resolve(ref: ColorRef, theme: ThemeName): Rgb {
  if (ref.kind === 'hex') {
    const r = hexToRgb(ref.value)
    return r
  }
  const map = theme === 'dark' ? tokens.color : lightTokens.color
  const [group, key] = ref.path
  const value = (map as Record<string, Record<string, string>>)[group][key]
  const r = hexToRgb(value)
  if (ref.alpha != null) return withAlpha(r, ref.alpha)
  return r
}

function compositeBg(stack: ColorRef[], theme: ThemeName): Rgb {
  if (stack.length === 0) throw new Error('empty bg stack')
  let bg = withAlpha(resolve(stack[stack.length - 1], theme), 1) // root is opaque
  for (let i = stack.length - 2; i >= 0; i--) {
    const top = resolve(stack[i], theme)
    bg = blend(top, bg)
  }
  return bg
}

// The pairing inventory. Token names say what a color is for, not where it is
// used, so any text color may land on any surface. The gate therefore checks the
// whole matrix in both themes instead of a list of the places that exist today.
const SURFACES = [
  'base',
  'side',
  'surface',
  'raised',
  'sunk',
  'selection',
  'band',
  'head',
] as const

const TEXT_COLORS = [
  ['text', 'primary'],
  ['text', 'secondary'],
  ['text', 'muted'],
  ['text', 'off'],
  ['accent', 'value'],
  ['status', 'focused'],
  ['status', 'online'],
  ['status', 'warning'],
  ['status', 'alerted'],
] as const

// Lines and shapes that carry meaning by themselves: the frame of an unchecked
// control, the cursor, a status dot. WCAG 2.2 SC 1.4.11 asks 3:1 of them.
const SHAPE_COLORS = [
  ['accent', 'default'],
  ['accent', 'reward'],
  ['border', 'strong'],
  ['status', 'offline'],
] as const

// Frames that only group things. A field is also filled, a button has a label
// and a selected tile a color of its own, so these are reported, not enforced.
const QUIET_LINES = [
  ['border', 'default'],
  ['border', 'subtle'],
  ['border', 'selection'],
  ['border', 'key'],
] as const

function on(
  fg: readonly [string, string],
  bg: readonly [string, string],
  where: string,
  kind: Pairing['kind'],
  severity?: Pairing['severity']
): Pairing {
  return {
    id: `${fg.join('-')} on ${bg.join('-')}`,
    where,
    fg: tok(fg),
    bg: [tok(bg)],
    kind,
    severity,
  }
}

const PAIRINGS: Pairing[] = [
  ...SURFACES.flatMap((surface) => [
    ...TEXT_COLORS.map((fg) =>
      on(fg, ['bg', surface], 'any text on any surface', 'text-normal')
    ),
    ...SHAPE_COLORS.map((fg) =>
      on(fg, ['bg', surface], 'any shape on any surface', 'ui-component')
    ),
    ...QUIET_LINES.map((fg) =>
      on(fg, ['bg', surface], 'frames that only group', 'border', 'info')
    ),
  ]),
  // A table heading never takes the cursor; every other surface can.
  ...SURFACES.filter((surface) => surface !== 'head').map((surface) =>
    on(
      ['accent', 'cursor'],
      ['bg', surface],
      'cursor and keyboard focus',
      'ui-component'
    )
  ),

  // ── filled parts ─────────────────────────────────────────────────────
  ...(
    [
      ['accent', 'default'],
      ['accent', 'hover'],
      ['status', 'focused'],
      ['status', 'warning'],
      ['status', 'alerted'],
    ] as const
  ).map((fill) =>
    on(['text', 'inverse'], fill, 'text on a solid fill', 'text-normal')
  ),
  on(
    ['accent', 'cursor'],
    ['text', 'inverse'],
    'pixel-focus-fill: the gold line and the line inside it',
    'ui-component'
  ),
  on(
    ['sprite', 'ink'],
    ['accent', 'badge'],
    'Badge variant="cost"',
    'text-normal'
  ),
  on(
    ['status', 'alerted'],
    ['bg', 'danger'],
    'destructive button under the mouse, destructive badge',
    'text-normal'
  ),
  on(
    ['text', 'primary'],
    ['bg', 'danger'],
    'why someone is off task, a reply that failed',
    'text-normal'
  ),
  on(
    ['text', 'secondary'],
    ['bg', 'danger'],
    'a reply that failed',
    'text-normal'
  ),
  on(
    ['text', 'primary'],
    ['bg', 'key'],
    'the letter on a keycap',
    'text-normal'
  ),
  on(
    ['text', 'disabled'],
    ['bg', 'disabled'],
    'a control that is off limits (WCAG exempts it; we hold it to AA anyway)',
    'text-normal'
  ),
  on(
    ['border', 'subtle'],
    ['bg', 'disabled'],
    'frame of a disabled control',
    'border',
    'info'
  ),

  // ── over video ───────────────────────────────────────────────────────
  // The worst case behind the name plate is the camera-off fill: over live
  // video the glass is nearly opaque.
  {
    id: 'text-primary on (overlay-glass over bg-sunk)',
    where: 'VideoTile name plate',
    fg: tok(['text', 'primary']),
    bg: [tok(['overlay', 'glass']), tok(['bg', 'sunk'])],
    kind: 'text-normal',
  },
  {
    id: 'text-muted on (overlay-glass over bg-sunk)',
    where: 'VideoTile name plate icons',
    fg: tok(['text', 'muted']),
    bg: [tok(['overlay', 'glass']), tok(['bg', 'sunk'])],
    kind: 'text-normal',
  },
]

const AA_NORMAL = 4.5
const AA_LARGE = 3.0
const AA_UI = 3.0

function thresholdFor(kind: Pairing['kind']): number {
  switch (kind) {
    case 'text-normal':
      return AA_NORMAL
    case 'text-large':
      return AA_LARGE
    case 'icon':
    case 'border':
    case 'ui-component':
      return AA_UI
  }
}

// ─────────────────────────────────────────────────────────────────────
// COVERAGE CHECK (U5)
//
// The PAIRINGS array above proves the *listed* pairs clear AA. It does not
// prove the house rule — "every foreground/background pairing the UI uses
// passes" — because a combination that is simply never enumerated (e.g.
// text-muted on bg-sunk before it was added) passes by omission. This pass
// closes that gap: it walks the same src/ tree as scripts/check-tokens.ts,
// finds Tailwind token-class co-occurrences (a text/border color token sharing
// a className expression with a bg color token), and FAILS when a discovered
// combination has no PAIRINGS entry.
//
// Parsing strategy — an AST walk via the TypeScript compiler (already a dep),
// chosen over a raw regex because it ignores comments natively (inline-code
// backticks in JSDoc were the dominant source of false positives in a
// regex-over-text prototype) and lets conditional class branches be scoped
// precisely:
//   • Each string / template literal is a co-occurrence unit.
//   • cn()/clsx()/cva()/twMerge() calls union their unconditional string args
//     into a base set; each ternary branch and `cond && '…'` right-hand side
//     forms its own unit COMBINED with the base — so the two arms of a
//     `isAlerted ? 'border-status-alerted' : 'border-border-default'` ternary
//     are never cross-paired, but a bg in the base string still pairs with the
//     border from whichever arm applies.
//   • cva variant strings are scanned per-variant: each `{ variants: { axis:
//     { name: '…' } } }` value is its own branch unit, combined with the cva
//     base string (the `focus-visible:border-…` / `aria-invalid:…` shared
//     classes) the same way a ternary arm is. Mutually-exclusive variants
//     across an axis are NOT cross-paired (matching cva semantics); cross-axis
//     combos (variant × size) are likewise not paired — fine, since the size
//     axis carries no color. clsx object (`{ 'cls': cond }`) and array
//     (`['a','b']`) args are expanded the same way.
//   • Tailwind modifier prefixes (`hover:`, `focus-visible:`, `aria-invalid:`,
//     `data-[…]:`, `[a&]:…`) are stripped at the leading boundary, so a
//     modifier-gated color is paired against the rest of its unit.
//
// Documented limits (conservative by design — a missed real pairing is worse
// than an over-pairing, which is cheap to silence with one IGNORED entry):
//   • It pairs every text/border token with every bg token in the SAME unit.
//     A bg on a child wrapper paired against text that is really inherited by a
//     sibling is a false co-occurrence; resolve it with an IGNORED_COOCCURRENCES
//     entry (file + combo + reason), never by loosening the scanner.
//   • Coverage matching keys on the fg token (group+key) and the TOPMOST bg
//     layer's token (group+key), IGNORING alpha. A /10 vs /15 tint of the same
//     color is treated as covered by one curated entry; the curated entry still
//     carries the worst-case alpha for the actual AA computation above.
//   • Scope mirrors check-tokens: every .ts/.tsx under src/ (stories INCLUDED),
//     skipping node_modules and dist.

const ROOT = resolvePath(fileURLToPath(import.meta.url), '..', '..')
const SRC = join(ROOT, 'src')

const TOKEN_GROUPS: Record<string, ReadonlySet<string>> = {
  bg: new Set(Object.keys(tokens.color.bg)),
  border: new Set(Object.keys(tokens.color.border)),
  text: new Set(Object.keys(tokens.color.text)),
  accent: new Set(Object.keys(tokens.color.accent)),
  status: new Set(Object.keys(tokens.color.status)),
  overlay: new Set(Object.keys(tokens.color.overlay)),
  sprite: new Set(Object.keys(tokens.color.sprite)),
}

// `edge-*` and `underbar-*` are the pixel UI's inset lines (src/design/pixel-ui.css)
// and pair like a border.
// `<prefix>-<group>-<key>` with an optional `/NN` opacity, bounded by class
// separators so `text-sm`, `border-b`, `text-center` etc. never match (their
// second segment is not one of our color groups). The leading boundary also
// admits `:` and `[` so Tailwind modifier prefixes — `hover:bg-…`,
// `focus-visible:border-…`, `aria-invalid:…`, `data-[…]:…`, `[a&]:hover:…` —
// expose their color utility instead of hiding it (the prefixed bg over-pairs
// with the same unit's base text, the documented-conservative direction).
// Validated against the live token map below so a typo'd token does not
// silently slip through as a pair.
const TOKEN_CLASS =
  /(?:^|[\s'"`:[])(bg|text|border|edge|underbar)-(bg|border|text|accent|status|overlay|sprite)-([a-z]+)(?:\/\d+)?(?=$|[\s'"`])/g

// A disabled control and selected text are states of their own: their colors are
// only ever seen with each other, never with the resting ones in the same string.
type TokState = 'disabled' | 'selection' | null
type ScannedTok = { group: string; key: string; state?: TokState }

function stateOf(text: string, index: number): TokState {
  const start = Math.max(
    ...[' ', '\n', "'", '"', '`'].map((c) => text.lastIndexOf(c, index - 1))
  )
  const modifiers = text.slice(start + 1, index)
  if (/(?:^|[:\-[])disabled\]?(?:\/\w+)?:/.test(modifiers)) return 'disabled'
  return /(?:^|:)selection:/.test(modifiers) ? 'selection' : null
}
type Cooccurrence = { fg: ScannedTok; bg: ScannedTok; file: string }

function comboKey(fg: ScannedTok, bg: ScannedTok): string {
  return `${fg.group}-${fg.key} on ${bg.group}-${bg.key}`
}

function tokensInUnit(text: string): { bg: ScannedTok[]; fg: ScannedTok[] } {
  const bg: ScannedTok[] = []
  const fg: ScannedTok[] = []
  TOKEN_CLASS.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = TOKEN_CLASS.exec(text))) {
    const [, prefix, group, key] = m
    if (!TOKEN_GROUPS[group]?.has(key)) continue
    // The match may begin on the separator before the class.
    const at = m.index + m[0].indexOf(prefix)
    const tok: ScannedTok = { group, key, state: stateOf(text, at) }
    if (prefix === 'bg') bg.push(tok)
    else fg.push(tok)
    // Overlapping matches share the boundary char; rewind one so adjacent
    // classes ("bg-bg-sunk text-text-muted") are both seen.
    TOKEN_CLASS.lastIndex = m.index + 1
  }
  return { bg, fg }
}

function staticText(node: ts.Node): string | null {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    return node.text
  }
  if (ts.isTemplateExpression(node)) {
    let s = node.head.text
    for (const span of node.templateSpans) s += ' ' + span.literal.text
    return s
  }
  return null
}

// Expand a class-valued expression into the list of class-string units that can
// co-apply. Ternary arms and `&&` branches are kept separate so mutually
// exclusive variants are not cross-paired; `+` concatenation merges.
function unitsFromExpr(node: ts.Node): string[][] {
  if (ts.isParenthesizedExpression(node)) return unitsFromExpr(node.expression)
  if (ts.isConditionalExpression(node)) {
    return [...unitsFromExpr(node.whenTrue), ...unitsFromExpr(node.whenFalse)]
  }
  if (ts.isBinaryExpression(node)) {
    if (node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) {
      return unitsFromExpr(node.right)
    }
    if (node.operatorToken.kind === ts.SyntaxKind.BarBarToken) {
      return [...unitsFromExpr(node.left), ...unitsFromExpr(node.right)]
    }
    if (node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
      const left = unitsFromExpr(node.left)
      const right = unitsFromExpr(node.right)
      const merged: string[][] = []
      for (const a of left.length ? left : [[]]) {
        for (const b of right.length ? right : [[]]) merged.push([...a, ...b])
      }
      return merged
    }
  }
  // cva({ variants: { axis: { name: 'classes' } } }) and clsx({ 'classes': cond })
  // object args, plus clsx(['a', 'b']) array args: each contained string is its
  // own branch unit (mutually-exclusive cva variants must not be cross-paired,
  // exactly like ternary arms), and combines with the cva base via the call's
  // base-set merge in visitCalls.
  if (ts.isObjectLiteralExpression(node)) {
    const out: string[][] = []
    for (const prop of node.properties) {
      if (ts.isPropertyAssignment(prop)) {
        for (const u of unitsFromExpr(prop.initializer)) out.push(u)
        const nameUnit = staticText(prop.name)
        if (nameUnit != null) out.push([nameUnit])
      }
    }
    return out
  }
  if (ts.isArrayLiteralExpression(node)) {
    return node.elements.flatMap((el) => unitsFromExpr(el))
  }
  const text = staticText(node)
  return text != null ? [[text]] : []
}

const CN_HELPERS = new Set(['cn', 'clsx', 'cva', 'twMerge'])

function unitsForFile(sf: ts.SourceFile): string[] {
  const consumed = new Set<ts.Node>()
  const units: string[] = []

  const markConsumed = (n: ts.Node) => {
    consumed.add(n)
    ts.forEachChild(n, markConsumed)
  }

  const visitCalls = (node: ts.Node) => {
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      CN_HELPERS.has(node.expression.text)
    ) {
      const base: string[] = []
      const branchUnits: string[][] = []
      for (const arg of node.arguments) {
        markConsumed(arg)
        const direct = staticText(arg)
        if (direct != null) base.push(direct)
        else for (const u of unitsFromExpr(arg)) branchUnits.push(u)
      }
      if (branchUnits.length === 0) units.push(base.join(' '))
      else for (const u of branchUnits) units.push([...base, ...u].join(' '))
    }
    ts.forEachChild(node, visitCalls)
  }
  visitCalls(sf)

  const visitLiterals = (node: ts.Node) => {
    if (!consumed.has(node)) {
      const text = staticText(node)
      if (text != null) units.push(text)
    }
    ts.forEachChild(node, visitLiterals)
  }
  visitLiterals(sf)

  return units
}

async function walkSrc(dir: string, out: string[] = []): Promise<string[]> {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    if (e.isDirectory()) {
      if (e.name === 'node_modules' || e.name === 'dist') continue
      await walkSrc(p, out)
    } else if (e.isFile() && /\.(ts|tsx)$/.test(e.name)) {
      out.push(p)
    }
  }
  return out
}

function toRel(abs: string): string {
  return relative(ROOT, abs).split(sep).join('/')
}

// Narrowly-scoped escape hatch for co-occurrences the scanner sees but that are
// NOT real adjacencies (a bg on a child wrapper whose text is inherited by a
// sibling, etc.). Each entry must name the file, the exact combo, and a reason.
// Prefer adding a real PAIRINGS entry; reach for this only when the pixels do
// not actually overlap.
type IgnoredCooccurrence = { file: string; combo: string; reason: string }

const IGNORED_COOCCURRENCES: IgnoredCooccurrence[] = [
  // checkbox.tsx and switch.tsx: the empty control (an edge on bg-sunk, or on the
  // page) and the checked one (a solid accent fill with a text-inverse mark) are
  // mutually exclusive data-[state] variants. Checked takes `edge-none`, and its
  // focus is pixel-focus-fill.
  {
    file: 'src/components/ui/checkbox.tsx',
    combo: 'status-offline on accent-default',
    reason: 'resting frame × checked fill: checked has no frame',
  },
  {
    file: 'src/components/ui/checkbox.tsx',
    combo: 'border-strong on accent-default',
    reason: 'hover frame × checked fill: checked has no frame',
  },
  {
    file: 'src/components/ui/checkbox.tsx',
    combo: 'accent-cursor on accent-default',
    reason: 'unchecked focus × checked fill: checked focus is pixel-focus-fill',
  },
  {
    file: 'src/components/ui/checkbox.tsx',
    combo: 'text-inverse on bg-sunk',
    reason: 'the tick only exists on the checked fill',
  },
  {
    file: 'src/components/ui/switch.tsx',
    combo: 'status-offline on accent-default',
    reason: 'off frame × on fill',
  },
  {
    file: 'src/components/ui/switch.tsx',
    combo: 'accent-cursor on accent-default',
    reason: 'off focus × on fill: focus while on is pixel-focus-fill',
  },
  {
    file: 'src/components/ui/switch.tsx',
    combo: 'text-primary on accent-default',
    reason:
      'a hover frame around the on fill: extra feedback, not what tells you it is on',
  },
]

// The covered set: each PAIRINGS entry's fg token + its TOPMOST (index 0) bg
// layer token, alpha-ignored. Hex foregrounds (none today) are skipped since
// the scanner only emits token classes.
function coveredComboKeys(): Set<string> {
  const covered = new Set<string>()
  for (const p of PAIRINGS) {
    if (p.fg.kind !== 'token') continue
    const top = p.bg[0]
    if (top.kind !== 'token') continue
    const fg: ScannedTok = { group: p.fg.path[0], key: p.fg.path[1] }
    const bg: ScannedTok = { group: top.path[0], key: top.path[1] }
    covered.add(comboKey(fg, bg))
  }
  return covered
}

async function scanCooccurrences(): Promise<{
  cooccurrences: Cooccurrence[]
  scannedFiles: number
}> {
  const files = await walkSrc(SRC)
  const seen = new Set<string>()
  const out: Cooccurrence[] = []
  for (const abs of files) {
    const rel = toRel(abs)
    const text = await readFile(abs, 'utf8')
    const sf = ts.createSourceFile(
      abs,
      text,
      ts.ScriptTarget.Latest,
      true,
      /\.tsx$/.test(abs) ? ts.ScriptKind.TSX : ts.ScriptKind.TS
    )
    for (const unit of unitsForFile(sf)) {
      const { bg, fg } = tokensInUnit(unit)
      if (bg.length === 0 || fg.length === 0) continue
      for (const f of fg) {
        for (const b of bg) {
          if (f.state !== b.state) continue
          const dedupe = `${rel}::${comboKey(f, b)}`
          if (seen.has(dedupe)) continue
          seen.add(dedupe)
          out.push({ fg: f, bg: b, file: rel })
        }
      }
    }
  }
  return { cooccurrences: out, scannedFiles: files.length }
}

type CoverageReport = {
  scannedFiles: number
  cooccurrences: number
  unmatchedIgnores: IgnoredCooccurrence[]
  missing: Cooccurrence[]
}

async function checkCoverage(): Promise<CoverageReport> {
  const covered = coveredComboKeys()
  const ignored = new Map<string, IgnoredCooccurrence>()
  for (const i of IGNORED_COOCCURRENCES) {
    ignored.set(`${i.file}::${i.combo}`, i)
  }
  const usedIgnores = new Set<string>()

  const { cooccurrences, scannedFiles } = await scanCooccurrences()
  const missing: Cooccurrence[] = []
  for (const c of cooccurrences) {
    const combo = comboKey(c.fg, c.bg)
    if (covered.has(combo)) continue
    const ignoreKey = `${c.file}::${combo}`
    if (ignored.has(ignoreKey)) {
      usedIgnores.add(ignoreKey)
      continue
    }
    missing.push(c)
  }

  const unmatchedIgnores: IgnoredCooccurrence[] = []
  for (const [key, entry] of ignored) {
    if (!usedIgnores.has(key)) unmatchedIgnores.push(entry)
  }

  return {
    scannedFiles,
    cooccurrences: cooccurrences.length,
    unmatchedIgnores,
    missing,
  }
}

function printCoverage(report: CoverageReport): number {
  process.stdout.write('\n── coverage check ──\n')
  process.stdout.write(
    `  scanned ${report.scannedFiles} src file(s), ${report.cooccurrences} token co-occurrence(s)\n`
  )

  let failures = 0

  if (report.unmatchedIgnores.length > 0) {
    for (const i of report.unmatchedIgnores) {
      process.stderr.write(
        `  FAIL  stale IGNORED_COOCCURRENCES entry — no longer seen: ${i.file}  ${i.combo}\n`
      )
      failures++
    }
  }

  if (report.missing.length > 0) {
    const grouped = new Map<string, string[]>()
    for (const m of report.missing) {
      const combo = comboKey(m.fg, m.bg)
      if (!grouped.has(combo)) grouped.set(combo, [])
      grouped.get(combo)!.push(m.file)
    }
    for (const [combo, files] of [...grouped.entries()].sort()) {
      const where = [...new Set(files)].sort().join(', ')
      process.stderr.write(`  FAIL  uncovered pairing: ${combo}\n`)
      process.stderr.write(`        used in: ${where}\n`)
      process.stderr.write(
        `        fix: add a PAIRINGS entry (must then clear AA, or be a documented\n` +
          `             informational border case) — or, if this is a false\n` +
          `             co-occurrence (bg on a child wrapper vs. inherited text),\n` +
          `             add an IGNORED_COOCCURRENCES entry { file, combo, reason }.\n`
      )
      failures += files.length
    }
  }

  if (failures === 0) {
    process.stdout.write(
      '  OK  every token co-occurrence has a PAIRINGS entry\n'
    )
  }
  return failures
}

type Result = {
  pairing: Pairing
  theme: ThemeName
  ratio: number
  threshold: number
  pass: boolean
}

function evaluate(): Result[] {
  const out: Result[] = []
  for (const p of PAIRINGS) {
    for (const theme of ['dark', 'light'] as ThemeName[]) {
      const fg = resolve(p.fg, theme)
      // For text/UI pairings the foreground is opaque; alpha is allowed on
      // backgrounds (tints) only.
      const fgOpaque: Rgb = { ...fg, a: 1 }
      const bg = compositeBg(p.bg, theme)
      const ratio = contrast(fgOpaque, bg)
      const threshold = thresholdFor(p.kind)
      out.push({
        pairing: p,
        theme,
        ratio,
        threshold,
        pass: ratio >= threshold,
      })
    }
  }
  return out
}

function fmt(n: number): string {
  return n.toFixed(2)
}

function print(results: Result[]): { failures: number; infoFailures: number } {
  let failures = 0
  let infoFailures = 0
  const byTheme: Record<ThemeName, Result[]> = { dark: [], light: [] }
  for (const r of results) byTheme[r.theme].push(r)

  for (const theme of ['dark', 'light'] as ThemeName[]) {
    process.stdout.write(`\n── ${theme} theme ──\n`)
    for (const r of byTheme[theme]) {
      const sev = r.pairing.severity ?? 'block'
      if (r.pass) {
        process.stdout.write(
          `  PASS  ${fmt(r.ratio)}:1  ≥${r.threshold}  ${r.pairing.id}\n`
        )
        continue
      }
      if (sev === 'info') {
        process.stdout.write(
          `  info  ${fmt(r.ratio)}:1  <${r.threshold}  ${r.pairing.id}  (${r.pairing.where})\n`
        )
        infoFailures++
      } else {
        process.stderr.write(
          `  FAIL  ${fmt(r.ratio)}:1  <${r.threshold}  ${r.pairing.id}  (${r.pairing.where})\n`
        )
        failures++
      }
    }
  }
  return { failures, infoFailures }
}

async function main(): Promise<void> {
  const results = evaluate()
  const { failures, infoFailures } = print(results)
  process.stdout.write(
    `\ncheck-contrast: ${PAIRINGS.length} pairings × 2 themes = ${PAIRINGS.length * 2} checks\n`
  )

  const coverage = await checkCoverage()
  const coverageFailures = printCoverage(coverage)

  const blocking = failures + coverageFailures
  if (blocking > 0) {
    if (failures > 0) {
      process.stderr.write(`check-contrast: ${failures} AA failure(s)\n`)
    }
    if (coverageFailures > 0) {
      process.stderr.write(
        `check-contrast: ${coverageFailures} coverage failure(s) (token co-occurrences with no PAIRINGS entry)\n`
      )
    }
    if (infoFailures > 0) {
      process.stdout.write(
        `check-contrast: ${infoFailures} informational notice(s) (not blocking)\n`
      )
    }
    process.exit(1)
  }
  if (infoFailures > 0) {
    process.stdout.write(
      `check-contrast: OK (${infoFailures} informational notice${infoFailures === 1 ? '' : 's'})\n`
    )
  } else {
    process.stdout.write('check-contrast: OK\n')
  }
  process.exit(0)
}

main().catch((err) => {
  console.error(err)
  process.exit(2)
})
