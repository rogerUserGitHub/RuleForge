import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { buildOutput, type Output } from '../output/buildSteps.ts'
import { decodeShare, hasShareHash } from '../share.ts'
import { defaultState, mergeState, type AppState } from '../state.ts'

const STORAGE_KEY = 'ruleforge:state:v1'
const PREFS_KEY = 'ruleforge:prefs:v1'

type Action =
  { type: 'update'; fn: (draft: AppState) => void } | { type: 'replace'; state: AppState }

function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'update': {
      const draft = structuredClone(state)
      action.fn(draft)
      return draft
    }
    case 'replace':
      return action.state
  }
}

interface Prefs {
  autosave: boolean
  theme: 'dark' | 'light'
}

function readJson(key: string): unknown {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* storage unavailable (private mode, blocked): ignore */
  }
}

function loadPrefs(): Prefs {
  const p = readJson(PREFS_KEY) as Partial<Prefs> | null
  return {
    autosave: p?.autosave !== false,
    theme: p?.theme === 'dark' ? 'dark' : 'light',
  }
}

function initialState(prefs: Prefs): AppState {
  const base = defaultState()
  if (!prefs.autosave) return base
  const saved = readJson(STORAGE_KEY)
  return saved ? mergeState(base, saved) : base
}

export interface Store {
  state: AppState
  output: Output
  update: (fn: (draft: AppState) => void) => void
  replace: (s: AppState) => void
  reset: () => void
  prefs: Prefs
  setPrefs: (p: Partial<Prefs>) => void
  notice: string | null
  setNotice: (n: string | null) => void
}

const Ctx = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefsState] = useState(loadPrefs)
  const [state, dispatch] = useReducer(reducer, prefs, initialState)
  const [notice, setNotice] = useState<string | null>(null)
  const output = useMemo(() => buildOutput(state), [state])
  const loadedShare = useRef(false)

  const update = useCallback((fn: (d: AppState) => void) => dispatch({ type: 'update', fn }), [])
  const replace = useCallback((s: AppState) => dispatch({ type: 'replace', state: s }), [])
  const reset = useCallback(() => {
    dispatch({ type: 'replace', state: defaultState() })
    setNotice('Reset to defaults.')
  }, [])

  const setPrefs = useCallback((p: Partial<Prefs>) => {
    setPrefsState((old) => {
      const next = { ...old, ...p }
      writeJson(PREFS_KEY, next)
      if (!next.autosave) writeJson(STORAGE_KEY, null)
      return next
    })
  }, [])

  // Share link in the URL fragment wins over saved state.
  useEffect(() => {
    if (loadedShare.current || !hasShareHash()) return
    loadedShare.current = true
    void decodeShare(location.hash).then((s) => {
      if (s) {
        replace(s)
        setNotice('Loaded a shared config.')
      } else setNotice('The share link could not be read.')
      history.replaceState(null, '', location.pathname + location.search)
    })
  }, [replace])

  // Autosave (debounced).
  useEffect(() => {
    if (!prefs.autosave) return
    const t = setTimeout(() => writeJson(STORAGE_KEY, state), 400)
    return () => clearTimeout(t)
  }, [state, prefs.autosave])

  useEffect(() => {
    document.documentElement.dataset.theme = prefs.theme
  }, [prefs.theme])

  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), 4000)
    return () => clearTimeout(t)
  }, [notice])

  const value = useMemo<Store>(
    () => ({
      state,
      output,
      update,
      replace,
      reset,
      prefs,
      setPrefs,
      notice,
      setNotice,
    }),
    [state, output, update, replace, reset, prefs, setPrefs, notice],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useStore(): Store {
  const s = useContext(Ctx)
  if (!s) throw new Error('useStore outside StoreProvider')
  return s
}
