import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { heredoc, pickDelimiter, shArg, shq, toLines } from '../src/output/shell.ts'

const SHELLS = ['/bin/bash', '/bin/zsh'].filter((s) => existsSync(s))

/** Run a script in a real shell inside a fresh temp dir; return the dir. */
function run(shell: string, script: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'rf-sh-'))
  execFileSync(shell, ['-c', script], { cwd: dir })
  return dir
}

function echoed(shell: string, value: string): string {
  return execFileSync(shell, ['-c', `printf '%s' ${shq(value)}`]).toString('utf8')
}

const NASTY = [
  "it's",
  '$(id)',
  '`id`',
  '$HOME',
  'a!b',
  '!!',
  'back\\slash',
  'multi\nline',
  "'",
  "''",
  '',
  ' leading and trailing ',
  'tab\there',
  '*?[glob]',
  '-rf',
  '"double"',
  'Café ☕',
]

describe('shq', () => {
  it("escapes a single quote as '\\''", () => {
    expect(shq("it's")).toBe("'it'\\''s'")
  })

  it('wraps everything else literally', () => {
    expect(shq('$(id)')).toBe("'$(id)'")
    expect(shq('')).toBe("''")
  })

  for (const shell of SHELLS) {
    it(`round-trips nasty values unchanged in ${shell}`, () => {
      for (const v of NASTY) expect(echoed(shell, v)).toBe(v)
    })
  }
})

describe('shArg', () => {
  it('leaves safe words bare', () => {
    expect(shArg('words.list')).toBe('words.list')
    expect(shArg('10.10.10.5')).toBe('10.10.10.5')
    expect(shArg('http://target.htb/login')).toBe('http://target.htb/login')
  })

  it('quotes anything else', () => {
    expect(shArg('my file')).toBe("'my file'")
    expect(shArg('-rf')).toBe("'-rf'")
    expect(shArg('')).toBe("''")
    expect(shArg('a$b')).toBe("'a$b'")
  })
})

describe('heredoc', () => {
  it('uses a quoted RF_EOF delimiter', () => {
    expect(heredoc('case.rule', [':', 'c'])).toBe("cat > case.rule <<'RF_EOF'\n:\nc\nRF_EOF")
  })

  it('switches delimiter when a line equals it', () => {
    expect(pickDelimiter(['RF_EOF'])).toBe('RF_EOF_2')
    expect(pickDelimiter(['RF_EOF', 'RF_EOF_2'])).toBe('RF_EOF_3')
    expect(pickDelimiter([' RF_EOF'])).toBe('RF_EOF')
    expect(heredoc('x', ['RF_EOF'])).toContain("<<'RF_EOF_2'")
  })

  it('quotes odd filenames', () => {
    expect(heredoc('my list.txt', [])).toBe("cat > 'my list.txt' <<'RF_EOF'\nRF_EOF")
  })

  it('rejects lines with newlines', () => {
    expect(() => heredoc('x', ['a\nb'])).toThrow()
  })

  const content = [
    ':',
    '$!',
    '$$',
    '$2 $0 $2 $4 $!',
    '^4 ^2 ^0 ^2',
    '`id`',
    '$(whoami)',
    '\\n back\\slash \\',
    '!! !$ !-1',
    'RF_EOF',
    'it\'s "quoted"',
    '$ ',
    '',
    'Café',
  ]

  for (const shell of SHELLS) {
    it(`writes content byte-exact in ${shell}`, () => {
      const dir = run(shell, heredoc('out.rule', content))
      expect(readFileSync(join(dir, 'out.rule'), 'utf8')).toBe(content.join('\n') + '\n')
    })
  }
})

describe('toLines', () => {
  it('normalises CRLF and CR', () => {
    expect(toLines('a\r\nb\rc\n')).toEqual(['a', 'b', 'c', ''])
  })
})
