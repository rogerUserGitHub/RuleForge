import { describe, expect, it } from 'vitest'
import {
  DEFAULT_CASE,
  LEET_SUBS,
  appendRule,
  defaultSuffix,
  everyCombinationCount,
  formatDate,
  generateCaseRules,
  generateSuffixRules,
  leetCombos,
  prependRule,
  type SuffixOptions,
} from '../src/engine/generateRules.ts'
import { applyRule } from '../src/engine/rules.ts'

const none: SuffixOptions = {
  ...defaultSuffix(2026),
  includeNothing: false,
  symbols: [],
  numbers: { enabled: false, from: 0, to: 99, pad: 'none' },
  years: { enabled: false, from: 1990, to: 2026, digits: 'four' },
  yearSymbol: false,
}
const suffix = (o: Partial<SuffixOptions>): string[] =>
  generateSuffixRules({ ...none, ...o }).suffix ?? []

describe('append / prepend', () => {
  it('append emits $ per char', () => {
    expect(appendRule('2024')).toBe('$2 $0 $2 $4')
  })
  it('prepend emits ^ in reverse order', () => {
    expect(prependRule('2024')).toBe('^4 ^2 ^0 ^2')
    expect(applyRule('bella', prependRule('2024'))).toBe('2024bella')
  })
  it('position=prepend gives only prefix lines, both gives two files', () => {
    const p = generateSuffixRules({ ...none, custom: ['12'], position: 'prepend' })
    expect(p.suffix).toBeNull()
    expect(p.prefix).toEqual(['^2 ^1'])
    const b = generateSuffixRules({
      ...none,
      includeNothing: true,
      custom: ['12'],
      position: 'both',
    })
    expect(b.suffix).toEqual([':', '$1 $2'])
    expect(b.prefix).toEqual([':', '^2 ^1'])
  })
})

describe('suffix generation', () => {
  it('numbers 0–99 = 100 lines', () => {
    const l = suffix({ numbers: { enabled: true, from: 0, to: 99, pad: 'none' } })
    expect(l).toHaveLength(100)
    expect(l[0]).toBe('$0')
    expect(l[99]).toBe('$9 $9')
  })
  it('zero-pad', () => {
    expect(suffix({ numbers: { enabled: true, from: 0, to: 12, pad: 'padded' } })[1]).toBe('$0 $1')
    const both = suffix({ numbers: { enabled: true, from: 0, to: 12, pad: 'both' } })
    expect(both).toHaveLength(13 + 10) // 0..9 get a padded twin
  })
  it('2-digit years', () => {
    const l = suffix({ years: { enabled: true, from: 1998, to: 2001, digits: 'two' } })
    expect(l).toEqual(['$9 $8', '$9 $9', '$0 $0', '$0 $1'])
  })
  it('year + symbol count = years × (1 + symbols)', () => {
    const l = suffix({
      symbols: ['!', '@'],
      years: { enabled: true, from: 2020, to: 2024, digits: 'four' },
      yearSymbol: true,
    })
    expect(l).toHaveLength(2 + 5 * 3)
    expect(l).toContain('$2 $0 $2 $4 $@')
  })
  it('number + symbol', () => {
    const l = suffix({
      symbols: ['!'],
      numbers: { enabled: true, from: 1, to: 2, pad: 'none' },
      numberSymbol: true,
    })
    expect(l).toEqual(['$!', '$1', '$1 $!', '$2', '$2 $!'])
  })
  it('dedupes overlapping lines (number 98 and 2-digit year 98)', () => {
    const l = suffix({
      numbers: { enabled: true, from: 98, to: 98, pad: 'none' },
      years: { enabled: true, from: 1998, to: 1998, digits: 'two' },
    })
    expect(l).toEqual(['$9 $8'])
  })
  it('dates in each format', () => {
    expect(formatDate('2005-08-01', 'DDMM')).toBe('0108')
    expect(formatDate('2005-08-01', 'MMDD')).toBe('0801')
    expect(formatDate('2005-08-01', 'DDMMYY')).toBe('010805')
    expect(formatDate('2005-08-01', 'DDMMYYYY')).toBe('01082005')
    expect(formatDate('2005-08-01', 'MMDDYYYY')).toBe('08012005')
    expect(formatDate('nope', 'YYYY')).toBeNull()
    expect(suffix({ dates: [{ date: '1998-05-08', formats: ['DDMM'] }] })).toEqual(['$0 $8 $0 $5'])
  })
  it('skips non-ASCII and warns about spaces', () => {
    const r = generateSuffixRules({ ...none, custom: ['é1', 'a b'] })
    expect(r.suffix).toEqual(['$a $  $b'])
    expect(r.warnings.join(' ')).toMatch(/non-ASCII/)
    expect(r.warnings.join(' ')).toMatch(/space/)
  })
  it('the spec §5.3 example', () => {
    expect(
      suffix({
        includeNothing: true,
        symbols: ['!'],
        years: { enabled: true, from: 2023, to: 2024, digits: 'four' },
        yearSymbol: true,
      }),
    ).toEqual([':', '$!', '$2 $0 $2 $3', '$2 $0 $2 $3 $!', '$2 $0 $2 $4', '$2 $0 $2 $4 $!'])
  })
})

describe('case + leet', () => {
  it('spec §5.3 example: keep, c, leet a@ o0 each + combined', () => {
    const r = generateCaseRules({ ...DEFAULT_CASE, leet: ['a@', 'o0'] })
    expect(r.lines).toEqual([':', 'c', 'c sa@', 'c so0', 'c sa@ so0'])
  })

  it('basic case toggles in fixed order', () => {
    const r = generateCaseRules({
      ...DEFAULT_CASE,
      upper: true,
      lower: true,
      invert: true,
      toggle: true,
    })
    expect(r.lines).toEqual([':', 'c', 'u', 'l', 'C', 't'])
  })

  it('leet on top of as-is and both', () => {
    const base = { ...DEFAULT_CASE, keep: false, capitalize: false, leet: ['o0'] }
    expect(generateCaseRules({ ...base, leetBase: 'asIs' }).lines).toEqual(['so0'])
    expect(generateCaseRules({ ...base, leetBase: 'both' }).lines).toEqual(['so0', 'c so0'])
  })

  it('conflicting picks for one letter never share a line', () => {
    for (const mode of ['each', 'eachPlusAll', 'every'] as const) {
      for (const combo of leetCombos(['a@', 'a4', 'o0', 'i1', 'i!'], mode)) {
        const letters = combo.map((s) => s.from)
        expect(new Set(letters).size).toBe(letters.length)
      }
    }
  })

  it('each + all with conflicts gives one combined line per choice', () => {
    const r = generateCaseRules({
      ...DEFAULT_CASE,
      keep: false,
      capitalize: false,
      leet: ['a@', 'a4', 'o0'],
    })
    expect(r.lines).toEqual(['c sa@', 'c sa4', 'c so0', 'c sa@ so0', 'c sa4 so0'])
  })

  it('every combination = 2ⁿ − 1 without conflicts', () => {
    const ids = ['a@', 'o0', 'e3', 'i1']
    expect(leetCombos(ids, 'every')).toHaveLength(2 ** 4 - 1)
    expect(everyCombinationCount(ids)).toBe(15)
  })

  it('every combination = ∏(k+1) − 1 with conflicts', () => {
    const all = LEET_SUBS.map((s) => s.id)
    // a:2 o:1 e:1 i:2 s:2 t:1 l:1 → 3·2·2·3·3·2·2 − 1
    expect(everyCombinationCount(all)).toBe(3 * 2 * 2 * 3 * 3 * 2 * 2 - 1)
    expect(leetCombos(all, 'every')).toHaveLength(everyCombinationCount(all))
    expect(
      generateCaseRules({ ...DEFAULT_CASE, leet: all, leetMode: 'every' }).warnings,
    ).toHaveLength(1)
  })

  it('custom lines appended and deduped', () => {
    const r = generateCaseRules({ ...DEFAULT_CASE, custom: ['c', ' c $! ', ''] })
    expect(r.lines).toEqual([':', 'c', 'c $!'])
  })
})
