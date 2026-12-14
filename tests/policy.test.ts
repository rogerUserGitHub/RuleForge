import { execSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  NO_POLICY,
  POLICY_PRESETS,
  buildPolicyCommand,
  passesPolicy,
  type PolicyOptions,
} from '../src/engine/policy.ts'

const SAMPLE = [
  'password',
  'Password',
  'Password1',
  'Password1!',
  'P@ssw0rd2024!',
  'Bella1998!',
  'bella1998',
  'BELLA1998',
  'B3ll@',
  'Summer2024',
  'Winter24!',
  'abcdefghijkl',
  'Abcdefghijk1',
  'Abcdefghij1!',
  'Café2024',
  'café',
  'pass word1A',
  '12345678',
  'Aa1',
  'aaaaaaa!',
  'A1!',
  'x',
]

const POLICIES: Record<string, PolicyOptions> = {
  none: NO_POLICY,
  ...Object.fromEntries(Object.entries(POLICY_PRESETS).map(([k, v]) => [k, v.policy])),
  minMax: { ...NO_POLICY, minLength: 8, maxLength: 10 },
  maxOnly: { ...NO_POLICY, maxLength: 5 },
  minDigits: { ...NO_POLICY, minDigits: 4 },
  symbolOnly: { ...NO_POLICY, symbol: true },
  everything: {
    minLength: 9,
    maxLength: 13,
    upper: true,
    lower: true,
    digit: true,
    symbol: true,
    minDigits: 2,
    threeOfFour: true,
  },
}

describe('passesPolicy', () => {
  it('counts length in bytes like LC_ALL=C grep', () => {
    // "Café2024" is 8 chars but 9 bytes
    expect(passesPolicy('Café2024', { ...NO_POLICY, maxLength: 8 })).toBe(false)
    expect(passesPolicy('Café2024', { ...NO_POLICY, minLength: 9 })).toBe(true)
  })
  it('non-ASCII counts as a symbol', () => {
    expect(passesPolicy('café', { ...NO_POLICY, symbol: true })).toBe(true)
  })
  it('3 of 4', () => {
    const p = POLICY_PRESETS.windowsAd.policy
    expect(passesPolicy('Password1', p)).toBe(true)
    expect(passesPolicy('password1', p)).toBe(false)
    expect(passesPolicy('passw0rd!', p)).toBe(true)
    expect(passesPolicy('Pass1', p)).toBe(false) // too short
  })
})

describe('buildPolicyCommand', () => {
  it('matches the spec example and sets LC_ALL=C on every command', () => {
    expect(buildPolicyCommand(POLICY_PRESETS.corporate.policy, 'mut.list', 'policy.list')).toBe(
      "LC_ALL=C grep -E '^.{8,}$' mut.list | LC_ALL=C grep '[A-Z]' | LC_ALL=C grep '[a-z]' | LC_ALL=C grep '[0-9]' > policy.list",
    )
  })
  it('merges min and max length', () => {
    expect(buildPolicyCommand({ ...NO_POLICY, minLength: 12, maxLength: 16 }, 'a', 'b')).toBe(
      "LC_ALL=C grep -E '^.{12,16}$' a > b",
    )
  })
  it('no policy copies the file', () => {
    expect(buildPolicyCommand(NO_POLICY, 'mut.list', 'policy.list')).toBe('cp mut.list policy.list')
  })
})

describe('TS filter == real grep/awk chain', () => {
  const dir = mkdtempSync(join(tmpdir(), 'rf-pol-'))
  writeFileSync(join(dir, 'mut.list'), SAMPLE.join('\n') + '\n')

  for (const [name, policy] of Object.entries(POLICIES)) {
    it(name, () => {
      const cmd = buildPolicyCommand(policy, 'mut.list', 'policy.list')
      // grep exits 1 when nothing matches; that's fine here.
      execSync(`${cmd} || true`, { cwd: dir, shell: '/bin/bash' })
      const got = readFileSync(join(dir, 'policy.list'), 'utf8').split('\n').filter(Boolean)
      expect(got).toEqual(SAMPLE.filter((w) => passesPolicy(w, policy)))
    })
  }
})
