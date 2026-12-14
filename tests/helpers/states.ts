import { defaultState, type AppState } from '../../src/state.ts'

/** The spec §5.3 example: bella, london; keep + c; leet a@ o0; ! ; years 2023–2024 (+!); 8+ upper lower digit; -m 0. */
export function example53(): AppState {
  const s = defaultState(2026)
  s.words.text = 'bella\nlondon'
  s.case.leet = ['a@', 'o0']
  s.suffix.symbols = ['!']
  s.suffix.numbers.enabled = false
  s.suffix.years = { enabled: true, from: 2023, to: 2024, digits: 'four' }
  s.suffix.yearSymbol = true
  s.attack.modeOverride = 0
  return s
}
