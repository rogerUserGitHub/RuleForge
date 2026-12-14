import { createContext, useContext, type ReactNode } from 'react'
import { policyFilters } from '../engine/policy.ts'
import { useStore } from './store.tsx'
import { useExactCount, type CountState } from './useExactCount.ts'

export interface Counts {
  upperBound: number
  exact: CountState
  /** Is the policy filter applied to what gets attacked? */
  filtered: boolean
  /** Best number for the list that gets attacked (exact when known, else the upper bound). */
  candidates: number
  exactKnown: boolean
}

const Ctx = createContext<Counts | null>(null)

/** Computes Mode A candidate counts once (one worker job) for the whole app. */
export function CountsProvider({ children }: { children: ReactNode }) {
  const { state, output } = useStore()
  const active = state.mode === 'wordlist'
  const filtering = state.attack.ruleMode !== 'onTheFly' || state.attack.target === 'online'
  const policy = filtering && policyFilters(state.policy).length > 0 ? state.policy : null
  const exact = useExactCount(output.rules, policy, active ? output.upperBound : 0)
  const candidates =
    exact.status === 'done' && active
      ? policy
        ? exact.result.passing
        : exact.result.unique
      : output.upperBound
  return (
    <Ctx.Provider
      value={{
        upperBound: output.upperBound,
        exact,
        filtered: policy !== null,
        candidates,
        exactKnown: exact.status === 'done',
      }}
    >
      {children}
    </Ctx.Provider>
  )
}

export function useCounts(): Counts {
  const c = useContext(Ctx)
  if (!c) throw new Error('useCounts outside CountsProvider')
  return c
}
