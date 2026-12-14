/**
 * AppState → Step[]: the paste-ready commands, one step per file / action.
 */
import { findMode } from '../data/hashModes.ts'
import {
  deriveRules,
  longestCandidate,
  mayProduceTrailingSpace,
  resolveHash,
  upperBoundOf,
  type HashResolution,
  type RuleSet,
} from '../engine/derive.ts'
import { formatExact } from '../engine/estimate.ts'
import {
  charsetDefined,
  hcmaskLine,
  incrementRange,
  maskProblems,
  parseMask,
  serializeCharset,
  usedCustom,
  type Slot,
} from '../engine/mask.ts'
import { buildPolicyCommand, policyFilters } from '../engine/policy.ts'
import { parseWordText } from '../engine/wordlist.ts'
import { sprayTool, type AppState, type WizardStep } from '../state.ts'
import { heredoc, shArg, shq } from './shell.ts'

export interface Cmd {
  text: string
  /** A non-zero exit is expected/harmless (hashcat exhausted, grep no match): `|| true` in scripts. */
  mayFail?: boolean
}

export type StepId =
  | 'workdir'
  | 'cewl'
  | 'words'
  | 'case.rule'
  | 'prefix.rule'
  | 'suffix.rule'
  | 'generate'
  | 'filter'
  | 'hash'
  | 'users'
  | 'hcmask'
  | 'crack'
  | 'spray'
  | 'show'

export interface Step {
  id: StepId
  title: string
  commands: Cmd[]
  /** One-line explanation shown under the card. */
  note?: string
  /** Wizard step this belongs to (for showing it inline). */
  wizard: WizardStep | 'mask'
}

export type WarningLevel = 'info' | 'warn' | 'danger'

export interface Warning {
  step: WizardStep | 'mask' | 'general'
  level: WarningLevel
  text: string
}

export interface Output {
  steps: Step[]
  warnings: Warning[]
  rules: RuleSet
  hash: HashResolution
  /** List the crack/spray step reads (policy.list / mut.list / words.list). */
  attackList: string
  upperBound: number
}

export const stepCode = (s: Step): string => s.commands.map((c) => c.text).join('\n')

/** -O limits candidate length to about this many bytes for fast hashes. */
export const OPTIMIZED_MAX_LEN = 31

function hashcatOptions(s: AppState, h: HashResolution): string[] {
  const a = s.attack
  const out: string[] = []
  if (h.username) out.push('--username')
  if (a.optimized) out.push('-O')
  if (a.workload > 0) out.push(`-w ${a.workload}`)
  if (a.force) out.push('--force')
  if (a.outfile) out.push('-o cracked.txt')
  if (a.status) out.push('--status')
  if (a.potfileDisable) out.push('--potfile-disable')
  return out
}

const join = (...parts: (string | false | undefined | null)[]): string =>
  parts.filter((p): p is string => typeof p === 'string' && p !== '').join(' ')

// ─────────────────────────────── shared steps ───────────────────────────────

function workdirStep(s: AppState): Step {
  const dir = s.workdir.trim() || 'ruleforge'
  return {
    id: 'workdir',
    title: 'Workdir',
    wizard: 'target',
    commands: [{ text: `mkdir -p ${shArg(dir)} && cd ${shArg(dir)}` }],
    note: 'All files are created in this folder.',
  }
}

function hashStep(s: AppState, h: HashResolution, warnings: Warning[]): Step | null {
  const a = h.analysis
  if (a.unknown.length > 0) {
    warnings.push({
      step: 'target',
      level: 'warn',
      text: `${a.unknown.length} line(s) not recognised as a hash and left out: ${a.unknown.slice(0, 2).join(', ')}${a.unknown.length > 2 ? ' …' : ''}`,
    })
  }
  if (a.otherFormat.length > 0) {
    warnings.push({
      step: 'target',
      level: 'warn',
      text: `${a.otherFormat.length} line(s) are in a different format than the first hash and were left out. Crack them separately.`,
    })
  }
  if (a.modes.length > 1 && s.attack.modeOverride === null) {
    warnings.push({
      step: 'target',
      level: 'warn',
      text: `Hashes of different types (${a.modes.join(', ')}). hashcat cracks one mode at a time; using -m ${h.mode}.`,
    })
  }
  if (a.locked > 0) {
    warnings.push({
      step: 'target',
      level: 'info',
      text: `${a.locked} locked/empty shadow account(s) skipped.`,
    })
  }
  if (a.lines.length === 0) {
    warnings.push({
      step: 'target',
      level: 'info',
      text: 'No hashes pasted: the commands read hash.txt, so create it yourself (one hash per line).',
    })
    return null
  }
  const raws = a.lines.map((l) => l.raw)
  const commands: Cmd[] = []
  let note: string
  switch (a.format) {
    case 'shadow':
      commands.push({ text: heredoc('shadow.txt', raws) })
      commands.push({ text: `grep '\\$' shadow.txt | cut -d: -f1,2 > hash.txt` })
      note =
        'Shadow lines cut to user:hash (hashcat rejects the extra fields); cracked with --username.'
      break
    case 'secretsdump':
      commands.push({ text: heredoc('secretsdump.txt', raws) })
      commands.push({ text: 'cut -d: -f1,4 secretsdump.txt > hash.txt' })
      note =
        'secretsdump lines (user:rid:lm:nt:::) cut to user:nthash; cracked as NTLM with --username.'
      break
    case 'username':
      commands.push({ text: heredoc('hash.txt', raws) })
      note = 'user:hash format, so hashcat gets --username.'
      break
    default:
      commands.push({ text: heredoc('hash.txt', raws) })
      note = `${raws.length} hash${raws.length === 1 ? '' : 'es'}.`
  }
  return {
    id: 'hash',
    title: `hash.txt (${raws.length} hash${raws.length === 1 ? '' : 'es'})`,
    wizard: 'target',
    commands,
    note,
  }
}

function modeWarnings(s: AppState, h: HashResolution, warnings: Warning[]): void {
  if (h.source === 'default' && s.attack.target === 'offline') {
    warnings.push({
      step: 'target',
      level: 'warn',
      text: 'No hash type detected or chosen: using -m 0 (MD5). Pick the right mode; a wrong -m gives no results and no error.',
    })
  }
  if (h.source === 'ambiguous') {
    warnings.push({
      step: 'target',
      level: 'info',
      text: `32 hex chars = MD5 or NTLM. Using ${h.mode === 1000 ? 'NTLM (1000): SAM / secretsdump' : 'MD5 (0): web database'}. Decide by where the hash came from.`,
    })
  }
  if (h.mode === 36100) {
    warnings.push({
      step: 'target',
      level: 'info',
      text: 'yescrypt ($y$) needs hashcat 7.0 or newer. Older hashcat: use John (john --format=crypt --wordlist=policy.list hash.txt).',
    })
  }
  if (s.attack.force) {
    warnings.push({
      step: 'attack',
      level: 'warn',
      text: '--force skips safety checks and can give wrong results. Use it only if hashcat refuses to start.',
    })
  }
  if (s.attack.potfileDisable) {
    warnings.push({
      step: 'attack',
      level: 'warn',
      text: '--potfile-disable: --show reads the potfile, so it would show nothing and is left out. Turn on -o cracked.txt to keep results.',
    })
  }
}

function showStep(s: AppState, h: HashResolution): Step | null {
  if (s.attack.potfileDisable) {
    if (!s.attack.outfile) return null
    return {
      id: 'show',
      title: 'Show cracked',
      wizard: 'attack',
      commands: [{ text: 'cat cracked.txt' }],
      note: 'The potfile is disabled, so results are only in cracked.txt.',
    }
  }
  return {
    id: 'show',
    title: 'Show cracked',
    wizard: 'attack',
    commands: [
      { text: join('hashcat', `-m ${h.mode}`, 'hash.txt', '--show', h.username && '--username') },
    ],
    note: 'Cracked hashes are stored in the potfile; --show prints hash:password.',
  }
}

// ─────────────────────────────── Mode A ───────────────────────────────

export function buildWordlistOutput(s: AppState): Output {
  const warnings: Warning[] = []
  const rules = deriveRules(s)
  for (const w of rules.warnings) warnings.push({ step: w.step, level: 'warn', text: w.text })
  const hash = resolveHash(s)
  const offline = s.attack.target === 'offline'
  const onTheFly = offline && s.attack.ruleMode === 'onTheFly'
  const steps: Step[] = [workdirStep(s)]
  const words = rules.words.words
  const cewl = s.words.cewl

  // Base words (+ CeWL)
  if (cewl.enabled) {
    const url = cewl.url.trim() || 'http://TARGET'
    if (!cewl.url.trim()) {
      warnings.push({
        step: 'words',
        level: 'warn',
        text: 'CeWL is on but no URL is set: replace TARGET.',
      })
    }
    steps.push({
      id: 'cewl',
      title: 'Spider the site (CeWL)',
      wizard: 'words',
      commands: [
        {
          text: join(
            'cewl',
            shArg(url),
            `-d ${Math.max(0, Math.floor(cewl.depth))}`,
            `-m ${Math.max(1, Math.floor(cewl.minLength))}`,
            cewl.lowercase && '--lowercase',
            cewl.withNumbers && '--with-numbers',
            cewl.emails && '-e --email_file emails.list',
            '-w cewl.list',
          ),
        },
      ],
      note: '-d depth, -m minimum word length. CeWL words are not included in the preview or counts.',
    })
    steps.push({
      id: 'words',
      title: `words.list (${words.length} own word${words.length === 1 ? '' : 's'} + CeWL)`,
      wizard: 'words',
      commands: [
        { text: heredoc('osint.list', words) },
        {
          text: s.words.lowercase
            ? "cat cewl.list osint.list | tr 'A-Z' 'a-z' | LC_ALL=C sort -u > words.list"
            : 'cat cewl.list osint.list | LC_ALL=C sort -u > words.list',
        },
        { text: 'wc -l words.list' },
      ],
      note: 'Your OSINT words merged with the spidered words, deduplicated.',
    })
  } else {
    if (words.length === 0) {
      warnings.push({
        step: 'words',
        level: 'warn',
        text: 'No base words yet: add names, places, company, pets… (one per line).',
      })
    }
    steps.push({
      id: 'words',
      title: `words.list (${words.length} word${words.length === 1 ? '' : 's'})`,
      wizard: 'words',
      commands: [{ text: heredoc('words.list', words) }],
    })
  }

  // Rule files
  for (const f of rules.files) {
    steps.push({
      id: f.name,
      title: `${f.name} (${f.lines.length} rule${f.lines.length === 1 ? '' : 's'})`,
      wizard: f.name === 'case.rule' ? 'case' : 'suffix',
      commands: [{ text: heredoc(f.name, f.lines) }],
    })
  }
  const ruleArgs = rules.files.map((f) => `-r ${f.name}`).join(' ')
  if (rules.files.length > 2) {
    warnings.push({
      step: 'suffix',
      level: 'warn',
      text: 'Three stacked rule files multiply quickly (case × prefix × suffix). Check the size estimate.',
    })
  }

  // Generate + filter
  let attackList = 'words.list'
  if (!onTheFly) {
    const autohex = mayProduceTrailingSpace(rules)
    steps.push({
      id: 'generate',
      title: 'Generate candidates',
      wizard: 'policy',
      commands: [
        {
          text: join(
            'hashcat words.list',
            ruleArgs,
            '--stdout',
            autohex && '--outfile-autohex-disable',
            '| LC_ALL=C sort -u > mut.list',
          ),
        },
        { text: 'wc -l mut.list' },
      ],
      note: autohex
        ? 'Every word × every rule, deduplicated. --outfile-autohex-disable keeps candidates ending in a space readable (otherwise hashcat writes $HEX[…]).'
        : 'Every word × every rule, printed instead of cracked, deduplicated.',
    })
    attackList = 'mut.list'
    if (policyFilters(s.policy).length > 0) {
      steps.push({
        id: 'filter',
        title: 'Filter to the password policy',
        wizard: 'policy',
        commands: [
          { text: buildPolicyCommand(s.policy, 'mut.list', 'policy.list'), mayFail: true },
          { text: 'wc -l policy.list' },
        ],
        note: 'Each grep = one requirement. LC_ALL=C makes ranges ASCII-only and counts length in bytes.',
      })
      attackList = 'policy.list'
    }
  } else {
    warnings.push({
      step: 'attack',
      level: 'warn',
      text: 'On the fly: hashcat applies the rules itself, so the policy filter is skipped and every candidate is tried.',
    })
  }

  if (offline) {
    modeWarnings(s, hash, warnings)
    const hs = hashStep(s, hash, warnings)
    if (hs) steps.push(hs)
    if (s.attack.optimized) {
      const longest =
        s.policy.maxLength > 0
          ? Math.min(s.policy.maxLength, longestCandidate(rules))
          : longestCandidate(rules)
      if (longest > OPTIMIZED_MAX_LEN) {
        warnings.push({
          step: 'attack',
          level: 'warn',
          text: `-O (optimized kernels) limits candidates to about ${OPTIMIZED_MAX_LEN} characters for fast hashes (less for some modes). Candidates here can reach ${longest}; longer ones are skipped.`,
        })
      }
    }
    const opts = hashcatOptions(s, hash)
    const crack = onTheFly
      ? join('hashcat', `-m ${hash.mode}`, '-a 0', 'hash.txt', 'words.list', ruleArgs, ...opts)
      : join('hashcat', `-m ${hash.mode}`, '-a 0', 'hash.txt', attackList, ...opts)
    const mode = findMode(hash.mode)
    steps.push({
      id: 'crack',
      title: 'Crack',
      wizard: 'attack',
      commands: [{ text: crack, mayFail: true }],
      note: `-m ${hash.mode}${mode ? ` = ${mode.name}` : ''}${mode?.slow ? ' (slow hash: keep the list small)' : ''}, -a 0 = dictionary.`,
    })
    const show = showStep(s, hash)
    if (show) steps.push(show)
  } else {
    buildSpray(s, steps, warnings, attackList)
  }

  return { steps, warnings, rules, hash, attackList, upperBound: upperBoundOf(rules) }
}

// ─────────────────────────────── spraying ───────────────────────────────

/** hydra http-post-form fields use ':' as separator; escape it inside fields. */
const hydraField = (s: string): string => s.replace(/:/g, '\\:')

function buildSpray(s: AppState, steps: Step[], warnings: Warning[], list: string): void {
  const o = s.attack.online
  const tool = sprayTool(o)
  const host = o.host.trim() || 'TARGET'
  if (!o.host.trim()) {
    warnings.push({ step: 'attack', level: 'warn', text: 'No target host set: replace TARGET.' })
  }
  if (s.attack.ruleMode === 'onTheFly') {
    warnings.push({
      step: 'attack',
      level: 'info',
      text: 'Online attacks need a list file, so candidates are pre-generated.',
    })
  }

  let userArg: string
  if (o.userMode === 'single') {
    const user = o.user.trim() || 'USER'
    if (!o.user.trim())
      warnings.push({ step: 'attack', level: 'warn', text: 'No username set: replace USER.' })
    userArg = tool === 'nxc' ? `-u ${shArg(user)}` : `-l ${shArg(user)}`
  } else {
    const users = parseWordText(o.usersText)
    if (users.length > 0) {
      steps.push({
        id: 'users',
        title: `users.txt (${users.length} user${users.length === 1 ? '' : 's'})`,
        wizard: 'attack',
        commands: [{ text: heredoc('users.txt', users) }],
      })
    } else {
      warnings.push({
        step: 'attack',
        level: 'info',
        text: 'No users listed: the command reads users.txt, so create it yourself.',
      })
    }
    userArg = tool === 'nxc' ? '-u users.txt' : '-L users.txt'
  }

  let cmd: string
  if (tool === 'nxc') {
    cmd = join('nxc', o.protocol, shArg(host), userArg, `-p ${list}`, '--continue-on-success')
  } else if (o.protocol === 'http-post-form') {
    const path = o.formPath.trim() || '/'
    const spec = `${hydraField(path)}:${hydraField(o.formParams)}:F=${hydraField(o.failString)}`
    if (!o.formParams.includes('^USER^') || !o.formParams.includes('^PASS^')) {
      warnings.push({
        step: 'attack',
        level: 'warn',
        text: 'The form parameters need ^USER^ and ^PASS^ placeholders.',
      })
    }
    cmd = join('hydra', userArg, `-P ${list}`, '-t 4', shArg(host), 'http-post-form', shq(spec))
  } else {
    cmd = join('hydra', userArg, `-P ${list}`, '-t 4', shArg(`${o.protocol}://${host}`))
  }
  steps.push({
    id: 'spray',
    title: `Spray (${tool} ${o.protocol})`,
    wizard: 'attack',
    commands: [{ text: cmd, mayFail: true }],
    note:
      tool === 'nxc'
        ? '--continue-on-success keeps going after a valid login, so you find every hit.'
        : '-t 4 = four parallel tasks; keep it low to avoid lockouts and dropped connections.',
  })
}

// ─────────────────────────────── Mode B ───────────────────────────────

export function buildMaskOutput(s: AppState): Output {
  const warnings: Warning[] = []
  const rules = deriveRules(s)
  const hash = resolveHash(s)
  const m = s.mask
  const steps: Step[] = [workdirStep(s)]
  modeWarnings(s, hash, warnings)

  const hybrid = m.attack === 'a6' || m.attack === 'a7'
  if (hybrid) {
    const words = rules.words.words
    if (words.length === 0) {
      warnings.push({
        step: 'mask',
        level: 'warn',
        text: 'Hybrid attacks need base words: add them in Wordlist + Rules → Words.',
      })
    }
    steps.push({
      id: 'words',
      title: `words.list (${words.length} word${words.length === 1 ? '' : 's'})`,
      wizard: 'mask',
      commands: [{ text: heredoc('words.list', words) }],
    })
  }
  const hs = hashStep(s, hash, warnings)
  if (hs) steps.push({ ...hs, wizard: 'mask' })

  let slots: Slot[] = []
  try {
    slots = parseMask(m.mask)
  } catch (e) {
    warnings.push({ step: 'mask', level: 'danger', text: `Mask error: ${(e as Error).message}` })
  }
  const opts = hashcatOptions(s, hash)
  const attackFlag = `-a ${m.attack.slice(1)}`
  let crack: string

  if (m.hcmaskEnabled) {
    const lines: string[] = []
    for (const raw of m.hcmaskText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)) {
      try {
        const sl = parseMask(raw)
        const probs = maskProblems(sl, m.charsets)
        if (probs.length) throw new Error(probs.join(' '))
        lines.push(hcmaskLine(raw, m.charsets))
      } catch (e) {
        warnings.push({
          step: 'mask',
          level: 'warn',
          text: `Skipped mask "${raw}": ${(e as Error).message}`,
        })
      }
    }
    if (lines.length === 0)
      warnings.push({
        step: 'mask',
        level: 'warn',
        text: 'masks.hcmask is empty: add masks, one per line.',
      })
    steps.push({
      id: 'hcmask',
      title: `masks.hcmask (${lines.length} mask${lines.length === 1 ? '' : 's'})`,
      wizard: 'mask',
      commands: [{ text: heredoc('masks.hcmask', lines) }],
      note: 'One mask per line; custom charsets go in front, comma-separated (cs1,cs2,mask).',
    })
    crack = join(
      'hashcat',
      `-m ${hash.mode}`,
      attackFlag,
      'hash.txt',
      ...(hybrid
        ? m.attack === 'a6'
          ? ['words.list', 'masks.hcmask']
          : ['masks.hcmask', 'words.list']
        : ['masks.hcmask']),
      incrementArgs(s, slots, true),
      ...opts,
    )
  } else {
    for (const p of maskProblems(slots, m.charsets))
      warnings.push({ step: 'mask', level: 'danger', text: p })
    const charsetArgs = usedCustom(slots)
      .filter((i) => charsetDefined(m.charsets[i]))
      .map((i) => `-${i + 1} ${shq(serializeCharset(m.charsets[i]!))}`)
    const mask = shq(m.mask)
    const target =
      m.attack === 'a6' ? ['words.list', mask] : m.attack === 'a7' ? [mask, 'words.list'] : [mask]
    crack = join(
      'hashcat',
      `-m ${hash.mode}`,
      attackFlag,
      'hash.txt',
      ...charsetArgs,
      ...target,
      incrementArgs(s, slots, false),
      ...opts,
    )
  }

  steps.push({
    id: 'crack',
    title: 'Crack',
    wizard: 'mask',
    commands: [{ text: crack, mayFail: true }],
    note:
      m.attack === 'a3'
        ? '-a 3 = mask (brute force with structure). The mask is quoted so the shell does not expand ?.'
        : m.attack === 'a6'
          ? '-a 6 = hybrid: each word followed by the mask.'
          : '-a 7 = hybrid: the mask followed by each word.',
  })
  const show = showStep(s, hash)
  if (show) steps.push({ ...show, wizard: 'mask' })
  return { steps, warnings, rules, hash, attackList: 'words.list', upperBound: 0 }
}

function incrementArgs(s: AppState, slots: Slot[], hcmask: boolean): string {
  const inc = s.mask.increment
  if (!inc.enabled) return ''
  if (hcmask) {
    const parts = ['--increment']
    if (inc.min > 1) parts.push(`--increment-min ${Math.floor(inc.min)}`)
    if (inc.max > 0) parts.push(`--increment-max ${Math.floor(inc.max)}`)
    return parts.join(' ')
  }
  if (slots.length === 0) return '--increment'
  const [min, max] = incrementRange(slots, inc)
  const parts = ['--increment']
  if (min > 1) parts.push(`--increment-min ${min}`)
  if (max < slots.length) parts.push(`--increment-max ${max}`)
  return parts.join(' ')
}

export function buildOutput(s: AppState): Output {
  return s.mode === 'mask' ? buildMaskOutput(s) : buildWordlistOutput(s)
}

/** Lockout banner text for online mode. */
export function sprayWarning(candidates: number, host: string): string {
  return `Online guessing against ${host || 'the target'}: ${formatExact(candidates)} password(s) per user. Accounts lock out. Check the lockout policy first (e.g. nxc smb ${host || 'TARGET'} -u USER -p PASS --pass-pol) and keep the list small.`
}
