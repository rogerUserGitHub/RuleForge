/**
 * Hash modes from the cheat sheet (+ yescrypt, which hashcat supports since 7.x).
 * `cost` is a rough slowdown relative to MD5 on a GPU, used only for time estimates.
 */
export interface HashMode {
  mode: number
  name: string
  example: string
  slow: boolean
  cost: number
  /** Where hashes of this type usually come from (cheat-sheet wording). */
  source?: string
}

export const HASH_MODES: readonly HashMode[] = [
  {
    mode: 0,
    name: 'MD5',
    example: '5f4dcc3b5aa765d61d8327deb882cf99',
    slow: false,
    cost: 1,
    source: 'web app database',
  },
  {
    mode: 100,
    name: 'SHA-1',
    example: '5baa61e4c9b93f3f0682250b6cf8331b7ee68fd8',
    slow: false,
    cost: 3,
    source: 'web app database',
  },
  {
    mode: 1400,
    name: 'SHA-256',
    example: 'ef92b778bafe771e89245b89ecbc08a44a4e166c06659911881f383d4473e94f',
    slow: false,
    cost: 8,
    source: 'web app database, custom apps',
  },
  {
    mode: 1700,
    name: 'SHA-512',
    example: '(128 hex chars)',
    slow: false,
    cost: 23,
    source: 'web app database, custom apps',
  },
  {
    mode: 1000,
    name: 'NTLM',
    example: 'cc36cf7a8514893efccd332446158b1a',
    slow: false,
    cost: 0.6,
    source: 'SAM / secretsdump',
  },
  {
    mode: 5600,
    name: 'NetNTLMv2',
    example: 'user::DOMAIN:1122334455667788:…',
    slow: false,
    cost: 15,
    source: 'Responder capture',
  },
  {
    mode: 5500,
    name: 'NetNTLMv1',
    example: 'user::DOMAIN:<48 hex>:<48 hex>:1122334455667788',
    slow: false,
    cost: 2,
    source: 'Responder capture',
  },
  {
    mode: 500,
    name: 'MD5crypt ($1$)',
    example: '$1$…',
    slow: true,
    cost: 2_500,
    source: '/etc/shadow',
  },
  {
    mode: 1800,
    name: 'SHA-512crypt ($6$)',
    example: '$6$…',
    slow: true,
    cost: 55_000,
    source: '/etc/shadow',
  },
  {
    mode: 7400,
    name: 'SHA-256crypt ($5$)',
    example: '$5$…',
    slow: true,
    cost: 30_000,
    source: '/etc/shadow',
  },
  {
    mode: 36100,
    name: 'yescrypt ($y$)',
    example: '$y$j9T$…',
    slow: true,
    cost: 2_000_000,
    source: '/etc/shadow (modern distros)',
  },
  {
    mode: 3200,
    name: 'bcrypt',
    example: '$2a$… / $2b$…',
    slow: true,
    cost: 200_000,
    source: 'web app database (modern frameworks)',
  },
  {
    mode: 300,
    name: 'MySQL 4.1+',
    example: '*A4B6157319038724E3560894F7F932C8886EBFCF',
    slow: false,
    cost: 8,
    source: 'MySQL user table (mysql.user)',
  },
  {
    mode: 400,
    name: 'phpass (WordPress / phpBB)',
    example: '$P$… / $H$…',
    slow: true,
    cost: 3_500,
    source: 'WordPress / phpBB database',
  },
  {
    mode: 13100,
    name: 'Kerberoast (TGS, RC4)',
    example: '$krb5tgs$23$*…',
    slow: true,
    cost: 47,
    source: 'Active Directory (GetUserSPNs, Rubeus)',
  },
  {
    mode: 18200,
    name: 'AS-REP roast',
    example: '$krb5asrep$23$…',
    slow: true,
    cost: 47,
    source: 'Active Directory (GetNPUsers, Rubeus)',
  },
  {
    mode: 2100,
    name: 'Domain Cached Creds 2 (DCC2)',
    example: '$DCC2$10240#user#…',
    slow: true,
    cost: 18_000,
    source: 'cached domain logons (secretsdump)',
  },
  {
    mode: 22000,
    name: 'WPA/WPA2',
    example: 'WPA*02*…',
    slow: true,
    cost: 70_000,
    source: 'Wi-Fi handshake / PMKID (hcxpcapngtool)',
  },
]

export function findMode(mode: number): HashMode | undefined {
  return HASH_MODES.find((m) => m.mode === mode)
}

export function modeLabel(mode: number): string {
  const m = findMode(mode)
  return m ? `${mode} · ${m.name}` : String(mode)
}
