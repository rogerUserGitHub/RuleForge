/// <reference lib="webworker" />
import { countCandidates } from '../engine/count.ts'
import type { RuleSet } from '../engine/derive.ts'
import type { PolicyOptions } from '../engine/policy.ts'

export interface CountRequest {
  id: number
  words: string[]
  files: RuleSet['files']
  policy: PolicyOptions | null
}

export type CountResponse =
  | { id: number; ok: true; total: number; unique: number; passing: number }
  | { id: number; ok: false; error: string }

self.onmessage = (e: MessageEvent<CountRequest>) => {
  const { id, words, files, policy } = e.data
  try {
    const r = countCandidates(words, files, policy)
    self.postMessage({ id, ok: true, ...r } satisfies CountResponse)
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err) } satisfies CountResponse)
  }
}
