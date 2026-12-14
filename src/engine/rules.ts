/**
 * A subset of the hashcat rule engine, used for the live preview and for counting.
 * Works on bytes (UTF-8), like hashcat: case functions only touch ASCII letters, and
 * `$X` / `^X` / `sXY` / `@X` take single bytes.
 *
 * Supported functions: `:` `l` `u` `c` `C` `t` `TN` `r` `d` `$X` `^X` `sXY` `@X` `[` `]`
 */

export type RuleFn =
  | { op: ':' | 'l' | 'u' | 'c' | 'C' | 't' | 'r' | 'd' | '[' | ']' }
  | { op: 'T'; pos: number }
  | { op: '$' | '^' | '@'; ch: number }
  | { op: 's'; from: number; to: number }

export interface ParsedRule {
  source: string
  fns: RuleFn[]
}

/** hashcat refuses rule lines with more functions than this. */
export const MAX_RULE_FUNCTIONS = 31

export class RuleParseError extends Error {
  readonly rule: string
  readonly offset: number
  constructor(message: string, rule: string, offset: number) {
    super(message)
    this.name = 'RuleParseError'
    this.rule = rule
    this.offset = offset
  }
}

const enc = new TextEncoder()
const dec = new TextDecoder('utf-8', { fatal: false })

export function toBytes(s: string): Uint8Array {
  return enc.encode(s)
}

export function fromBytes(b: Uint8Array | number[]): string {
  return dec.decode(b instanceof Uint8Array ? b : Uint8Array.from(b))
}

/** hashcat positions: 0-9 → 0-9, A-Z → 10-35. */
export function positionValue(byte: number): number | null {
  if (byte >= 0x30 && byte <= 0x39) return byte - 0x30
  if (byte >= 0x41 && byte <= 0x5a) return byte - 0x41 + 10
  return null
}

export function positionChar(pos: number): string {
  if (!Number.isInteger(pos) || pos < 0 || pos > 35) throw new RangeError(`position ${pos}`)
  return pos < 10 ? String(pos) : String.fromCharCode(0x41 + pos - 10)
}

/** Parse one rule line. Spaces between functions are ignored, as in hashcat. */
export function parseRule(line: string): ParsedRule {
  const b = toBytes(line)
  const fns: RuleFn[] = []
  let i = 0
  const need = (n: number, op: string): void => {
    if (i + n >= b.length) {
      throw new RuleParseError(`'${op}' needs ${n} argument byte(s)`, line, i)
    }
  }
  while (i < b.length) {
    const c = b[i]!
    const op = String.fromCharCode(c)
    switch (op) {
      case ' ':
        i++
        break
      case ':':
      case 'l':
      case 'u':
      case 'c':
      case 'C':
      case 't':
      case 'r':
      case 'd':
      case '[':
      case ']':
        fns.push({ op })
        i++
        break
      case 'T': {
        need(1, op)
        const pos = positionValue(b[i + 1]!)
        if (pos === null) throw new RuleParseError(`invalid position for 'T'`, line, i + 1)
        fns.push({ op: 'T', pos })
        i += 2
        break
      }
      case '$':
      case '^':
      case '@':
        need(1, op)
        fns.push({ op, ch: b[i + 1]! })
        i += 2
        break
      case 's':
        need(2, op)
        fns.push({ op: 's', from: b[i + 1]!, to: b[i + 2]! })
        i += 3
        break
      default:
        throw new RuleParseError(`unsupported rule function '${op}'`, line, i)
    }
  }
  return { source: line, fns }
}

/** Validation for the UI: parse errors and hashcat's function-count limit. */
export function validateRule(line: string): string | null {
  try {
    const { fns } = parseRule(line)
    if (fns.length > MAX_RULE_FUNCTIONS) {
      return `${fns.length} functions; hashcat allows at most ${MAX_RULE_FUNCTIONS} per line`
    }
    return null
  } catch (e) {
    return e instanceof Error ? e.message : String(e)
  }
}

const isLower = (c: number): boolean => c >= 0x61 && c <= 0x7a
const isUpper = (c: number): boolean => c >= 0x41 && c <= 0x5a
const lower = (c: number): number => (isUpper(c) ? c + 0x20 : c)
const upper = (c: number): number => (isLower(c) ? c - 0x20 : c)
const toggle = (c: number): number => (isLower(c) ? c - 0x20 : isUpper(c) ? c + 0x20 : c)

/** Apply parsed functions to a byte array, left to right. */
export function applyFns(word: Uint8Array | number[], fns: readonly RuleFn[]): number[] {
  let w = Array.from(word)
  for (const fn of fns) {
    switch (fn.op) {
      case ':':
        break
      case 'l':
        w = w.map(lower)
        break
      case 'u':
        w = w.map(upper)
        break
      case 'c':
        w = w.map((ch, i) => (i === 0 ? upper(ch) : lower(ch)))
        break
      case 'C':
        w = w.map((ch, i) => (i === 0 ? lower(ch) : upper(ch)))
        break
      case 't':
        w = w.map(toggle)
        break
      case 'T':
        if (fn.pos < w.length) w[fn.pos] = toggle(w[fn.pos]!)
        break
      case 'r':
        w.reverse()
        break
      case 'd':
        w = w.concat(w)
        break
      case '$':
        w.push(fn.ch)
        break
      case '^':
        w.unshift(fn.ch)
        break
      case '@':
        w = w.filter((ch) => ch !== fn.ch)
        break
      case 's':
        w = w.map((ch) => (ch === fn.from ? fn.to : ch))
        break
      case '[':
        w.shift()
        break
      case ']':
        w.pop()
        break
    }
  }
  return w
}

export function applyRule(word: string, rule: string | ParsedRule): string {
  const parsed = typeof rule === 'string' ? parseRule(rule) : rule
  return fromBytes(applyFns(toBytes(word), parsed.fns))
}

/**
 * Stack rule files like `hashcat -r a.rule -r b.rule`: every combination of one line
 * from each file, applied in file order. Yields candidates (with duplicates).
 * Iteration order: word → file1 line → file2 line → …
 */
export function* applyStacked(
  words: Iterable<string>,
  ruleFiles: readonly (readonly string[])[],
): Generator<string> {
  const parsedFiles = ruleFiles.map((f) => f.map((r) => parseRule(r).fns))
  const combos: RuleFn[][] = parsedFiles.reduce<RuleFn[][]>(
    (acc, file) => acc.flatMap((prefix) => file.map((fns) => prefix.concat(fns))),
    [[]],
  )
  for (const word of words) {
    const wb = toBytes(word)
    for (const fns of combos) yield fromBytes(applyFns(wb, fns))
  }
}

/** Unique candidates in first-seen order. */
export function uniqueStacked(
  words: Iterable<string>,
  ruleFiles: readonly (readonly string[])[],
): string[] {
  return [...new Set(applyStacked(words, ruleFiles))]
}
