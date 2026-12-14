/**
 * End-to-end: generated scripts run in real shells with real hashcat.
 * Run with `npm run test:e2e` (needs hashcat, python3; bash ≥ 4 and/or zsh for paste tests).
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { deriveRules } from '../../src/engine/derive.ts'
import { passesPolicy } from '../../src/engine/policy.ts'
import { uniqueStacked } from '../../src/engine/rules.ts'
import { buildOutput } from '../../src/output/buildSteps.ts'
import { buildFileScript, buildPasteScript } from '../../src/output/buildScript.ts'
import { example53 } from '../helpers/states.ts'

const which = (cmd: string): string | null => {
  const r = spawnSync('/bin/sh', ['-c', `command -v ${cmd}`])
  return r.status === 0 ? r.stdout.toString().trim() : null
}
const hasHashcat = which('hashcat') !== null
const python = which('python3')

/** Interactive shells to paste into: bash ≥ 4 (Kali has 5.x) and zsh without any rc file. */
function pasteShells(): [string, string[]][] {
  const out: [string, string[]][] = []
  for (const b of ['/opt/homebrew/bin/bash', '/usr/local/bin/bash', '/usr/bin/bash', '/bin/bash']) {
    if (!existsSync(b)) continue
    const v = execFileSync(b, ['-c', 'echo ${BASH_VERSINFO[0]}']).toString().trim()
    if (Number(v) >= 4) {
      out.push([`bash ${v}`, [b, '--norc', '--noprofile', '-i']])
      break
    }
  }
  const zsh = which('zsh')
  if (zsh) out.push(['zsh -f', [zsh, '-f', '-i']])
  return out
}

const PASSWORD = 'Bell@2024!'

function scenario() {
  const s = example53()
  s.attack.modeOverride = null
  s.attack.ambiguousMode = 0
  s.attack.hashes = createHash('md5').update(PASSWORD).digest('hex')
  // Don't touch the user's potfile; keep results in cracked.txt.
  s.attack.potfileDisable = true
  s.attack.outfile = true
  s.attack.workload = 0
  const out = buildOutput(s)
  const rules = deriveRules(s)
  const expected = uniqueStacked(
    rules.words.words,
    rules.files.map((f) => f.lines),
  )
    .filter((c) => passesPolicy(c, s.policy))
    .sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)))
  return { s, out, expected }
}

function checkWorkdir(dir: string, expected: string[]): void {
  const wd = join(dir, 'ruleforge')
  expect(readFileSync(join(wd, 'words.list'), 'utf8')).toBe('bella\nlondon\n')
  expect(readFileSync(join(wd, 'case.rule'), 'utf8')).toBe(':\nc\nc sa@\nc so0\nc sa@ so0\n')
  expect(readFileSync(join(wd, 'policy.list'), 'utf8')).toBe(expected.join('\n') + '\n')
  expect(readFileSync(join(wd, 'cracked.txt'), 'utf8')).toContain(`:${PASSWORD}`)
}

describe.skipIf(!hasHashcat)('generated script with real hashcat', () => {
  const { out, expected } = scenario()

  it('the TS engine predicts a non-empty policy.list containing the password', () => {
    expect(expected).toContain(PASSWORD)
  })

  it('Download .sh runs with bash and cracks the hash', () => {
    const dir = mkdtempSync(join(tmpdir(), 'rf-e2e-file-'))
    writeFileSync(join(dir, 'ruleforge.sh'), buildFileScript(out.steps))
    execFileSync('bash', ['ruleforge.sh'], { cwd: dir, stdio: 'pipe', timeout: 180_000 })
    checkWorkdir(dir, expected)
  })

  for (const [name, argv] of python ? pasteShells() : []) {
    for (const bracket of ['0', '1']) {
      it(`Copy all pasted into interactive ${name} (${bracket === '1' ? 'bracketed paste' : 'typed'})`, () => {
        const dir = mkdtempSync(join(tmpdir(), 'rf-e2e-paste-'))
        writeFileSync(join(dir, 'paste.sh'), buildPasteScript(out.steps))
        const r = spawnSync(
          python!,
          [join(import.meta.dirname, '../helpers/pty_paste.py'), 'paste.sh', ...argv],
          {
            cwd: dir,
            env: { ...process.env, BRACKET: bracket, PASTE_TIMEOUT: '150', HISTFILE: '/dev/null' },
            stdio: ['ignore', 'pipe', 'pipe'],
            timeout: 200_000,
          },
        )
        const transcript = r.stdout.toString()
        expect(r.status, transcript.slice(-2000)).toBe(0)
        expect(transcript).not.toMatch(
          /command not found|event not found|parse error|no such event/,
        )
        checkWorkdir(dir, expected)
      })
    }
  }
})
