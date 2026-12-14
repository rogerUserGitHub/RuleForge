import { useEffect, useMemo, useRef, useState } from 'react'
import { countCandidates, type CountResult } from '../engine/count.ts'
import type { RuleSet } from '../engine/derive.ts'
import { EXACT_COUNT_LIMIT } from '../engine/estimate.ts'
import type { PolicyOptions } from '../engine/policy.ts'
import CountWorker from '../worker/count.worker.ts?worker&inline'
import type { CountRequest, CountResponse } from '../worker/count.worker.ts'

/** Without a worker (e.g. blocked on file://), count on the main thread only when small. */
const MAIN_THREAD_LIMIT = 200_000

export type CountState =
  | { status: 'counting' }
  | { status: 'done'; result: CountResult }
  | { status: 'tooBig' }
  | { status: 'error'; error: string }

let worker: Worker | null | undefined
let busy = false

function getWorker(): Worker | null {
  // A stale count still running would delay the new one: restart the worker instead.
  if (worker && busy) {
    worker.terminate()
    worker = undefined
    busy = false
  }
  if (worker !== undefined) return worker
  try {
    worker = new CountWorker()
  } catch {
    worker = null
  }
  return worker
}

const ZERO: CountState = { status: 'done', result: { total: 0, unique: 0, passing: 0 } }
const TOO_BIG: CountState = { status: 'tooBig' }
const COUNTING: CountState = { status: 'counting' }

/** Exact count (generate → dedupe → policy), debounced 300 ms, off the main thread. */
export function useExactCount(
  rules: RuleSet,
  policy: PolicyOptions | null,
  upperBound: number,
): CountState {
  // Recount only when the inputs actually change, not on every unrelated state update.
  const key = useMemo(
    () => JSON.stringify([rules.words.words, rules.files, policy]),
    [rules, policy],
  )
  const [result, setResult] = useState<{ key: string; state: CountState } | null>(null)
  const latest = useRef({ rules, policy })
  const seq = useRef(0)
  const eligible = upperBound > 0 && upperBound <= EXACT_COUNT_LIMIT

  useEffect(() => {
    latest.current = { rules, policy }
  })

  useEffect(() => {
    if (!eligible) return
    const id = ++seq.current
    const timer = setTimeout(() => {
      const { rules, policy } = latest.current
      const done = (state: CountState) => {
        if (seq.current === id) setResult({ key, state })
      }
      const w = getWorker()
      if (!w) {
        if (upperBound > MAIN_THREAD_LIMIT) return done(TOO_BIG)
        try {
          done({ status: 'done', result: countCandidates(rules.words.words, rules.files, policy) })
        } catch (e) {
          done({ status: 'error', error: String(e) })
        }
        return
      }
      const onMessage = (e: MessageEvent<CountResponse>) => {
        if (e.data.id !== id) return
        busy = false
        w.removeEventListener('message', onMessage)
        if (e.data.ok) {
          const { total, unique, passing } = e.data
          done({ status: 'done', result: { total, unique, passing } })
        } else done({ status: 'error', error: e.data.error })
      }
      w.addEventListener('message', onMessage)
      busy = true
      w.postMessage({
        id,
        words: rules.words.words,
        files: rules.files,
        policy,
      } satisfies CountRequest)
    }, 300)
    return () => clearTimeout(timer)
  }, [key, eligible, upperBound])

  if (upperBound === 0) return ZERO
  if (!eligible) return TOO_BIG
  return result?.key === key ? result.state : COUNTING
}
