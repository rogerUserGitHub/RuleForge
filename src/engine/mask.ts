/**
 * hashcat masks: parse / serialise, custom charsets, keyspace (BigInt), "from example".
 */

export type BuiltinClass = 'l' | 'u' | 'd' | 'h' | 'H' | 's' | 'a' | 'b'
export type CustomClass = '1' | '2' | '3' | '4'
export type MaskClass = BuiltinClass | CustomClass

export type Slot = { kind: 'class'; cls: MaskClass } | { kind: 'literal'; ch: string }

export const BUILTIN_CLASSES: readonly BuiltinClass[] = ['l', 'u', 'd', 'h', 'H', 's', 'a', 'b']
export const CUSTOM_CLASSES: readonly CustomClass[] = ['1', '2', '3', '4']

const LOWER = 'abcdefghijklmnopqrstuvwxyz'
const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const DIGITS = '0123456789'
/** hashcat ?s: space + all printable ASCII symbols (33 chars). */
export const SYMBOLS = ' !"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~'

export const CLASS_CHARS: Record<Exclude<BuiltinClass, 'b'>, string> = {
  l: LOWER,
  u: UPPER,
  d: DIGITS,
  h: '0123456789abcdef',
  H: '0123456789ABCDEF',
  s: SYMBOLS,
  a: LOWER + UPPER + DIGITS + SYMBOLS,
}

export const CLASS_SIZE: Record<BuiltinClass, number> = {
  l: 26,
  u: 26,
  d: 10,
  h: 16,
  H: 16,
  s: 33,
  a: 95,
  b: 256,
}

export const CLASS_LABEL: Record<MaskClass, string> = {
  l: 'a–z',
  u: 'A–Z',
  d: '0–9',
  h: 'hex a–f',
  H: 'hex A–F',
  s: 'symbols',
  a: 'all printable',
  b: 'all bytes',
  '1': 'custom 1',
  '2': 'custom 2',
  '3': 'custom 3',
  '4': 'custom 4',
}

export class MaskError extends Error {
  readonly offset: number
  constructor(message: string, offset: number) {
    super(message)
    this.name = 'MaskError'
    this.offset = offset
  }
}

const isClass = (c: string): c is MaskClass =>
  (BUILTIN_CLASSES as readonly string[]).includes(c) ||
  (CUSTOM_CLASSES as readonly string[]).includes(c)

/** Parse `?u?l?l?d?d!` into slots. `??` is a literal `?`. */
export function parseMask(mask: string): Slot[] {
  const chars = [...mask]
  const slots: Slot[] = []
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i]!
    if (c !== '?') {
      slots.push({ kind: 'literal', ch: c })
      continue
    }
    const next = chars[i + 1]
    if (next === undefined)
      throw new MaskError('mask ends with a lone "?" (use ?? for a literal ?)', i)
    if (next === '?') slots.push({ kind: 'literal', ch: '?' })
    else if (isClass(next)) slots.push({ kind: 'class', cls: next })
    else throw new MaskError(`unknown charset "?${next}"`, i)
    i++
  }
  return slots
}

export function serializeSlot(s: Slot): string {
  if (s.kind === 'class') return `?${s.cls}`
  return s.ch === '?' ? '??' : s.ch
}

export function serializeMask(slots: readonly Slot[]): string {
  return slots.map(serializeSlot).join('')
}

// ───────────────────────────── custom charsets ─────────────────────────────

export interface CustomCharset {
  classes: ('l' | 'u' | 'd' | 's')[]
  /** Extra literal characters. */
  extra: string
}

export const EMPTY_CHARSET: CustomCharset = { classes: [], extra: '' }

export function charsetDefined(cs: CustomCharset | undefined): boolean {
  return !!cs && (cs.classes.length > 0 || cs.extra.length > 0)
}

/** `-1` argument value, e.g. `?l?d_` . Literal `?` becomes `??`. */
export function serializeCharset(cs: CustomCharset): string {
  const order = ['l', 'u', 'd', 's'] as const
  const classes = order.filter((c) => cs.classes.includes(c)).map((c) => `?${c}`)
  const extra = [...new Set(cs.extra)].map((ch) => (ch === '?' ? '??' : ch)).join('')
  return classes.join('') + extra
}

/** The set of characters a custom charset covers (overlaps counted once). */
export function charsetChars(cs: CustomCharset): Set<string> {
  const set = new Set<string>()
  for (const c of cs.classes) for (const ch of CLASS_CHARS[c]) set.add(ch)
  for (const ch of cs.extra) set.add(ch)
  return set
}

export type Charsets = readonly [CustomCharset, CustomCharset, CustomCharset, CustomCharset]

export function slotSize(s: Slot, charsets: Charsets): number {
  if (s.kind === 'literal') return 1
  if ((CUSTOM_CLASSES as readonly string[]).includes(s.cls)) {
    return charsetChars(charsets[Number(s.cls) - 1]!).size
  }
  return CLASS_SIZE[s.cls as BuiltinClass]
}

/** Custom charsets used by the slots (by index 0–3). */
export function usedCustom(slots: readonly Slot[]): number[] {
  const used = new Set<number>()
  for (const s of slots) {
    if (s.kind === 'class' && (CUSTOM_CLASSES as readonly string[]).includes(s.cls)) {
      used.add(Number(s.cls) - 1)
    }
  }
  return [...used].sort()
}

/** Problems that would make hashcat refuse the mask. */
export function maskProblems(slots: readonly Slot[], charsets: Charsets): string[] {
  const out: string[] = []
  if (slots.length === 0) out.push('The mask is empty.')
  for (const i of usedCustom(slots)) {
    if (!charsetDefined(charsets[i]))
      out.push(`?${i + 1} is used but custom charset -${i + 1} is empty.`)
  }
  return out
}

// ──────────────────────────────── keyspace ────────────────────────────────

export interface Increment {
  enabled: boolean
  min: number
  max: number
}

/** Product of slot sizes for the first `length` slots. */
export function keyspaceFor(
  slots: readonly Slot[],
  charsets: Charsets,
  length = slots.length,
): bigint {
  let k = 1n
  for (const s of slots.slice(0, length)) k *= BigInt(slotSize(s, charsets))
  return k
}

/** Clamp increment bounds to 1…slots.length. */
export function incrementRange(slots: readonly Slot[], inc: Increment): [number, number] {
  const n = slots.length
  const min = Math.min(Math.max(1, Math.floor(inc.min) || 1), n)
  const max = Math.min(Math.max(min, Math.floor(inc.max) || n), n)
  return [min, max]
}

/** Total keyspace; with increment, the sum over each length min…max. */
export function keyspace(slots: readonly Slot[], charsets: Charsets, inc?: Increment): bigint {
  if (slots.length === 0) return 0n
  if (!inc?.enabled) return keyspaceFor(slots, charsets)
  const [min, max] = incrementRange(slots, inc)
  let total = 0n
  for (let len = min; len <= max; len++) total += keyspaceFor(slots, charsets, len)
  return total
}

// ────────────────────────────── from example ──────────────────────────────

/**
 * `Summer2024!` → `?u?l?l?l?l?l?d?d?d?d?s`.
 * keepLetters: letters stay literal → `Summer?d?d?d?d?s`.
 */
export function maskFromExample(example: string, keepLetters = false): string {
  let out = ''
  for (const ch of example) {
    if (/[a-z]/.test(ch)) out += keepLetters ? ch : '?l'
    else if (/[A-Z]/.test(ch)) out += keepLetters ? ch : '?u'
    else if (/[0-9]/.test(ch)) out += '?d'
    else if (SYMBOLS.includes(ch)) out += '?s'
    else out += ch === '?' ? '??' : ch
  }
  return out
}

// ─────────────────────────────── .hcmask ───────────────────────────────

/** Escape commas for .hcmask fields. */
const hcEscape = (s: string): string => s.replace(/,/g, '\\,')

/**
 * One .hcmask line: `cs1,cs2,…,mask`. Charsets are positional, so every charset up to the
 * highest one used is written (unused ones in between as their serialisation or empty).
 */
export function hcmaskLine(mask: string, charsets: Charsets): string {
  const used = usedCustom(parseMask(mask))
  if (used.length === 0) return hcEscape(mask)
  const highest = Math.max(...used)
  const fields: string[] = []
  for (let i = 0; i <= highest; i++) fields.push(hcEscape(serializeCharset(charsets[i]!)))
  return [...fields, hcEscape(mask)].join(',')
}
