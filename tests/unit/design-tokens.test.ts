import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'

import { SPRITES, SPRITE_GRID, SPRITE_PALETTE } from '@/design/sprites'
import { lightTokens, tokens } from '@/design/tokens'

// tokens.ts is the source of truth and index.css holds the CSS variables that
// paint the app. Nothing generates one from the other, so this is what keeps
// them equal.
const css = readFileSync(
  join(import.meta.dirname, '../../src/design/index.css'),
  'utf8'
)

function variables(selector: string): Map<string, string> {
  const start = css.indexOf(`${selector} {`)
  const block = css.slice(start, css.indexOf('\n}', start))
  return new Map(
    [...block.matchAll(/^\s*--([\w-]+):\s*([^;]+);/gm)].map((m) => [m[1], m[2]])
  )
}

const dark = variables(':root')
const light = variables(':root.light')

function flatten(color: typeof tokens.color): Array<[string, string]> {
  return Object.entries(color).flatMap(([group, keys]) =>
    Object.entries(keys).map(([key, value]): [string, string] => [
      `${group}-${key}`,
      value.toLowerCase(),
    ])
  )
}

describe('design tokens', () => {
  test('index.css repeats every dark color', () => {
    for (const [name, value] of flatten(tokens.color)) {
      expect([name, dark.get(name)]).toEqual([name, value])
    }
  })

  test('index.css repeats every light color', () => {
    for (const [name, value] of flatten(lightTokens.color)) {
      // Sprites bring their own colors, so :root.light leaves them alone.
      const painted = light.get(name) ?? dark.get(name)
      expect([name, painted]).toEqual([name, value])
    }
  })

  test('every color is a Tailwind utility', () => {
    for (const [name] of flatten(tokens.color)) {
      expect(css).toContain(`--color-${name}: var(--${name});`)
    }
  })

  // A picture can't read variables, so the large frame carries its own copy.
  test('the large frame uses the theme it belongs to', () => {
    for (const [vars, color] of [
      [dark, tokens.color],
      [light, lightTokens.color],
    ] as const) {
      const fills = [...(vars.get('frame') ?? '').matchAll(/%23(\w{6})/g)]
      expect(fills.map((m) => `#${m[1]}`)).toEqual([
        color.border.strong.toLowerCase(),
        color.bg.raised.toLowerCase(),
      ])
    }
  })

  test('durations, easings and text sizes match', () => {
    for (const [name, ms] of Object.entries(tokens.motion.duration)) {
      expect(dark.get(`duration-${name}`)).toBe(`${ms}ms`)
    }
    expect(dark.get('ease-token-step')).toBe(tokens.motion.easing.step)
    for (const [name, px] of Object.entries(tokens.font.size)) {
      const rem = new RegExp(`--text-${name}: ([\\d.]+)rem;`).exec(css)?.[1]
      expect([name, Number(rem) * 16]).toEqual([name, expect.closeTo(px, 5)])
    }
  })
})

describe('sprites', () => {
  test.each(Object.entries(SPRITES))('%s fills its grid', (_name, rows) => {
    expect(rows).toHaveLength(SPRITE_GRID)
    for (const row of rows) {
      expect(row).toHaveLength(SPRITE_GRID)
      for (const letter of row) {
        expect(letter === '.' || letter in SPRITE_PALETTE).toBe(true)
      }
    }
  })
})
