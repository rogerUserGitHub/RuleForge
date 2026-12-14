/**
 * The cheat sheet's "toolbox" rule files expressed as RuleForge settings. Used to prove the
 * generator reproduces the cheat sheet byte for byte (tests/fixtures/toolbox.*, written by the
 * cheat sheet's own printf/for-loop script).
 */
import {
  DEFAULT_CASE,
  defaultSuffix,
  type CaseOptions,
  type SuffixOptions,
} from '../../src/engine/generateRules.ts'

export function toolbox(currentYear: number): { case: CaseOptions; suffix: SuffixOptions } {
  return {
    case: {
      ...DEFAULT_CASE,
      keep: true,
      capitalize: true,
      upper: true,
      leet: [],
      custom: ['c sa@', 'c so0', 'c sa@ so0', 'c se3', 'c sa@ so0 se3 si1'],
    },
    suffix: {
      ...defaultSuffix(currentYear),
      includeNothing: true,
      symbols: ['!', '@', '#', '$', '?', '*'],
      numbers: { enabled: true, from: 0, to: 99, pad: 'none' },
      years: { enabled: true, from: 1990, to: 2026, digits: 'four' },
      yearSymbol: true,
      numberSymbol: false,
      dates: [],
      custom: [],
      position: 'append',
    },
  }
}
