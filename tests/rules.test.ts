import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  applyRule,
  applyStacked,
  parseRule,
  positionChar,
  uniqueStacked,
  validateRule,
} from '../src/engine/rules.ts'

const FX = join(import.meta.dirname, 'fixtures')
const fx = (name: string): string => readFileSync(join(FX, name), 'utf8')
const lines = (name: string): string[] =>
  fx(name)
    .split('\n')
    .filter((l) => l !== '')
const byteSort = (xs: string[]): string[] =>
  [...xs].sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)))

describe('rule functions', () => {
  it('c = first upper, rest lower', () => {
    expect(applyRule('pASSword', 'c')).toBe('Password')
  })
  it('C = first lower, rest upper', () => {
    expect(applyRule('password', 'C')).toBe('pASSWORD')
  })
  it('l, u, t', () => {
    expect(applyRule('PaSs', 'l')).toBe('pass')
    expect(applyRule('PaSs', 'u')).toBe('PASS')
    expect(applyRule('PaSs1!', 't')).toBe('pAsS1!')
  })
  it('sXY replaces every occurrence', () => {
    expect(applyRule('banana', 'sa@')).toBe('b@n@n@')
  })
  it('TN toggles one position, ignores out-of-range', () => {
    expect(applyRule('password', 'T3')).toBe('pasSword')
    expect(applyRule('abc', 'T9')).toBe('abc')
    expect(applyRule('abcdefghijk', 'TA')).toBe('abcdefghijK')
  })
  it('^ prepends, so a string must be emitted reversed', () => {
    expect(applyRule('bella', '^4 ^2 ^0 ^2')).toBe('2024bella')
  })
  it('$, @, [, ], r, d', () => {
    expect(applyRule('pass', '$1 $!')).toBe('pass1!')
    expect(applyRule('banana', '@a')).toBe('bnn')
    expect(applyRule('pass', '[')).toBe('ass')
    expect(applyRule('pass', ']')).toBe('pas')
    expect(applyRule('', '[')).toBe('')
    expect(applyRule('abc', 'r')).toBe('cba')
    expect(applyRule('ab', 'd')).toBe('abab')
  })
  it('case functions leave non-ASCII bytes alone', () => {
    expect(applyRule('café', 'u')).toBe('CAFé')
  })
  it('spaces between functions are optional', () => {
    expect(parseRule('csa@so0$!').fns).toEqual(parseRule('c sa@ so0 $!').fns)
  })
  it('positions 0-9 A-Z', () => {
    expect(positionChar(0)).toBe('0')
    expect(positionChar(10)).toBe('A')
    expect(positionChar(35)).toBe('Z')
  })
})

describe('parse errors', () => {
  it('rejects unknown functions and missing arguments', () => {
    expect(validateRule('x')).toMatch(/unsupported/)
    expect(validateRule('$')).toMatch(/argument/)
    expect(validateRule('sa')).toMatch(/argument/)
    expect(validateRule('Tz')).toMatch(/position/)
    expect(validateRule('c $!')).toBeNull()
  })
  it('warns above 31 functions', () => {
    expect(validateRule(Array(31).fill('$a').join(' '))).toBeNull()
    expect(validateRule(Array(32).fill('$a').join(' '))).toMatch(/31/)
  })
})

describe('matches real hashcat (tests/fixtures, regenerate with `npm run fixtures`)', () => {
  const golden = JSON.parse(fx('ops.expected.json')) as {
    hashcat: string
    words: string[]
    cases: { rule: string; outputs: string[] }[]
  }

  for (const { rule, outputs } of golden.cases) {
    it(`rule ${JSON.stringify(rule)}`, () => {
      expect(golden.words.map((w) => applyRule(w, rule))).toEqual(outputs)
    })
  }

  for (const name of ['toolbox', 'example53']) {
    it(`stacked ${name}: words × case.rule × suffix.rule, sort -u`, () => {
      const got = uniqueStacked(lines(`${name}.words`), [
        lines(`${name}.case.rule`),
        lines(`${name}.suffix.rule`),
      ])
      expect(byteSort(got)).toEqual(lines(`${name}.expected.txt`))
    })
  }

  it('stacking count is words × lines × lines before dedupe', () => {
    const n = [
      ...applyStacked(
        ['a', 'b'],
        [
          [':', 'c'],
          [':', '$1', '$2'],
        ],
      ),
    ].length
    expect(n).toBe(2 * 2 * 3)
  })
})
