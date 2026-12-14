/**
 * Base words: the user's OSINT words plus optional seasons, months and common bases.
 */

export const SEASONS = ['spring', 'summer', 'autumn', 'fall', 'winter'] as const
export const MONTHS_FULL = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
] as const
export const MONTHS_SHORT = MONTHS_FULL.map((m) => m.slice(0, 3))
export const COMMON_BASES = ['password', 'welcome', 'admin', 'letmein', 'changeme'] as const

export interface CommonGroup {
  id: string
  label: string
  hint: string
  words: readonly string[]
}

/**
 * Quick-add groups for the common-bases list, aimed at OSCP / CPTS style labs. Words are bases:
 * the case and suffix rules turn `welcome` into `Welcome1!`, `W3lc0me2024` and so on, so no
 * pre-mutated variants here.
 */
export const COMMON_GROUPS: readonly CommonGroup[] = [
  {
    id: 'classic',
    label: 'Classic weak bases',
    hint: 'The bases behind most "Welcome1!" and "Password2024" style passwords.',
    words: [
      'password',
      'welcome',
      'letmein',
      'changeme',
      'secret',
      'iloveyou',
      'monkey',
      'dragon',
      'master',
      'sunshine',
      'princess',
      'shadow',
      'superman',
      'football',
      'baseball',
      'trustno1',
    ],
  },
  {
    id: 'it',
    label: 'Admin & IT accounts',
    hint: 'Help-desk resets, service and test accounts: "Support2024!", "Backup123".',
    words: [
      'admin',
      'administrator',
      'root',
      'guest',
      'user',
      'test',
      'temp',
      'default',
      'service',
      'backup',
      'support',
      'helpdesk',
      'sysadmin',
      'manager',
      'server',
      'database',
      'operator',
    ],
  },
  {
    id: 'corporate',
    label: 'Corporate / Active Directory',
    hint: 'Generic office words. Add the company name yourself (INLANEFREIGHT.LOCAL → inlanefreight).',
    words: [
      'company',
      'office',
      'corp',
      'domain',
      'network',
      'secure',
      'security',
      'access',
      'login',
      'logon',
      'remote',
      'vpn',
      'internet',
      'computer',
      'business',
      'finance',
      'sales',
    ],
  },
  {
    id: 'services',
    label: 'Default service passwords',
    hint: 'Defaults seen on lab boxes: Tomcat (tomcat, s3cret, changeit), Jenkins, databases, Pi.',
    words: [
      'tomcat',
      's3cret',
      'changeit',
      'jenkins',
      'oracle',
      'mysql',
      'postgres',
      'vagrant',
      'raspberry',
      'cisco',
      'toor',
      'kali',
      'ubuntu',
      'debian',
      'centos',
      'nagios',
      'zabbix',
    ],
  },
  {
    id: 'keyboard',
    label: 'Keyboard walks',
    hint: 'Patterns typed without thinking: "Qwerty123!", "1qaz2wsx".',
    words: [
      'qwerty',
      'qwertyuiop',
      'asdf',
      'asdfgh',
      'asdfghjkl',
      'zxcvbn',
      'qazwsx',
      '1qaz2wsx',
      '1q2w3e4r',
      '123qwe',
      'qwe123',
      'abc123',
    ],
  },
]

/** How many of a group's words are already in the list. */
export function groupCoverage(text: string, group: CommonGroup): 'all' | 'some' | 'none' {
  const have = new Set(parseWordText(text).map(asciiLower))
  const n = group.words.filter((w) => have.has(w)).length
  return n === 0 ? 'none' : n === group.words.length ? 'all' : 'some'
}

/** Add the group's missing words, or remove all of them if every word is already there. */
export function toggleGroup(text: string, group: CommonGroup): string {
  const lines = parseWordText(text)
  if (groupCoverage(text, group) === 'all') {
    const drop = new Set(group.words)
    return lines.filter((w) => !drop.has(asciiLower(w))).join('\n')
  }
  const have = new Set(lines.map(asciiLower))
  return [...lines, ...group.words.filter((w) => !have.has(w))].join('\n')
}

export interface CewlOptions {
  enabled: boolean
  url: string
  depth: number
  minLength: number
  lowercase: boolean
  withNumbers: boolean
  emails: boolean
}

export interface WordOptions {
  /** Raw textarea: one word per line, commas also split. */
  text: string
  lowercase: boolean
  seasons: boolean
  months: boolean
  monthFormat: 'full' | 'short'
  common: boolean
  /** Editable common bases, one per line. */
  commonText: string
  cewl: CewlOptions
}

export const DEFAULT_WORDS: WordOptions = {
  text: '',
  lowercase: true,
  seasons: false,
  months: false,
  monthFormat: 'full',
  common: false,
  commonText: COMMON_BASES.join('\n'),
  cewl: {
    enabled: false,
    url: '',
    depth: 4,
    minLength: 5,
    lowercase: true,
    withNumbers: true,
    emails: false,
  },
}

/** Split on newlines and commas, trim, drop empty. */
export function parseWordText(text: string): string[] {
  return text
    .replace(/\r/g, '')
    .split(/[\n,]/)
    .map((w) => w.trim())
    .filter((w) => w !== '')
}

/** ASCII-only lowercasing, like `tr 'A-Z' 'a-z'`. */
export function asciiLower(s: string): string {
  return s.replace(/[A-Z]/g, (c) => c.toLowerCase())
}

export interface BaseWords {
  words: string[]
  /** Words containing spaces (legal, but flagged). */
  withSpaces: string[]
}

/** The words that go into words.list (or osint.list when CeWL is on), deduped in order. */
export function buildBaseWords(o: WordOptions): BaseWords {
  const raw = [
    ...parseWordText(o.text),
    ...(o.seasons ? SEASONS : []),
    ...(o.months ? (o.monthFormat === 'full' ? MONTHS_FULL : MONTHS_SHORT) : []),
    ...(o.common ? parseWordText(o.commonText) : []),
  ]
  const words = [...new Set(o.lowercase ? raw.map(asciiLower) : raw)]
  return { words, withSpaces: words.filter((w) => w.includes(' ')) }
}
