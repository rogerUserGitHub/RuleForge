import { describe, expect, it } from 'vitest'
import { analyzeHashes, identifyHash } from '../src/engine/hashid.ts'

const mode = (h: string): number | null | undefined => identifyHash(h)?.mode

describe('identifyHash (cheat-sheet table)', () => {
  it('32 hex is ambiguous: MD5 or NTLM', () => {
    expect(identifyHash('5f4dcc3b5aa765d61d8327deb882cf99')).toEqual({
      mode: null,
      candidates: [0, 1000],
    })
    expect(identifyHash('5F4DCC3B5AA765D61D8327DEB882CF99')?.candidates).toEqual([0, 1000])
  })
  const rows: [string, number][] = [
    ['5baa61e4c9b93f3f0682250b6cf8331b7ee68fd8', 100],
    ['ef92b778bafe771e89245b89ecbc08a44a4e166c06659911881f383d4473e94f', 1400],
    ['a'.repeat(128), 1700],
    ['$2a$05$LhayLxezLhK1LhWvKxCyLOj0j1u.Kj0jZ0pEmm134uzrQlFvQJLF6', 3200],
    ['$2b$12$abcdefghijklmnopqrstuv', 3200],
    ['$1$FNr44XZC$wQxY6HHLrgrGX0e1195k.1', 500],
    ['$5$rounds=5000$salt$hash', 7400],
    ['$6$rounds=5000$salt$hashedpassword', 1800],
    ['$y$j9T$oJqQoBLMgF5$77xERSZazujSxPgj6nYmzH5r0O2HelZJUyfW.ta7vxD', 36100],
    ['$P$984478476IagS59wHZvyQMArzfx58u.', 400],
    ['$H$984478476IagS59wHZvyQMArzfx58u.', 400],
    ['*A4B6157319038724E3560894F7F932C8886EBFCF', 300],
    ['$krb5tgs$23$*user$realm$test/spn*$b548e10f5694ae018d7ad63c257af7dc$35e8', 13100],
    ['$krb5asrep$23$user@domain.com:3e156ada591263b8aab0965f5aebd837$007497cb', 18200],
    ['$DCC2$10240#tom#e4e938d12fe5974dc42a90120bd9c90f', 2100],
    [
      'admin::N46iSNekpT:08ca45b7d7ea58ee:88dcbe4446168966a153a0064958dac6:5c7830315c7830310000000000000b45c67103d07d7b95acd12ffa11230e0000000052920b85f78d013c31cdb3b92f5d765c783030',
      5600,
    ],
    [
      'u4-netntlm::kNS:338d08f8e26de93300000000000000000000000000000000:9526fb8c23a90751cdd619b6cea564742e1e4bf33006ba41:cb8086049ec4736c',
      5500,
    ],
  ]
  for (const [h, m] of rows) {
    it(`${h.slice(0, 24)}… → ${m}`, () => expect(mode(h)).toBe(m))
  }
  it('unknown', () => {
    expect(identifyHash('hello')).toBeNull()
    expect(identifyHash('5f4dcc3b5aa765d61d8327deb882cf9')).toBeNull()
  })
})

describe('analyzeHashes', () => {
  it('username:hash', () => {
    const a = analyzeHashes(
      'mark:5f4dcc3b5aa765d61d8327deb882cf99\nfrank:5baa61e4c9b93f3f0682250b6cf8331b7ee68fd8',
    )
    expect(a.format).toBe('username')
    expect(a.needsUsername).toBe(true)
    expect(a.modes).toEqual([100])
    expect(a.ambiguous).toBe(true)
    expect(a.suggested).toBeNull()
  })

  it('/etc/shadow with locked accounts', () => {
    const a = analyzeHashes(
      'root:$6$abc$def:19000:0:99999:7:::\ndaemon:*:19000:0:99999:7:::\nsvc:!:19000:0:99999:7:::\nbob:$y$j9T$a$b:19000:0:99999:7:::',
    )
    expect(a.format).toBe('shadow')
    expect(a.lines).toHaveLength(2)
    expect(a.locked).toBe(2)
    expect(a.modes).toEqual([1800, 36100])
    expect(a.suggested).toBeNull()
  })

  it('secretsdump ignores status lines', () => {
    const a = analyzeHashes(
      '[*] Dumping\nAdministrator:500:aad3b435b51404eeaad3b435b51404ee:31d6cfe0d16ae931b73c59d7e0c089c0:::\nGuest:501:aad3b435b51404eeaad3b435b51404ee:31d6cfe0d16ae931b73c59d7e0c089c0:::',
    )
    expect(a.format).toBe('secretsdump')
    expect(a.suggested).toBe(1000)
    expect(a.lines[0]!.hash).toBe('31d6cfe0d16ae931b73c59d7e0c089c0')
  })

  it('AS-REP (contains a colon) is not mistaken for user:hash', () => {
    const a = analyzeHashes(
      '$krb5asrep$23$user@domain.com:3e156ada591263b8aab0965f5aebd837$007497cb',
    )
    expect(a.format).toBe('plain')
    expect(a.suggested).toBe(18200)
  })

  it('NetNTLMv2 is plain (hashcat parses the user itself)', () => {
    const a = analyzeHashes(
      'admin::N46iSNekpT:08ca45b7d7ea58ee:88dcbe4446168966a153a0064958dac6:5c7830315c7830310000000000000b45c67103d07d7b95acd12ffa11230e',
    )
    expect(a.format).toBe('plain')
    expect(a.needsUsername).toBe(false)
  })

  it('reports unknown and other-format lines', () => {
    const a = analyzeHashes('$6$a$b\nmark:$6$a$b\nnot a hash')
    expect(a.lines).toHaveLength(1)
    expect(a.otherFormat).toHaveLength(1)
    expect(a.unknown).toEqual(['not a hash'])
  })
})
