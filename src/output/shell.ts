/**
 * Shell quoting helpers. Everything RuleForge emits must paste safely into an
 * interactive bash *or* zsh (Kali's default shell).
 */

/** Characters that never need quoting in bash/zsh when used as a plain word. */
const SAFE_WORD = /^[A-Za-z0-9_./:=@%+,-]+$/

/**
 * Single-quote a value for bash/zsh. `'` becomes `'\''`.
 * Inside single quotes nothing is special: `$`, backticks, `\`, `!` and newlines are literal.
 * (zsh/bash history expansion does not apply inside single quotes.)
 */
export function shq(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`
}

/**
 * Quote only when needed, so common values stay readable (`words.list`, `10.10.10.5`).
 * Values starting with `-` are quoted too so they can't be mistaken for flags in our output
 * (quoting doesn't stop a program from seeing a dash; callers must avoid that themselves).
 */
export function shArg(value: string): string {
  if (value !== '' && SAFE_WORD.test(value) && !value.startsWith('-') && !value.startsWith('=')) {
    return value
  }
  return shq(value)
}

export const HEREDOC_BASE = 'RF_EOF'

/** Pick a heredoc delimiter that no content line equals: RF_EOF, RF_EOF_2, RF_EOF_3, … */
export function pickDelimiter(lines: readonly string[]): string {
  const set = new Set(lines)
  if (!set.has(HEREDOC_BASE)) return HEREDOC_BASE
  for (let i = 2; ; i++) {
    const candidate = `${HEREDOC_BASE}_${i}`
    if (!set.has(candidate)) return candidate
  }
}

/** Split text into lines, dropping CR so files written on Linux have no `\r`. */
export function toLines(text: string): string[] {
  return text.replace(/\r\n?/g, '\n').split('\n')
}

/**
 * `cat > file <<'RF_EOF'` … `RF_EOF`. The quoted delimiter makes the body literal:
 * no parameter, command or arithmetic expansion, and backslashes are kept.
 * Each entry of `lines` must be a single line; embedded newlines are rejected.
 */
export function heredoc(filename: string, lines: readonly string[]): string {
  for (const line of lines) {
    if (line.includes('\n') || line.includes('\r')) {
      throw new Error(`heredoc line contains a newline: ${JSON.stringify(line)}`)
    }
  }
  const delim = pickDelimiter(lines)
  return [`cat > ${shArg(filename)} <<'${delim}'`, ...lines, delim].join('\n')
}
