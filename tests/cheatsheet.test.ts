import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { generateCaseRules, generateSuffixRules } from '../src/engine/generateRules.ts'
import { validateRule } from '../src/engine/rules.ts'
import { toolbox as toolboxSettings } from './helpers/toolbox.ts'

const FX = join(import.meta.dirname, 'fixtures')
const lines = (name: string): string[] =>
  readFileSync(join(FX, name), 'utf8')
    .split('\n')
    .filter((l) => l !== '')

describe('Cheat-sheet toolbox files', () => {
  // The fixture files were written by the cheat sheet's own printf/for-loop script.
  const toolbox = toolboxSettings(2026)

  it('emits only valid rules', () => {
    for (const r of [
      ...generateCaseRules(toolbox.case).lines,
      ...generateSuffixRules(toolbox.suffix).suffix!,
    ])
      expect(validateRule(r), r).toBeNull()
  })

  it('case.rule = the 8 cheat-sheet lines, in order', () => {
    const r = generateCaseRules(toolbox.case)
    expect(r.lines).toHaveLength(8)
    expect(r.lines).toEqual(lines('toolbox.case.rule'))
  })

  it('suffix.rule = the 366 cheat-sheet lines, in order', () => {
    const r = generateSuffixRules(toolbox.suffix)
    expect(r.prefix).toBeNull()
    expect(r.suffix).toHaveLength(366)
    expect(r.suffix).toEqual(lines('toolbox.suffix.rule'))
  })

  it('does not depend on the current year', () => {
    const later = toolboxSettings(2031)
    expect(generateSuffixRules(later.suffix).suffix).toEqual(lines('toolbox.suffix.rule'))
  })
})
