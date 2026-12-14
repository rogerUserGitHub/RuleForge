import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildOutput, stepCode, type Output } from '../src/output/buildSteps.ts'
import { buildFileScript, buildPasteScript } from '../src/output/buildScript.ts'
import { defaultState, type AppState } from '../src/state.ts'
import { example53 } from './helpers/states.ts'

const FX = join(import.meta.dirname, 'fixtures')
const code = (o: Output, id: string): string => {
  const s = o.steps.find((x) => x.id === id)
  if (!s) throw new Error(`no step ${id}: ${o.steps.map((x) => x.id).join(',')}`)
  return stepCode(s)
}
const ids = (o: Output): string[] => o.steps.map((s) => s.id)
const texts = (o: Output): string => o.warnings.map((w) => w.text).join('\n')
const with_ = (f: (s: AppState) => void): Output => {
  const s = example53()
  f(s)
  return buildOutput(s)
}

describe('spec §5.3 golden output', () => {
  const o = buildOutput(example53())

  it('steps in order', () => {
    expect(ids(o)).toEqual([
      'workdir',
      'words',
      'case.rule',
      'suffix.rule',
      'generate',
      'filter',
      'crack',
      'show',
    ])
  })

  it('paste script matches tests/fixtures/example53.paste.sh', () => {
    expect(buildPasteScript(o.steps)).toBe(readFileSync(join(FX, 'example53.paste.sh'), 'utf8'))
  })

  it('file script matches tests/fixtures/example53.file.sh', () => {
    expect(buildFileScript(o.steps)).toBe(readFileSync(join(FX, 'example53.file.sh'), 'utf8'))
  })

  it('paste script has no # comment lines (zsh without interactivecomments)', () => {
    for (const line of buildPasteScript(o.steps).split('\n')) {
      // heredoc bodies may legitimately start with #, but this example has none
      expect(line.startsWith('#')).toBe(false)
    }
  })

  it('step cards have no `|| true`', () => {
    expect(code(o, 'crack')).toBe('hashcat -m 0 -a 0 hash.txt policy.list')
    expect(code(o, 'show')).toBe('hashcat -m 0 hash.txt --show')
  })
})

describe('hashcat options', () => {
  it('flags in a fixed order', () => {
    const o = with_((s) => {
      s.attack.optimized = true
      s.attack.workload = 3
      s.attack.force = true
      s.attack.outfile = true
      s.attack.status = true
    })
    expect(code(o, 'crack')).toBe(
      'hashcat -m 0 -a 0 hash.txt policy.list -O -w 3 --force -o cracked.txt --status',
    )
    expect(texts(o)).toMatch(/--force skips safety checks/)
  })

  it('--potfile-disable drops --show (or cats cracked.txt with -o)', () => {
    const a = with_((s) => (s.attack.potfileDisable = true))
    expect(ids(a)).not.toContain('show')
    expect(texts(a)).toMatch(/--show reads the potfile/)
    const b = with_((s) => {
      s.attack.potfileDisable = true
      s.attack.outfile = true
    })
    expect(code(b, 'show')).toBe('cat cracked.txt')
  })

  it('on the fly: no generate/filter, rules on the crack line', () => {
    const o = with_((s) => (s.attack.ruleMode = 'onTheFly'))
    expect(ids(o)).not.toContain('generate')
    expect(ids(o)).not.toContain('filter')
    expect(code(o, 'crack')).toBe(
      'hashcat -m 0 -a 0 hash.txt words.list -r case.rule -r suffix.rule',
    )
    expect(texts(o)).toMatch(/policy filter is skipped/)
  })

  it('no policy: crack mut.list directly', () => {
    const o = with_(
      (s) => (s.policy = { ...s.policy, minLength: 0, upper: false, lower: false, digit: false }),
    )
    expect(ids(o)).not.toContain('filter')
    expect(code(o, 'crack')).toBe('hashcat -m 0 -a 0 hash.txt mut.list')
  })

  it('-O warns when candidates can exceed 31 chars', () => {
    const o = with_((s) => {
      s.attack.optimized = true
      s.words.text = 'averyveryverylongcompanyname'
    })
    expect(texts(o)).toMatch(/-O \(optimized kernels\)/)
    expect(texts(with_((s) => (s.attack.optimized = true)))).not.toMatch(/optimized kernels/)
  })

  it('adds --outfile-autohex-disable when a candidate can end in a space', () => {
    expect(
      code(
        with_(() => {}),
        'generate',
      ),
    ).not.toMatch(/autohex/)
    const o = with_((s) => (s.suffix.custom = [' ']))
    expect(code(o, 'generate')).toBe(
      'hashcat words.list -r case.rule -r suffix.rule --stdout --outfile-autohex-disable | LC_ALL=C sort -u > mut.list\nwc -l mut.list',
    )
  })

  it('prefix + suffix stack three files', () => {
    const o = with_((s) => (s.suffix.position = 'both'))
    expect(ids(o)).toEqual(expect.arrayContaining(['case.rule', 'prefix.rule', 'suffix.rule']))
    expect(code(o, 'generate')).toMatch(/-r case\.rule -r prefix\.rule -r suffix\.rule/)
    expect(code(o, 'prefix.rule')).toContain('^3 ^2 ^0 ^2')
  })
})

describe('hash input', () => {
  it('plain hashes → hash.txt heredoc, detected mode', () => {
    const o = with_((s) => {
      s.attack.modeOverride = null
      s.attack.hashes = '$6$salt$abc\n$6$salt2$def'
    })
    expect(code(o, 'hash')).toBe("cat > hash.txt <<'RF_EOF'\n$6$salt$abc\n$6$salt2$def\nRF_EOF")
    expect(code(o, 'crack')).toMatch(/^hashcat -m 1800 /)
  })

  it('shadow lines → cut to user:hash + --username (also on --show)', () => {
    const o = with_((s) => {
      s.attack.modeOverride = null
      s.attack.hashes =
        'mark:$6$rounds=5000$salt$hashed:18000:0:99999:7:::\nbin:*:18000:0:99999:7:::'
    })
    expect(code(o, 'hash')).toBe(
      "cat > shadow.txt <<'RF_EOF'\nmark:$6$rounds=5000$salt$hashed:18000:0:99999:7:::\nRF_EOF\ngrep '\\$' shadow.txt | cut -d: -f1,2 > hash.txt",
    )
    expect(code(o, 'crack')).toBe('hashcat -m 1800 -a 0 hash.txt policy.list --username')
    expect(code(o, 'show')).toBe('hashcat -m 1800 hash.txt --show --username')
    expect(texts(o)).toMatch(/1 locked/)
  })

  it('secretsdump → NTLM, cut user:nt', () => {
    const o = with_((s) => {
      s.attack.modeOverride = null
      s.attack.hashes =
        '[*] Dumping local SAM hashes\nAdministrator:500:aad3b435b51404eeaad3b435b51404ee:31d6cfe0d16ae931b73c59d7e0c089c0:::'
    })
    expect(code(o, 'hash')).toContain('cut -d: -f1,4 secretsdump.txt > hash.txt')
    expect(code(o, 'crack')).toMatch(/^hashcat -m 1000 .* --username$/)
  })

  it('32 hex uses the "where did it come from" answer', () => {
    const o = with_((s) => {
      s.attack.modeOverride = null
      s.attack.hashes = '5f4dcc3b5aa765d61d8327deb882cf99'
      s.attack.ambiguousMode = 0
    })
    expect(code(o, 'crack')).toMatch(/-m 0 /)
    expect(texts(o)).toMatch(/MD5 or NTLM/)
  })

  it('manual mode overrides detection', () => {
    const o = with_((s) => {
      s.attack.modeOverride = 1000
      s.attack.hashes = '$6$x$y'
    })
    expect(code(o, 'crack')).toMatch(/-m 1000 /)
  })
})

describe('CeWL', () => {
  it('spiders, merges and lowercases like the cheat sheet', () => {
    const o = with_((s) => {
      s.words.cewl = { ...s.words.cewl, enabled: true, url: 'http://target.htb' }
    })
    expect(code(o, 'cewl')).toBe(
      'cewl http://target.htb -d 4 -m 5 --lowercase --with-numbers -w cewl.list',
    )
    expect(code(o, 'words')).toContain(
      "cat cewl.list osint.list | tr 'A-Z' 'a-z' | LC_ALL=C sort -u > words.list",
    )
  })

  it('quotes odd URLs', () => {
    const o = with_(
      (s) => (s.words.cewl = { ...s.words.cewl, enabled: true, url: "http://x/?a=1&b='2'" }),
    )
    expect(code(o, 'cewl')).toContain(`'http://x/?a=1&b='\\''2'\\'''`)
  })
})

describe('online spraying', () => {
  const spray = (f: (s: AppState) => void): Output =>
    with_((s) => {
      s.attack.target = 'online'
      s.attack.online.host = '10.10.10.5'
      f(s)
    })

  it('nxc smb with users file', () => {
    const o = spray((s) => (s.attack.online.usersText = 'alice\nbob'))
    expect(code(o, 'users')).toBe("cat > users.txt <<'RF_EOF'\nalice\nbob\nRF_EOF")
    expect(code(o, 'spray')).toBe(
      'nxc smb 10.10.10.5 -u users.txt -p policy.list --continue-on-success',
    )
    expect(ids(o)).not.toContain('crack')
    expect(ids(o)).not.toContain('show')
  })

  it('hydra ssh with a single user', () => {
    const o = spray((s) => {
      s.attack.online.protocol = 'ssh'
      s.attack.online.tool = 'hydra'
      s.attack.online.userMode = 'single'
      s.attack.online.user = "o'brien"
    })
    expect(code(o, 'spray')).toBe(`hydra -l 'o'\\''brien' -P policy.list -t 4 ssh://10.10.10.5`)
  })

  it('hydra http-post-form escapes colons and quotes the spec', () => {
    const o = spray((s) => {
      s.attack.online.protocol = 'http-post-form'
      s.attack.online.formPath = '/login.php'
      s.attack.online.formParams = 'user=^USER^&pass=^PASS^&t=a:b'
      s.attack.online.failString = 'Login failed!'
    })
    expect(code(o, 'spray')).toBe(
      "hydra -L users.txt -P policy.list -t 4 10.10.10.5 http-post-form '/login.php:user=^USER^&pass=^PASS^&t=a\\:b:F=Login failed!'",
    )
  })
})

describe('mask mode', () => {
  const mask = (f: (s: AppState) => void): Output => {
    const s = defaultState(2026)
    s.mode = 'mask'
    s.attack.modeOverride = 1000
    f(s)
    return buildOutput(s)
  }

  it('spec §6.5 example', () => {
    const o = mask((s) => {
      s.mask.mask = '?u?1?1?1?1?1?d?d'
      s.mask.charsets[0] = { classes: ['l', 'd'], extra: '' }
      s.mask.increment = { enabled: true, min: 6, max: 0 }
    })
    expect(code(o, 'crack')).toBe(
      "hashcat -m 1000 -a 3 hash.txt -1 '?l?d' '?u?1?1?1?1?1?d?d' --increment --increment-min 6",
    )
  })

  it('hybrid -a 6 / -a 7 write words.list', () => {
    const a6 = mask((s) => {
      s.words.text = 'bella'
      s.mask.mask = '?d?d?d?d'
      s.mask.attack = 'a6'
    })
    expect(code(a6, 'crack')).toBe("hashcat -m 1000 -a 6 hash.txt words.list '?d?d?d?d'")
    expect(ids(a6)).toContain('words')
    const a7 = mask((s) => {
      s.words.text = 'bella'
      s.mask.mask = '?d?d'
      s.mask.attack = 'a7'
    })
    expect(code(a7, 'crack')).toBe("hashcat -m 1000 -a 7 hash.txt '?d?d' words.list")
  })

  it('hcmask file with charsets and escaped commas', () => {
    const o = mask((s) => {
      s.mask.hcmaskEnabled = true
      s.mask.charsets[0] = { classes: ['d'], extra: ',' }
      s.mask.hcmaskText = '?u?l?l?l?d?d\n?1?1?1\nbad?'
    })
    expect(code(o, 'hcmask')).toBe(
      "cat > masks.hcmask <<'RF_EOF'\n?u?l?l?l?d?d\n?d\\,,?1?1?1\nRF_EOF",
    )
    expect(code(o, 'crack')).toBe('hashcat -m 1000 -a 3 hash.txt masks.hcmask')
    expect(texts(o)).toMatch(/Skipped mask "bad\?"/)
  })

  it('flags an empty custom charset', () => {
    const o = mask((s) => {
      s.mask.mask = '?2?d'
    })
    expect(texts(o)).toMatch(/\?2 is used but custom charset -2 is empty/)
  })
})
