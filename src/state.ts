/**
 * The single app state object, its defaults and (de)serialisation.
 * Pure TS: no React here.
 */
import {
  DATE_FORMATS,
  DEFAULT_CASE,
  LEET_SUBS,
  defaultSuffix,
  type CaseOptions,
  type SuffixOptions,
} from './engine/generateRules.ts'
import { DEFAULT_POLICY, type PolicyOptions } from './engine/policy.ts'
import { DEFAULT_WORDS, type WordOptions } from './engine/wordlist.ts'
import { EMPTY_CHARSET, type CustomCharset, type Increment } from './engine/mask.ts'

export type Protocol = 'ssh' | 'ftp' | 'smb' | 'winrm' | 'rdp' | 'mssql' | 'http-post-form'
export type SprayTool = 'nxc' | 'hydra'

export interface OnlineOptions {
  protocol: Protocol
  /** Only ssh/ftp can use either tool; others are fixed (nxc, or hydra for http-post-form). */
  tool: SprayTool
  host: string
  userMode: 'file' | 'single'
  /** users.txt content; empty = reference an existing users.txt */
  usersText: string
  user: string
  formPath: string
  formParams: string
  failString: string
}

export interface AttackOptions {
  target: 'offline' | 'online'
  /** Pasted hashes (any supported format). */
  hashes: string
  /** Manual -m; null = use detection. */
  modeOverride: number | null
  /** Answer for 32-hex hashes: where did it come from? */
  ambiguousMode: 0 | 1000
  optimized: boolean
  /** 0 = don't pass -w */
  workload: 0 | 1 | 2 | 3 | 4
  force: boolean
  outfile: boolean
  status: boolean
  potfileDisable: boolean
  ruleMode: 'pregenerate' | 'onTheFly'
  hardware: string
  /** User benchmark in H/s; null = use the profile. */
  speedOverride: number | null
  online: OnlineOptions
}

export type MaskAttack = 'a3' | 'a6' | 'a7'

export interface MaskOptions {
  mask: string
  charsets: [CustomCharset, CustomCharset, CustomCharset, CustomCharset]
  increment: Increment
  attack: MaskAttack
  /** Write several masks to masks.hcmask instead of one mask on the command line. */
  hcmaskEnabled: boolean
  hcmaskText: string
  example: string
}

export type WizardStep = 'target' | 'words' | 'case' | 'suffix' | 'policy' | 'attack' | 'run'

export const WIZARD_STEPS: readonly { id: WizardStep; label: string }[] = [
  { id: 'target', label: 'Target' },
  { id: 'words', label: 'Words' },
  { id: 'case', label: 'Case & leet' },
  { id: 'suffix', label: 'Suffixes' },
  { id: 'policy', label: 'Policy' },
  { id: 'attack', label: 'Attack' },
  { id: 'run', label: 'Run' },
]

export interface AppState {
  version: 1
  mode: 'wordlist' | 'mask'
  step: WizardStep
  workdir: string
  words: WordOptions
  case: CaseOptions
  suffix: SuffixOptions
  policy: PolicyOptions
  attack: AttackOptions
  mask: MaskOptions
  previewWord: string
  hideFailing: boolean
  outputMode: 'steps' | 'script'
}

export function defaultState(year = new Date().getFullYear()): AppState {
  return {
    version: 1,
    mode: 'wordlist',
    step: 'target',
    workdir: 'ruleforge',
    words: structuredClone(DEFAULT_WORDS),
    case: structuredClone(DEFAULT_CASE),
    suffix: defaultSuffix(year),
    policy: { ...DEFAULT_POLICY },
    attack: {
      target: 'offline',
      hashes: '',
      modeOverride: null,
      ambiguousMode: 1000,
      optimized: false,
      workload: 0,
      force: false,
      outfile: false,
      status: false,
      potfileDisable: false,
      ruleMode: 'pregenerate',
      hardware: 'vm',
      speedOverride: null,
      online: {
        protocol: 'smb',
        tool: 'nxc',
        host: '',
        userMode: 'file',
        usersText: '',
        user: '',
        formPath: '/login',
        formParams: 'username=^USER^&password=^PASS^',
        failString: 'Invalid',
      },
    },
    mask: {
      mask: '?u?l?l?l?l?l?d?d?s',
      charsets: [
        { ...EMPTY_CHARSET, classes: ['l', 'd'] },
        { ...EMPTY_CHARSET, classes: [] },
        { ...EMPTY_CHARSET, classes: [] },
        { ...EMPTY_CHARSET, classes: [] },
      ],
      increment: { enabled: false, min: 1, max: 0 },
      attack: 'a3',
      hcmaskEnabled: false,
      hcmaskText: '',
      example: 'Summer2024!',
    },
    previewWord: '',
    hideFailing: false,
    outputMode: 'steps',
  }
}

/** Tool for a protocol: http-post-form needs hydra; ssh/ftp allow both; the rest use nxc. */
export function sprayTool(o: OnlineOptions): SprayTool {
  if (o.protocol === 'http-post-form') return 'hydra'
  if (o.protocol === 'ssh' || o.protocol === 'ftp') return o.tool
  return 'nxc'
}

// ───────────────────────────── (de)serialisation ─────────────────────────────

type Json = null | boolean | number | string | Json[] | { [k: string]: Json }

/**
 * Deep-merge a parsed object onto the defaults, keeping only keys that exist in the defaults
 * and values of the same type. Protects against old or hand-edited configs.
 */
export function mergeState(base: AppState, incoming: unknown): AppState {
  const merged = mergeInto(base as unknown as Json, incoming) as unknown as AppState
  return sanitize(merged, base)
}

const ENUMS: [string, readonly (string | number)[]][] = [
  ['mode', ['wordlist', 'mask']],
  ['step', WIZARD_STEPS.map((s) => s.id)],
  ['outputMode', ['steps', 'script']],
  ['words.monthFormat', ['full', 'short']],
  ['case.leetMode', ['each', 'eachPlusAll', 'every']],
  ['case.leetBase', ['capitalized', 'asIs', 'both']],
  ['suffix.numbers.pad', ['none', 'padded', 'both']],
  ['suffix.years.digits', ['four', 'two', 'both']],
  ['suffix.position', ['append', 'prepend', 'both']],
  ['attack.target', ['offline', 'online']],
  ['attack.ambiguousMode', [0, 1000]],
  ['attack.workload', [0, 1, 2, 3, 4]],
  ['attack.ruleMode', ['pregenerate', 'onTheFly']],
  ['attack.online.protocol', ['ssh', 'ftp', 'smb', 'winrm', 'rdp', 'mssql', 'http-post-form']],
  ['attack.online.tool', ['nxc', 'hydra']],
  ['attack.online.userMode', ['file', 'single']],
  ['mask.attack', ['a3', 'a6', 'a7']],
]

function getPath(o: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((x, k) => (x as Record<string, unknown>)[k], o)
}

function setPath(o: unknown, path: string, v: unknown): void {
  const keys = path.split('.')
  const last = keys.pop()!
  const parent = keys.reduce<unknown>((x, k) => (x as Record<string, unknown>)[k], o)
  ;(parent as Record<string, unknown>)[last] = v
}

/** Reset enum fields with unknown values and drop malformed list entries. */
function sanitize(s: AppState, base: AppState): AppState {
  for (const [path, allowed] of ENUMS) {
    if (!allowed.includes(getPath(s, path) as string)) setPath(s, path, getPath(base, path))
  }
  s.suffix.dates = s.suffix.dates
    .filter((d) => d && typeof d.date === 'string' && Array.isArray(d.formats))
    .map((d) => ({
      date: d.date,
      formats: d.formats.filter((f) => (DATE_FORMATS as readonly string[]).includes(f)),
    }))
  s.case.leet = s.case.leet.filter((id) => LEET_SUBS.some((l) => l.id === id))
  s.suffix.symbols = s.suffix.symbols.filter((x) => typeof x === 'string' && x.length === 1)
  s.case.custom = s.case.custom.filter((x) => typeof x === 'string')
  s.suffix.custom = s.suffix.custom.filter((x) => typeof x === 'string')
  for (const cs of s.mask.charsets) {
    cs.classes = cs.classes.filter((c) => ['l', 'u', 'd', 's'].includes(c))
  }
  return s
}

function mergeInto(base: Json, incoming: unknown): Json {
  if (incoming === undefined) return base
  if (Array.isArray(base)) {
    if (!Array.isArray(incoming)) return base
    // Fixed-length tuples of objects (charsets) merge element-wise; other arrays are replaced
    // when every element has the type of the default's first element (or the default is empty).
    if (
      base.length > 0 &&
      base.every((b) => b !== null && typeof b === 'object' && !Array.isArray(b))
    ) {
      if (base.length === 4) return base.map((b, i) => mergeInto(b, incoming[i]))
    }
    const sample = base[0]
    // Empty default: accept primitives and plain objects; sanitize() validates the shape.
    if (sample === undefined) {
      return incoming.filter(
        (x) => ['string', 'number'].includes(typeof x) || (x !== null && typeof x === 'object'),
      ) as Json
    }
    return incoming.filter((x) => typeof x === typeof sample) as Json
  }
  if (base !== null && typeof base === 'object') {
    if (incoming === null || typeof incoming !== 'object' || Array.isArray(incoming)) return base
    const out: { [k: string]: Json } = {}
    for (const [k, v] of Object.entries(base)) {
      out[k] = mergeInto(v, (incoming as Record<string, unknown>)[k])
    }
    return out
  }
  if (base === null) {
    return typeof incoming === 'number' ? incoming : null
  }
  return typeof incoming === typeof base ? (incoming as Json) : base
}

/** Remove target-identifying data (words, hashes, hosts, users) for sharing. */
export function redact(s: AppState): AppState {
  const r = structuredClone(s)
  r.words.text = ''
  r.words.cewl.url = ''
  r.attack.hashes = ''
  r.attack.online.host = ''
  r.attack.online.usersText = ''
  r.attack.online.user = ''
  r.previewWord = ''
  r.mask.example = ''
  return r
}
