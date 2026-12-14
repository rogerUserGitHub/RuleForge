/**
 * Size and time estimates, plus human-friendly formatting.
 */
import { findMode } from '../data/hashModes.ts'
import { HARDWARE_PROFILES, ONLINE_TRIES_PER_SECOND } from '../data/speeds.ts'

/** Exact counting runs only below this upper bound (in a Web Worker). */
export const EXACT_COUNT_LIMIT = 5_000_000

export function upperBound(words: number, ...ruleFileLengths: number[]): number {
  return ruleFileLengths.reduce((n, l) => n * Math.max(l, 0), words)
}

/** Hashes per second for a mode on a profile (or a user-supplied override). */
export function hashSpeed(mode: number, profileId: string, override?: number | null): number {
  if (override && override > 0) return override
  const profile = HARDWARE_PROFILES.find((p) => p.id === profileId) ?? HARDWARE_PROFILES[0]!
  const cost = findMode(mode)?.cost ?? 1
  return profile.md5 / cost
}

export type Severity = 'ok' | 'warn' | 'bad'

export function timeSeverity(seconds: number): Severity {
  if (seconds < 60) return 'ok'
  if (seconds < 3600) return 'warn'
  return 'bad'
}

export interface TimeEstimate {
  seconds: number
  severity: Severity
  text: string
}

export function estimateTime(candidates: number | bigint, speed: number): TimeEstimate {
  const n = typeof candidates === 'bigint' ? bigToNumber(candidates) : candidates
  const seconds = speed > 0 ? n / speed : Infinity
  return { seconds, severity: timeSeverity(seconds), text: formatDuration(seconds) }
}

export function estimateOnline(candidates: number, users = 1): TimeEstimate {
  const seconds = (candidates * Math.max(users, 1)) / ONLINE_TRIES_PER_SECOND
  return { seconds, severity: 'warn', text: formatDuration(seconds) }
}

function bigToNumber(n: bigint): number {
  return n > BigInt(Number.MAX_SAFE_INTEGER) ? Number(n) : Number(n)
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds)) return 'forever'
  if (seconds < 1) return 'under a second'
  const units: [number, string][] = [
    [365 * 24 * 3600, 'year'],
    [24 * 3600, 'day'],
    [3600, 'hour'],
    [60, 'minute'],
    [1, 'second'],
  ]
  for (const [size, name] of units) {
    if (seconds >= size) {
      const v = seconds / size
      if (name === 'year' && v >= 1000) return `${formatHuman(v)} years`
      const r = v >= 10 ? Math.round(v) : Math.round(v * 10) / 10
      return `${r} ${name}${r === 1 ? '' : 's'}`
    }
  }
  return 'under a second'
}

const SCALES: [number, string][] = [
  [1e18, 'quintillion'],
  [1e15, 'quadrillion'],
  [1e12, 'trillion'],
  [1e9, 'billion'],
  [1e6, 'million'],
]

/** 2_100_000_000_000 → "2.1 trillion"; small numbers get thousands separators. */
export function formatHuman(n: number | bigint): string {
  const v = typeof n === 'bigint' ? Number(n) : n
  if (!Number.isFinite(v)) return '∞'
  if (v >= 1e21) return v.toExponential(1).replace('e+', ' × 10^')
  for (const [size, name] of SCALES) {
    if (v >= size) return `${(Math.round((v / size) * 10) / 10).toLocaleString('en-US')} ${name}`
  }
  return Math.round(v).toLocaleString('en-US')
}

export function formatExact(n: number | bigint): string {
  return typeof n === 'bigint' ? n.toLocaleString('en-US') : Math.round(n).toLocaleString('en-US')
}

export function formatSpeed(hs: number): string {
  const units: [number, string][] = [
    [1e12, 'TH/s'],
    [1e9, 'GH/s'],
    [1e6, 'MH/s'],
    [1e3, 'kH/s'],
  ]
  for (const [size, u] of units) if (hs >= size) return `${Math.round((hs / size) * 10) / 10} ${u}`
  return `${Math.round(hs)} H/s`
}
