/**
 * AppState → the concrete word list and rule files (shared by output, preview and the worker).
 */
import { findMode } from '../data/hashModes.ts'
import type { AppState } from '../state.ts'
import { generateCaseRules, generateSuffixRules } from './generateRules.ts'
import { analyzeHashes, type HashAnalysis } from './hashid.ts'
import { toBytes } from './rules.ts'
import { buildBaseWords, type BaseWords } from './wordlist.ts'

export type RuleFileName = 'case.rule' | 'prefix.rule' | 'suffix.rule'

export interface RuleFile {
  name: RuleFileName
  lines: string[]
}

export interface RuleSet {
  words: BaseWords
  /** In stacking order: case, prefix, suffix. */
  files: RuleFile[]
  warnings: { step: 'words' | 'case' | 'suffix'; text: string }[]
}

export function deriveRules(s: AppState): RuleSet {
  const warnings: RuleSet['warnings'] = []
  const words = buildBaseWords(s.words)
  if (words.withSpaces.length > 0) {
    warnings.push({
      step: 'words',
      text: `${words.withSpaces.length} word(s) contain spaces. That's legal (each line is one candidate), just make sure it's intended.`,
    })
  }

  const c = generateCaseRules(s.case)
  for (const w of c.warnings) warnings.push({ step: 'case', text: w })
  let caseLines = c.lines
  if (caseLines.length === 0) {
    caseLines = [':']
    warnings.push({
      step: 'case',
      text: 'No case rules selected; case.rule gets a single ":" (keep as is).',
    })
  }

  const p = generateSuffixRules(s.suffix)
  for (const w of p.warnings) warnings.push({ step: 'suffix', text: w })
  const files: RuleFile[] = [{ name: 'case.rule', lines: caseLines }]
  for (const [name, lines] of [
    ['prefix.rule', p.prefix],
    ['suffix.rule', p.suffix],
  ] as const) {
    if (lines === null) continue
    if (lines.length === 0) {
      warnings.push({ step: 'suffix', text: `Nothing selected; ${name} gets a single ":" line.` })
      files.push({ name, lines: [':'] })
    } else files.push({ name, lines })
  }
  return { words, files, warnings }
}

/** Upper bound before dedupe and policy: words × lines × lines … */
export function upperBoundOf(r: RuleSet): number {
  return r.files.reduce((n, f) => n * f.lines.length, r.words.words.length)
}

/** Bytes a rule line adds ($X / ^X count). */
function addedBytes(rule: string): number {
  return (rule.match(/[$^]./g) ?? []).length
}

/** Rough longest candidate (for the -O length warning). */
export function longestCandidate(r: RuleSet): number {
  const word = Math.max(0, ...r.words.words.map((w) => toBytes(w).length))
  return r.files.reduce((n, f) => n + Math.max(0, ...f.lines.map(addedBytes)), word)
}

/** Could any candidate end in a space? Then hashcat --stdout would write $HEX[…]. */
export function mayProduceTrailingSpace(r: RuleSet): boolean {
  return (
    r.words.words.some((w) => w.includes(' ')) ||
    r.files.some((f) => f.lines.some((l) => /[$^] /.test(l)))
  )
}

// ─────────────────────────────── hash mode ───────────────────────────────

export interface HashResolution {
  analysis: HashAnalysis
  mode: number
  source: 'manual' | 'detected' | 'ambiguous' | 'default'
  username: boolean
  slow: boolean
}

export function resolveHash(s: AppState): HashResolution {
  const analysis = analyzeHashes(s.attack.hashes)
  let mode: number
  let source: HashResolution['source']
  if (s.attack.modeOverride !== null) {
    mode = s.attack.modeOverride
    source = 'manual'
  } else if (analysis.format === 'secretsdump') {
    mode = 1000
    source = 'detected'
  } else if (analysis.ambiguous && analysis.modes.length === 0) {
    mode = s.attack.ambiguousMode
    source = 'ambiguous'
  } else if (analysis.suggested !== null) {
    mode = analysis.suggested
    source = 'detected'
  } else {
    mode = analysis.modes[0] ?? 0
    source = analysis.modes.length > 0 ? 'detected' : 'default'
  }
  return {
    analysis,
    mode,
    source,
    username: analysis.needsUsername,
    slow: findMode(mode)?.slow ?? false,
  }
}
