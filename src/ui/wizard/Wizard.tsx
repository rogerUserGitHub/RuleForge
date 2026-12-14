import { useEffect, useRef } from 'react'
import { findMode } from '../../data/hashModes.ts'
import { LEET_SUBS } from '../../engine/generateRules.ts'
import { describePolicy } from '../../engine/policy.ts'
import { WIZARD_STEPS, sprayTool, type AppState, type WizardStep } from '../../state.ts'
import type { Output } from '../../output/buildSteps.ts'
import { useStore } from '../store.tsx'
import { StepAttack } from './StepAttack.tsx'
import { StepCase } from './StepCase.tsx'
import { StepPolicy } from './StepPolicy.tsx'
import { StepRun } from './StepRun.tsx'
import { StepSuffix } from './StepSuffix.tsx'
import { StepTarget } from './StepTarget.tsx'
import { StepWords } from './StepWords.tsx'

const TITLES: Record<WizardStep, string> = {
  target: 'Target & hash',
  words: 'Base words',
  case: 'Case & leetspeak → case.rule',
  suffix: 'Suffixes & prefixes → suffix.rule',
  policy: 'Password policy → policy.list',
  attack: 'Attack',
  run: 'Run it',
}

function summary(step: WizardStep, s: AppState, o: Output): string {
  const rulesOf = (n: string) => o.rules.files.find((f) => f.name === n)?.lines.length ?? 0
  switch (step) {
    case 'target':
      if (s.attack.target === 'online') return `online · ${s.attack.online.protocol}`
      return `-m ${o.hash.mode} ${findMode(o.hash.mode)?.name ?? ''}`.trim()
    case 'words':
      return `${o.rules.words.words.length} words${s.words.cewl.enabled ? ' + CeWL' : ''}`
    case 'case': {
      const letters = [
        ...new Set(LEET_SUBS.filter((l) => s.case.leet.includes(l.id)).map((l) => l.from)),
      ]
      return `${rulesOf('case.rule')} rules${letters.length ? ` · leet: ${letters.join(',')}` : ''}`
    }
    case 'suffix':
      return o.rules.files
        .filter((f) => f.name !== 'case.rule')
        .map((f) => `${f.lines.length} ${f.name === 'prefix.rule' ? 'prefix' : 'suffix'}`)
        .join(' · ')
    case 'policy':
      return describePolicy(s.policy)
    case 'attack':
      if (s.attack.target === 'online')
        return `${sprayTool(s.attack.online)} ${s.attack.online.protocol}`
      return s.attack.ruleMode === 'onTheFly' ? 'rules on the fly' : 'pre-generated list'
    case 'run':
      return `${o.steps.length} steps`
  }
}

const STEP_COMPONENTS: Record<WizardStep, () => React.JSX.Element> = {
  target: StepTarget,
  words: StepWords,
  case: StepCase,
  suffix: StepSuffix,
  policy: StepPolicy,
  attack: StepAttack,
  run: StepRun,
}

export function Wizard() {
  const { state, update, output } = useStore()
  const index = WIZARD_STEPS.findIndex((s) => s.id === state.step)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const first = useRef(true)
  const go = (step: WizardStep) => update((d) => void (d.step = step))
  const Current = STEP_COMPONENTS[state.step]
  const warnCount = (step: WizardStep) =>
    output.warnings.filter((w) => w.step === step && w.level !== 'info').length

  // Move focus to the new step's heading (keyboard / screen-reader users), not on first render.
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    headingRef.current?.focus()
  }, [state.step])

  return (
    <div className="wizard">
      <nav className="stepper" aria-label="Steps">
        <ol>
          {WIZARD_STEPS.map((s, i) => {
            const w = warnCount(s.id)
            return (
              <li key={s.id}>
                <button
                  type="button"
                  className={`stepper-item${s.id === state.step ? ' current' : ''}${i < index ? ' done' : ''}`}
                  aria-current={s.id === state.step ? 'step' : undefined}
                  onClick={() => go(s.id)}
                >
                  <span className="stepper-num">{i + 1}</span>
                  <span className="stepper-text">
                    <span className="stepper-label">
                      {s.label}
                      {w > 0 && (
                        <span className="stepper-warn" title={`${w} warning(s)`}>
                          !
                        </span>
                      )}
                    </span>
                    <span className="stepper-summary">{summary(s.id, state, output)}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
      </nav>

      <div className="step-body">
        <h2 className="step-title" tabIndex={-1} ref={headingRef}>
          <span className="step-title-num">{index + 1}</span> {TITLES[state.step]}
        </h2>
        <Current />
        <div className="step-nav">
          <button
            type="button"
            className="btn"
            disabled={index === 0}
            onClick={() => go(WIZARD_STEPS[index - 1]!.id)}
          >
            ◀ Back
          </button>
          {index < WIZARD_STEPS.length - 1 && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => go(WIZARD_STEPS[index + 1]!.id)}
            >
              Next: {WIZARD_STEPS[index + 1]!.label} ▶
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
