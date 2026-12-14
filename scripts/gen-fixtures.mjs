#!/usr/bin/env node
// Regenerate tests/fixtures/ from a real hashcat. Run: npm run fixtures
// Requires `hashcat` on PATH (`--stdout` needs no GPU). Commit the results.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const root = new URL('..', import.meta.url).pathname
const fx = join(root, 'tests/fixtures')
mkdirSync(fx, { recursive: true })
const tmp = mkdtempSync(join(tmpdir(), 'rf-fx-'))

// hashcat writes candidates with a trailing space as $HEX[..]; disable that so outputs are raw.
const hashcat = (args) =>
  execFileSync('hashcat', [...args, '--stdout', '--outfile-autohex-disable', '--quiet'], {
    cwd: tmp,
    maxBuffer: 256 * 1024 * 1024,
  })
    .toString('utf8')
    .split('\n')
    .filter((l, i, a) => !(l === '' && i === a.length - 1))

const version = execFileSync('hashcat', ['--version']).toString().trim()

// 1. Single rules: every supported function, applied to tricky words.
const words = readFileSync(join(fx, 'ops.words'), 'utf8').split('\n').filter(Boolean)
const rules = readFileSync(join(fx, 'ops.rule'), 'utf8')
  .split('\n')
  .filter((l) => l !== '')
writeFileSync(join(tmp, 'w.list'), words.join('\n') + '\n')
const cases = []
for (const rule of rules) {
  writeFileSync(join(tmp, 'r.rule'), rule + '\n')
  const out = hashcat(['w.list', '-r', 'r.rule'])
  if (out.length !== words.length) {
    throw new Error(`rule ${JSON.stringify(rule)}: ${out.length} outputs for ${words.length} words`)
  }
  cases.push({ rule, outputs: out })
}
writeFileSync(
  join(fx, 'ops.expected.json'),
  JSON.stringify({ hashcat: version, words, cases }, null, 2) + '\n',
)

// 2. Stacked rule files (cheat-sheet toolbox + spec §5.3 example), sorted unique like `sort -u`.
for (const name of ['toolbox', 'example53']) {
  const out = hashcat(
    [`${name}.words`, '-r', `${name}.case.rule`, '-r', `${name}.suffix.rule`].map((f) =>
      f.startsWith('-') ? f : join(fx, f),
    ),
  )
  const sorted = [...new Set(out)].sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)))
  writeFileSync(join(fx, `${name}.expected.txt`), sorted.join('\n') + '\n')
  console.log(`${name}: ${out.length} candidates, ${sorted.length} unique`)
}
console.log(`ops: ${cases.length} rules × ${words.length} words (${version})`)
