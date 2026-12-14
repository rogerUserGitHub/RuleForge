/**
 * Exact candidate counts (generate → dedupe → policy), like
 * `hashcat --stdout | sort -u | grep …`. Runs in a Web Worker for big inputs.
 */
import type { RuleSet } from './derive.ts'
import { passesPolicy, type PolicyOptions } from './policy.ts'
import { applyFns, fromBytes, parseRule, toBytes, type RuleFn } from './rules.ts'

export interface CountResult {
  /** Candidates before dedupe (words × rules). */
  total: number
  unique: number
  passing: number
}

function combos(files: RuleSet['files']): RuleFn[][] {
  return files
    .map((f) => f.lines.map((l) => parseRule(l).fns))
    .reduce<RuleFn[][]>((acc, file) => acc.flatMap((p) => file.map((fns) => p.concat(fns))), [[]])
}

export function countCandidates(
  words: readonly string[],
  files: RuleSet['files'],
  policy: PolicyOptions | null,
): CountResult {
  const all = combos(files)
  const seen = new Set<string>()
  let passing = 0
  for (const w of words) {
    const wb = toBytes(w)
    for (const fns of all) {
      const c = fromBytes(applyFns(wb, fns))
      if (seen.has(c)) continue
      seen.add(c)
      if (policy === null || passesPolicy(c, policy)) passing++
    }
  }
  return { total: words.length * all.length, unique: seen.size, passing }
}

export interface PreviewCandidate {
  text: string
  passes: boolean
}

/** All unique candidates for one word, in rule order. */
export function previewWord(
  word: string,
  files: RuleSet['files'],
  policy: PolicyOptions | null,
): PreviewCandidate[] {
  const wb = toBytes(word)
  const seen = new Set<string>()
  const out: PreviewCandidate[] = []
  for (const fns of combos(files)) {
    const c = fromBytes(applyFns(wb, fns))
    if (seen.has(c)) continue
    seen.add(c)
    out.push({ text: c, passes: policy === null || passesPolicy(c, policy) })
  }
  return out
}
