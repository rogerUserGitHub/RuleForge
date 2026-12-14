import { describe, expect, it } from 'vitest'
import { defaultState, mergeState, redact } from '../src/state.ts'
import { buildOutput } from '../src/output/buildSteps.ts'

describe('mergeState', () => {
  const base = defaultState(2026)

  it('round-trips JSON', () => {
    const s = defaultState(2026)
    s.words.text = 'bella'
    s.case.leet = ['a@']
    s.suffix.dates = [{ date: '1998-05-08', formats: ['DDMM'] }]
    s.mask.charsets[2] = { classes: ['u'], extra: 'x' }
    s.attack.modeOverride = 1800
    expect(mergeState(base, JSON.parse(JSON.stringify(s)))).toEqual(s)
  })

  it('ignores unknown keys, wrong types and bad enum values', () => {
    const m = mergeState(base, {
      evil: 1,
      mode: 'nope',
      case: { leetMode: 'x', leet: ['a@', 'zz', 3], upper: 'yes' },
      suffix: {
        dates: [{ date: 1 }, { date: '2000-01-01', formats: ['DDMM', 'bad'] }],
        symbols: ['!', '!!'],
      },
      attack: { workload: 9, modeOverride: 'x' },
    })
    expect(m.mode).toBe('wordlist')
    expect(m.case.leetMode).toBe('eachPlusAll')
    expect(m.case.leet).toEqual(['a@'])
    expect(m.case.upper).toBe(false)
    expect(m.suffix.dates).toEqual([{ date: '2000-01-01', formats: ['DDMM'] }])
    expect(m.suffix.symbols).toEqual(['!'])
    expect(m.attack.workload).toBe(0)
    expect(m.attack.modeOverride).toBeNull()
    expect(() => buildOutput(m)).not.toThrow()
  })

  it('handles garbage', () => {
    expect(mergeState(base, null)).toEqual(base)
    expect(mergeState(base, 'x')).toEqual(base)
    expect(mergeState(base, [])).toEqual(base)
  })
})

describe('redact', () => {
  it('removes target-identifying data', () => {
    const s = defaultState(2026)
    s.words.text = 'acme'
    s.attack.hashes = '$6$x$y'
    s.attack.online.host = '10.0.0.1'
    const r = redact(s)
    expect(r.words.text).toBe('')
    expect(r.attack.hashes).toBe('')
    expect(r.attack.online.host).toBe('')
    expect(s.words.text).toBe('acme')
  })
})

describe('common-base groups', async () => {
  const { COMMON_GROUPS, groupCoverage, toggleGroup, parseWordText } =
    await import('../src/engine/wordlist.ts')
  const it_ = COMMON_GROUPS.find((g) => g.id === 'it')!

  it('words are lowercase, unique and printable ASCII bases', () => {
    const all = COMMON_GROUPS.flatMap((g) => g.words)
    for (const w of all) expect(w).toMatch(/^[a-z0-9]+$/)
    for (const g of COMMON_GROUPS) expect(new Set(g.words).size).toBe(g.words.length)
  })

  it('adds missing words, keeps user words, then removes the group', () => {
    const start = 'password\nAdmin\nbella'
    expect(groupCoverage(start, it_)).toBe('some')
    const added = toggleGroup(start, it_)
    expect(groupCoverage(added, it_)).toBe('all')
    expect(parseWordText(added).slice(0, 3)).toEqual(['password', 'Admin', 'bella'])
    expect(parseWordText(added).filter((w) => w.toLowerCase() === 'admin')).toHaveLength(1)
    expect(toggleGroup(added, it_)).toBe('password\nbella')
  })
})
