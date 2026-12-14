import { describe, expect, it } from 'vitest'
import {
  EMPTY_CHARSET,
  charsetChars,
  hcmaskLine,
  keyspace,
  maskFromExample,
  parseMask,
  serializeCharset,
  serializeMask,
  type Charsets,
} from '../src/engine/mask.ts'
import { estimateTime, formatDuration, formatHuman, hashSpeed } from '../src/engine/estimate.ts'

const none: Charsets = [EMPTY_CHARSET, EMPTY_CHARSET, EMPTY_CHARSET, EMPTY_CHARSET]
const ks = (m: string, cs: Charsets = none) => keyspace(parseMask(m), cs)

describe('parse / serialise', () => {
  it('round-trips', () => {
    for (const m of ['?u?l?l?l?d?d?s', 'admin?d?d?d', '??x?1', 'Summer?d?d?d?d?s']) {
      expect(serializeMask(parseMask(m))).toBe(m)
    }
  })
  it('?? is a literal ?', () => {
    expect(parseMask('a??')).toEqual([
      { kind: 'literal', ch: 'a' },
      { kind: 'literal', ch: '?' },
    ])
  })
  it('errors', () => {
    expect(() => parseMask('?')).toThrow(/lone/)
    expect(() => parseMask('?z')).toThrow(/unknown/)
  })
})

describe('keyspace', () => {
  it('?u?l?d = 6,760', () => expect(ks('?u?l?d')).toBe(6760n))
  it('?a × 8 = 95⁸ exactly', () => expect(ks('?a'.repeat(8))).toBe(95n ** 8n))
  it('?b?h?H?s', () => expect(ks('?b?h?H?s')).toBe(256n * 16n * 16n * 33n))
  it('literals count 1', () => expect(ks('admin?d?d?d')).toBe(1000n))
  it('increment sums each length', () => {
    const slots = parseMask('?d?d?d?d')
    expect(keyspace(slots, none, { enabled: true, min: 1, max: 4 })).toBe(
      10n + 100n + 1000n + 10000n,
    )
    expect(keyspace(slots, none, { enabled: true, min: 3, max: 0 })).toBe(1000n + 10000n)
  })
  it('custom charsets dedupe overlaps', () => {
    const cs: Charsets = [
      { classes: ['l', 'd'], extra: 'a1_' },
      EMPTY_CHARSET,
      EMPTY_CHARSET,
      EMPTY_CHARSET,
    ]
    expect(charsetChars(cs[0]).size).toBe(37)
    expect(ks('?1?1', cs)).toBe(37n * 37n)
    expect(serializeCharset(cs[0])).toBe('?l?da1_')
  })
  it('custom charset literal ? is ??', () => {
    expect(serializeCharset({ classes: [], extra: '?!' })).toBe('??!')
  })
})

describe('from example', () => {
  it('Summer2024!', () => {
    expect(maskFromExample('Summer2024!')).toBe('?u?l?l?l?l?l?d?d?d?d?s')
    expect(maskFromExample('Summer2024!', true)).toBe('Summer?d?d?d?d?s')
  })
})

describe('hcmask', () => {
  it('writes charsets up to the highest used', () => {
    const cs: Charsets = [
      { classes: ['l'], extra: '' },
      EMPTY_CHARSET,
      { classes: ['d'], extra: '' },
      EMPTY_CHARSET,
    ]
    expect(hcmaskLine('?u?3?3', cs)).toBe('?l,,?d,?u?3?3')
    expect(hcmaskLine('a,b?d', none)).toBe('a\\,b?d')
  })
})

describe('estimates', () => {
  it('formats', () => {
    expect(formatHuman(2_100_000_000_000)).toBe('2.1 trillion')
    expect(formatHuman(44_000)).toBe('44,000')
    expect(formatDuration(30)).toBe('30 seconds')
    expect(formatDuration(5400)).toBe('1.5 hours')
    expect(formatDuration(0.2)).toBe('under a second')
  })
  it('time severity', () => {
    expect(estimateTime(1_000_000n, 100).severity).toBe('bad')
    expect(estimateTime(1000, 1e6).severity).toBe('ok')
    expect(estimateTime(1e6, 1e4).severity).toBe('warn')
  })
  it('slow modes are slower and overrides win', () => {
    expect(hashSpeed(1800, 'vm')).toBeLessThan(hashSpeed(0, 'vm'))
    expect(hashSpeed(1800, 'vm', 1234)).toBe(1234)
  })
})
