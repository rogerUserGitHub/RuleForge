/**
 * Password-policy filter: a TS check (for preview and counts) and the matching
 * grep/awk chain (for the generated commands). Both work on bytes in the C locale,
 * so `.` counts bytes and `[A-Z]` is ASCII only, exactly like `LC_ALL=C grep`.
 */
import { shArg } from '../output/shell.ts'
import { toBytes } from './rules.ts'

export interface PolicyOptions {
  /** 0 = off */
  minLength: number
  /** 0 = off */
  maxLength: number
  upper: boolean
  lower: boolean
  digit: boolean
  symbol: boolean
  /** 0 or 1 = off (covered by `digit`); ≥ 2 adds a filter. */
  minDigits: number
  /** Windows complexity: at least 3 of upper / lower / digit / symbol. */
  threeOfFour: boolean
}

export const NO_POLICY: PolicyOptions = {
  minLength: 0,
  maxLength: 0,
  upper: false,
  lower: false,
  digit: false,
  symbol: false,
  minDigits: 0,
  threeOfFour: false,
}

export const POLICY_PRESETS = {
  none: { label: 'None', policy: NO_POLICY },
  windowsAd: {
    label: 'Windows AD default (7+, 3 of 4)',
    policy: { ...NO_POLICY, minLength: 7, threeOfFour: true },
  },
  corporate: {
    label: 'Common corporate (8+, upper, lower, digit)',
    policy: { ...NO_POLICY, minLength: 8, upper: true, lower: true, digit: true },
  },
  strict: {
    label: 'Strict (12+, all four)',
    policy: { ...NO_POLICY, minLength: 12, upper: true, lower: true, digit: true, symbol: true },
  },
} as const satisfies Record<string, { label: string; policy: PolicyOptions }>

export const DEFAULT_POLICY: PolicyOptions = POLICY_PRESETS.corporate.policy

const isUpper = (c: number): boolean => c >= 0x41 && c <= 0x5a
const isLower = (c: number): boolean => c >= 0x61 && c <= 0x7a
const isDigit = (c: number): boolean => c >= 0x30 && c <= 0x39
const isSymbol = (c: number): boolean => !isUpper(c) && !isLower(c) && !isDigit(c)

export function passesPolicy(candidate: string, p: PolicyOptions): boolean {
  const b = toBytes(candidate)
  if (p.minLength > 0 && b.length < p.minLength) return false
  if (p.maxLength > 0 && b.length > p.maxLength) return false
  const has = (f: (c: number) => boolean): boolean => b.some(f)
  if (p.upper && !has(isUpper)) return false
  if (p.lower && !has(isLower)) return false
  if (p.digit && !has(isDigit)) return false
  if (p.symbol && !has(isSymbol)) return false
  if (p.minDigits >= 2 && b.filter(isDigit).length < p.minDigits) return false
  if (p.threeOfFour) {
    const classes = [isUpper, isLower, isDigit, isSymbol].filter(has).length
    if (classes < 3) return false
  }
  return true
}

export const THREE_OF_FOUR_AWK =
  "awk '{c=0; if(/[A-Z]/)c++; if(/[a-z]/)c++; if(/[0-9]/)c++; if(/[^A-Za-z0-9]/)c++; if(c>=3)print}'"

/** The individual filter commands, without input/output files. Empty = no policy. */
export function policyFilters(p: PolicyOptions): string[] {
  const cmds: string[] = []
  const min = Math.max(0, Math.floor(p.minLength))
  const max = Math.max(0, Math.floor(p.maxLength))
  if (min > 0 && max > 0) cmds.push(`grep -E '^.{${min},${Math.max(min, max)}}$'`)
  else if (min > 0) cmds.push(`grep -E '^.{${min},}$'`)
  else if (max > 0) cmds.push(`grep -E '^.{0,${max}}$'`)
  if (p.upper) cmds.push(`grep '[A-Z]'`)
  if (p.lower) cmds.push(`grep '[a-z]'`)
  if (p.digit) cmds.push(`grep '[0-9]'`)
  if (p.symbol) cmds.push(`grep '[^A-Za-z0-9]'`)
  if (p.minDigits >= 2) cmds.push(`grep -E '([0-9].*){${Math.floor(p.minDigits)}}'`)
  if (p.threeOfFour) cmds.push(THREE_OF_FOUR_AWK)
  return cmds.map((c) => `LC_ALL=C ${c}`)
}

/**
 * Full filter command: `LC_ALL=C grep … mut.list | LC_ALL=C grep … > policy.list`.
 * `LC_ALL=C` is set on every command, not just the first, so later greps don't fall
 * back to the user's locale (where `[A-Z]` can match lowercase letters).
 */
export function buildPolicyCommand(p: PolicyOptions, input: string, output: string): string {
  const cmds = policyFilters(p)
  if (cmds.length === 0) return `cp ${shArg(input)} ${shArg(output)}`
  const [first, ...rest] = cmds
  return [`${first} ${shArg(input)}`, ...rest].join(' | ') + ` > ${shArg(output)}`
}

/** One-line summary for collapsed panels, e.g. "8+ · upper · lower · digit". */
export function describePolicy(p: PolicyOptions): string {
  const parts: string[] = []
  if (p.minLength > 0 && p.maxLength > 0) parts.push(`${p.minLength}–${p.maxLength} chars`)
  else if (p.minLength > 0) parts.push(`${p.minLength}+ chars`)
  else if (p.maxLength > 0) parts.push(`≤${p.maxLength} chars`)
  if (p.upper) parts.push('upper')
  if (p.lower) parts.push('lower')
  if (p.digit) parts.push('digit')
  if (p.symbol) parts.push('symbol')
  if (p.minDigits >= 2) parts.push(`${p.minDigits}+ digits`)
  if (p.threeOfFour) parts.push('3 of 4 classes')
  return parts.length ? parts.join(' · ') : 'no policy'
}
