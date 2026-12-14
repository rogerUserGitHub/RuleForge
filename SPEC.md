# RuleForge — Hashcat Rule, Wordlist & Mask Command Builder

> Spec v1.1. v1.0 plus the decisions from the kickoff review (see §0). Source material: `docs/cheatsheet.md`.

---

## 0. Decisions & revisions (v1.1)

These override anything below that disagrees.

| # | Decision |
|---|---|
| D1 | **UI: React 19 + TypeScript** (Vite `react-ts` template). State in one `useReducer` + context. No state or UI library. Engine/output code stays pure TS with no React imports. |
| D2 | **Layout: guided wizard + live output.** Numbered steps that follow the cheat sheet: Identify hash → Base words → Rules (case/leet, suffix/prefix) → Policy → Crack / spray → `--show`. Each step explains the concept (cheat-sheet wording), shows its own paste-ready command, has Back/Next, and steps can be jumped to directly. A side (desktop) / bottom (mobile) panel always shows preview, size and the full script. Mode B (mask builder) is the second top-level mode. |
| D3 | **Scope: as specified** (custom wordlist + rules + policy + mask builder). rockyou/best64 dictionary runs, `-a 1` combination and `--identify` stay out of v1 (§14). |
| D4 | **Shells: bash and zsh** (Kali's default is zsh). Tested by pasting into real interactive shells through a pty (bracketed paste and plain typed paste): quoted heredoc bodies and single-quoted strings are never history-expanded, so no guard line is needed. Pasted output contains **no `#` comments** (interactive zsh without `interactivecomments` runs `#` as a command, which aborts a `set -e` block); step headers are `: '== 2. case.rule (8 rules) ====='` no-ops, ASCII only (a C-locale line editor garbles `─`). Only the downloaded `.sh` uses `#` comments. |
| D5 | **One script / Copy all** is wrapped in a subshell `( set -euo pipefail … )` so a failure can't close the user's terminal. The crack line gets `\|\| true` (hashcat exits 1 when the list is exhausted) so `--show` still runs; the filter line gets `\|\| true` too (grep exits 1 on no match). Workdir `mkdir … && cd …` runs before the subshell so you end up in it. In both script variants every `hashcat` command gets `< /dev/null`: hashcat reads keypresses from the terminal and would otherwise swallow the rest of a paste (terminals without bracketed paste). Single-step cards keep interactive keys. **Download `ruleforge.sh`** is a normal script with `#!/usr/bin/env bash` + `set -euo pipefail`. |
| D6 | **`LC_ALL=C` on every command** of the policy chain (not just the first grep), and the TS policy check counts **bytes**, matching `LC_ALL=C grep`. |
| D7 | **Golden fixtures come from real hashcat** (`brew install hashcat`, `npm run fixtures`). The toolbox fixture rule files are written by the cheat sheet's own `printf`/for-loop script, so the generator is tested against the notes, not against itself. Current fixtures: hashcat v8.1.0. |
| D8 | **`$HEX[…]` in `--stdout`:** hashcat writes candidates ending in a space as `$HEX[…]`, which breaks the grep filter. When any rule or word can produce a trailing space, the generate step adds `--outfile-autohex-disable`. |
| D9 | **`--potfile-disable` + `--show`** shows nothing: warn and leave out `--show`. With `--username`, `--show` gets `--username` too. |
| D10 | **`-O` caps candidate length** (~31 for fast hashes): warn when the policy max length (or longest candidate) exceeds it. |
| D11 | **Leet "every combination" count** is ∏(subs per letter + 1) − 1 (2ⁿ − 1 only when no two picks share a letter). |
| D12 | **Case rules accept custom lines** (`CaseOptions.custom`), appended after generated lines and deduped. The toolbox preset needs this (its leet lines are hand-picked). |
| D13 | **Hash ID is case-insensitive** for hex hashes. Added: **secretsdump / pwdump** `user:rid:lm:nt:::` → `-m 1000`, cut to `user:nt` + `--username`. **yescrypt `$y$` = `-m 36100`** (supported since hashcat 7; verified on 8.1.0), with a note pointing to John for older hashcat. The cheat sheet's "not supported" is outdated. |
| D14 | Copy-all shortcut is **Alt+Shift+C** (⌥⇧C), ignored while typing in a field. Ctrl+Shift+C and Cmd+Alt+C both open DevTools' element picker. |
| D15 | Netlify `NODE_VERSION = "22"` (Node 20 is EOL). CSP adds `worker-src 'self' blob:` for the inlined worker in the single-file build. |
| D16 | Lint is **oxlint** (Vite template default) + Prettier, instead of ESLint. |
| D17 | Suffix strings must be printable ASCII (rules add single bytes); non-ASCII is skipped with a warning. Number padding is `none / padded / both`; year digits are `four / two / both`. |
| D18 | When the user pasted shadow lines, the app writes them to `shadow.txt` (heredoc) and emits the cheat-sheet `grep '\$' shadow.txt \| cut -d: -f1,2 > shadow_hashes.txt` step. |
| D20 | `sort -u` is `LC_ALL=C sort -u` (byte order, faster, and dedupe matches the TS count exactly). |
| D21 | Online mode always pre-generates the list (spraying needs a file). |
| D22 | Share links use native `CompressionStream('deflate-raw')`; merging a shared/saved config validates every key, type and enum against the defaults. |
| D23 | `vite preview` serves the headers from `netlify.toml`, so the UI tests run under the production CSP. |
| D24 | Presets removed from the UI (owner decision). The cheat-sheet toolbox settings live on as a test (`tests/helpers/toolbox.ts`, `tests/cheatsheet.test.ts`). |
| D25 | Owner decision: Google Analytics 4 with a cookie banner, consent first (nothing loads before Accept). Measurement ID via `VITE_GA_MEASUREMENT_ID`; placeholder `G-XXXXXXXXXX` = off. |
| D26 | Guide, hash-mode cheat sheet and FAQ are separate static pages (`/guide/`, `/hash-modes/`, `/faq/`) linked by a tab row. `/privacy/` (privacy policy, Google Analytics consent) is linked from the footer. |
| D19 | `.hcmask` lines escape literal commas as `\,`. CeWL words aren't known in the browser: preview/counts say "excluding CeWL words". |

---

## 1. Purpose

A static web app that automates the "Custom Wordlists & Rules" and "Mask Attack" workflow from the hashcat cheat sheet. The user is guided step by step. The app outputs **ready-to-paste shell commands** that, when pasted into a Linux terminal (Kali / Parrot / Pwnbox, bash or zsh), **create the files locally** (`words.list`, `case.rule`, `suffix.rule`, …) and run the generate → filter → crack pipeline.

The app itself never cracks anything and never sends data anywhere. It is a command generator.

**Audience:** OSCP / CPTS students and pentesters on authorized engagements.

### Goals
- Turn the cheat-sheet workflow into a guided, point-and-click flow.
- Output that pastes cleanly into bash and zsh, with no quoting surprises.
- A live preview of what one base word turns into, plus a size estimate before you run anything.
- A mask builder with keyspace and time estimates.
- Free hosting on Netlify, no backend, no tracking.

### Non-goals (v1)
- No in-browser cracking.
- No server, accounts or database.
- No John rule syntax export (v2).

---

## 2. Hosting & Tech Stack

| Item | Choice | Why |
|---|---|---|
| Build tool | **Vite** | Zero-config static build, fast dev server |
| Language | **TypeScript** (strict) | The rule/mask logic is fiddly, types help |
| UI | **React 19** | D1 |
| Styling | Plain CSS with CSS variables (dark theme default) | No framework required |
| Tests | **Vitest** | Unit tests for generators, quoting, rule engine |
| Lint/format | oxlint + Prettier | D16 |
| Hosting | **Netlify free tier** | Static `dist/` deploy from GitHub |

**No runtime third-party requests**: no CDNs, analytics or web fonts from external hosts. Everything is bundled. This is a privacy feature (users type OSINT about targets) and is enforced by the CSP in `netlify.toml`.

### Deploy steps (README)
1. Push to GitHub.
2. Netlify → *Add new site* → *Import from Git* → pick repo (it reads `netlify.toml`).
3. Optional: single-file offline build (`vite-plugin-singlefile`) as `dist-offline/ruleforge.html`, linked in the footer.

---

## 3. App Layout

Top bar: **RuleForge** · mode switch **[ Wordlist + Rules | Mask Builder ]** · preset dropdown · Reset · Share config.

Mode A is a **wizard** (D2). Desktop: step content on the left, sticky output panel on the right. Mobile: stacked, output below.

```
┌─ ① Hash ─ ② Words ─ ③ Case ─ ④ Suffix ─ ⑤ Policy ─ ⑥ Attack ─ ⑦ Run ─┐
├──────────────────────────────┬──────────────────────────────┤
│ ③ Case & leetspeak           │  PREVIEW  word: [bella ▾]    │
│ "Rules mutate each word…"    │  Bella1998!  B3ll@2024#  ... │
│ [x] Keep  [x] Capitalise     │  ─────────────────────────── │
│ Leet: (a→@) (o→0) …          │  SIZE  ~44,000 → 3,812 after │
│                              │        policy   ● seconds    │
│ This step's command:         │  ─────────────────────────── │
│ ┌ cat > case.rule <<'RF… ┐   │  FULL SCRIPT [Steps|Script]  │
│ └──────────── [Copy] ────┘   │  [Copy all] [Download .sh]   │
│        [◀ Back] [Next ▶]     │                              │
└──────────────────────────────┴──────────────────────────────┘
```

Footer: "For authorized security testing only" · offline-HTML download · GitHub link.

---

## 4. Mode A — Wordlist + Rules

### 4.1 Step: Base words

| Control | Type | Behaviour |
|---|---|---|
| OSINT words | textarea, one per line (also accept commas) | Trimmed, empty lines dropped |
| Lowercase all | checkbox (default on) | Matches `tr 'A-Z' 'a-z'` |
| Dedupe | always on | Matches `sort -u` |
| Add seasons | checkbox | `spring summer autumn fall winter` |
| Add months | checkbox + format (full / 3-letter) | `january…` / `jan…` |
| Add common bases | checkbox | `password welcome admin letmein changeme` (editable) |
| **CeWL** | collapsible, off by default | URL, depth `-d` (4), min length `-m` (5), `--lowercase`, `--with-numbers`, optional `-e` emails. Output includes the cewl command and merges `cewl.list` + `osint.list` → `words.list` like the cheat sheet. |

Validation: warn on words containing spaces; word count badge.

### 4.2 Step: Case & leetspeak → `case.rule`

| Option | Rule | Example on `password` |
|---|---|---|
| Keep as is (default on) | `:` | `password` |
| Capitalise (default on) | `c` | `Password` |
| UPPER | `u` | `PASSWORD` |
| lower | `l` | `password` |
| iNVERT capitalise | `C` | `pASSWORD` |
| Toggle all | `t` | — |

Leetspeak: chips `a→@ a→4 o→0 e→3 i→1 i→! s→$ s→5 t→7 l→1`; mode *each alone* / *each + all combined* (default) / *every combination* (warn > 64 lines); apply on top of Capitalised (default) / as-is / both. Same-letter picks never share a line (D11). Plus custom rule lines (D12).

### 4.3 Step: Suffixes & prefixes → `suffix.rule`

A `:` ("nothing") line is included by default (toggleable).

| Group | Controls | Generated lines |
|---|---|---|
| Symbols | chips `! @ # $ ? * . _ -` + custom | `$!`, `$@` … |
| Numbers | from/to (0–99), padding none/padded/both | `$9 $9` |
| Years | from/to (1990–current), digits four/two/both | `$1 $9 $9 $8` |
| Year + symbol | checkbox | `$1 $9 $9 $8 $!` |
| Number + symbol | checkbox | `$1 $2 $3 $!` |
| Dates / birthdays | rows: date + formats (DDMM, MMDD, DDMMYY, YYYY, DDMMYYYY, MMDDYYYY) | `$0 $8 $0 $5` |
| Custom strings | textarea | each char → `$X` |
| Position | Append (default) / Prepend / Both | |

Output order: nothing · symbols · numbers (each followed by number+symbol lines) · years (each followed by year+symbol lines) · dates · custom. Duplicates removed. This reproduces the cheat-sheet `suffix.rule`.

**Prepend:** `^` inserts at the front, so characters are emitted in reverse: `2024` = `^4 ^2 ^0 ^2`. Prepend-only writes `prefix.rule`. Both: `prefix.rule` + `suffix.rule`, stacked `-r case.rule -r prefix.rule -r suffix.rule`, with a size warning.

### 4.4 Step: Password policy → grep filter

| Control | Default | Filter |
|---|---|---|
| Min length | 8 (0 = off) | `grep -E '^.{N,}$'` |
| Max length | off | `grep -E '^.{N,M}$'` (merged with min) |
| Require uppercase | on | `grep '[A-Z]'` |
| Require lowercase | on | `grep '[a-z]'` |
| Require digit | on | `grep '[0-9]'` |
| Require symbol | off | `grep '[^A-Za-z0-9]'` |
| Min digits | off (N ≥ 2) | `grep -E '([0-9].*){N}'` |
| Any 3 of 4 classes | off | `awk '{c=0; if(/[A-Z]/)c++; if(/[a-z]/)c++; if(/[0-9]/)c++; if(/[^A-Za-z0-9]/)c++; if(c>=3)print}'` |

Every command is prefixed with `LC_ALL=C` (D6). Presets: None · Windows AD default (7+, 3 of 4) · Common corporate (8+, upper, lower, digit) · Strict (12+, all four). `policy.ts` mirrors the chain in TS; tests run the real grep/awk and compare.

### 4.5 Step: Target & attack

**Hash input (optional):** pasted hashes → `cat > hash.txt <<'RF_EOF'`. `username:hash` → `--username`. Shadow lines → D18. secretsdump lines → D13.

**Hash type identifier** (client-side, hex patterns case-insensitive):

| Pattern | Mode |
|---|---|
| 32 hex | **ambiguous** → ask where it came from: web DB → MD5 `0`, SAM/secretsdump → NTLM `1000` |
| 40 hex | SHA-1 `100` |
| 64 hex | SHA-256 `1400` |
| 128 hex | SHA-512 `1700` |
| `^\$2[aby]\$` | bcrypt `3200` |
| `^\$1\$` | MD5crypt `500` |
| `^\$5\$` | SHA-256crypt `7400` |
| `^\$6\$` | SHA-512crypt `1800` |
| `^\$y\$` | yescrypt → John: `john --format=crypt` |
| `^\$[PH]\$` | phpass `400` |
| `^\*[A-F0-9]{40}$` | MySQL 4.1+ `300` |
| `^\$krb5tgs\$23\$` | Kerberoast `13100` |
| `^\$krb5asrep\$23\$` | AS-REP `18200` |
| `^\$DCC2\$` | DCC2 `2100` |
| `user::domain:chal:…` | NetNTLMv2 `5600` (NetNTLMv1 `5500` if 48-hex response) |
| `user:rid:lm:nt:::` | secretsdump → NTLM `1000` (D13) |

Manual `-m` dropdown with search overrides detection. Slow modes (`3200`, `1800`, `7400`, `500`, `13100`, `2100`) are labelled **slow** and feed the time estimate.

**Offline (hashcat)**, default: `-O`, `-w 1–4`, `--force` (off; tooltip: only on VMs that refuse to start, can give wrong results), `-o cracked.txt`, `--status`, `--potfile-disable` (D9). Rule mode: **pre-generate** (`--stdout` → filter → `-a 0 policy.list`, default) or **on the fly** (`-a 0 hash.txt words.list -r case.rule -r suffix.rule`, skips the policy filter, warning). Always ends with `--show` (D9).

**Online (spray):** ssh, ftp, smb, winrm, rdp, http-post-form, mssql. nxc for smb/winrm/rdp/mssql/ssh/ftp (`--continue-on-success`), hydra for http-post-form (`-t 4`). Fields: host, users file or single user, http-post-form path/params (`^USER^`/`^PASS^`)/failure string. Lockout banner with candidate count and `nxc smb <t> -u u -p p --pass-pol`.

### 4.6 Live preview
"Preview word" dropdown (user's words, or type one; default first word or `bella`). Shows all candidates for that word after dedupe; policy-passing bold, failing greyed + struck through, toggle to hide failing. Uses the built-in rule engine (§7).

### 4.7 Size estimate
- Upper bound: `words × caseLines × suffixLines (× prefixLines)`.
- Exact count: full generation + dedupe + policy in a Web Worker when the upper bound ≤ 5,000,000; otherwise "≈ upper bound". Debounce 300 ms.
- Time: count ÷ speed for the hash mode and hardware profile (§6.4). Green < 1 min, amber < 1 h, red ≥ 1 h. Online: count ÷ ~10 tries/s, always a warning.

---

## 5. Output Format (the core feature)

### 5.1 Principles
1. Files are written with **quoted heredocs** (`<<'RF_EOF'`): `$`, `!`, backticks and `\` are literal. No `echo -e`, no loops, no `$(…)` in generated file content. (This also avoids the Parrot/Pwnbox colour-code bug: no loops write to files.)
2. Delimiter `RF_EOF`; if a content line equals it, `RF_EOF_2`, etc.
3. Every user value outside a heredoc is quoted with `shq()` (`'` → `'\''`), or left bare when it only contains safe characters (`shArg()`).
4. Work dir: `mkdir -p ruleforge && cd ruleforge` (name editable).
5. Each block has a header: `: '== 2. case.rule (8 rules) ==='` when pasted, `# ── 2. case.rule (8 rules) ───` in the downloaded file (D4).
6. No trailing whitespace in rule files except where it is the rule itself (`$ `: warning chip).

### 5.2 Output modes
- **Steps** (default): one card per step with its own Copy button: workdir · (cewl) · words.list · case.rule · suffix.rule (+ prefix.rule) · generate `mut.list` · filter → `policy.list` + `wc -l` · (hash.txt) · crack or spray · `--show`.
- **One script**: D5. Copy all + Download `ruleforge.sh` (Blob, no network).

### 5.3 Example output (golden reference)

Input: words `bella`, `london`; Capitalise + keep; leet a→@, o→0 (each + combined); symbols `!`; years 2023–2024; year+symbol; policy 8+, upper, lower, digit; mode 0.

Step cards (Steps mode) as written by the download variant; the Copy-all variant is in `tests/fixtures/example53.paste.sh`.

```bash
# ── 1. Workdir ────────────────────────────────
mkdir -p ruleforge && cd ruleforge

# ── 2. words.list (2 words) ───────────────────
cat > words.list <<'RF_EOF'
bella
london
RF_EOF

# ── 3. case.rule (5 rules) ────────────────────
cat > case.rule <<'RF_EOF'
:
c
c sa@
c so0
c sa@ so0
RF_EOF

# ── 4. suffix.rule (6 rules) ──────────────────
cat > suffix.rule <<'RF_EOF'
:
$!
$2 $0 $2 $3
$2 $0 $2 $3 $!
$2 $0 $2 $4
$2 $0 $2 $4 $!
RF_EOF

# ── 5. Generate candidates ────────────────────
hashcat words.list -r case.rule -r suffix.rule --stdout | LC_ALL=C sort -u > mut.list

# ── 6. Filter to policy ───────────────────────
LC_ALL=C grep -E '^.{8,}$' mut.list | LC_ALL=C grep '[A-Z]' | LC_ALL=C grep '[a-z]' | LC_ALL=C grep '[0-9]' > policy.list
wc -l policy.list

# ── 7. Crack ──────────────────────────────────
hashcat -m 0 -a 0 hash.txt policy.list
hashcat -m 0 hash.txt --show
```

---

## 6. Mode B — Mask Builder

### 6.1 Slot editor
Row of slots; each `?l ?u ?d ?h ?H ?s ?a ?b ?1–?4` or Literal (1 char). `+ slot`, remove, drag to reorder, duplicate last. Quick-type field (`?u?l?l?l?d?d?s`) synced both ways. Literal `?` = `??`. "From example": `Summer2024!` → `?u?l?l?l?l?l?d?d?d?d?s`, and "keep letters literal" → `Summer?d?d?d?d?s`. Masks are always single-quoted in output.

### 6.2 Custom charsets
`-1` … `-4` from checkboxes (`?l ?u ?d ?s`) + extra literal chars → `-1 '?l?d'`. Size = union of characters.

### 6.3 Options
`--increment` with `--increment-min` / `--increment-max`. Hybrid `-a 6` (wordlist + mask) and `-a 7` (mask + wordlist) reusing Mode A `words.list`. `.hcmask` file via heredoc (D19) → `hashcat -a 3 hash.txt masks.hcmask`.

### 6.4 Keyspace & time
`?l`=26 `?u`=26 `?d`=10 `?h`=16 `?H`=16 `?s`=33 `?a`=95 `?b`=256, literal=1, custom=unique chars. Keyspace = product (BigInt); increment = sum over lengths. Exact + human form. Time = keyspace ÷ speed; hardware profiles in `src/data/speeds.ts`, labelled rough, user-overridable (`hashcat -b -m <mode>`):

| Profile | Fast hash (MD5/NTLM) | Slow hash (bcrypt cost 5 / sha512crypt) |
|---|---|---|
| VM CPU (4 cores) | ~100 MH/s | ~1–5 kH/s |
| Laptop GPU (mid-range) | ~20 GH/s | ~20–100 kH/s |
| Desktop GPU (high-end) | ~100+ GH/s | ~200+ kH/s |

Above 24 h: red, "Too big — tighten the mask".

### 6.5 Example
```bash
hashcat -m 1000 -a 3 hash.txt -1 '?l?d' '?u?1?1?1?1?1?d?d' --increment --increment-min 6
```

---

## 7. Built-in Rule Engine

`src/engine/rules.ts`: a subset of hashcat rule functions working on **bytes**, matching hashcat exactly.

| Fn | Meaning |
|---|---|
| `:` | no-op |
| `l` `u` `c` `C` `t` | case ops (`c` = first upper, rest lower; `C` = first lower, rest upper), ASCII only |
| `TN` | toggle at position N (0-9, A-Z = 10-35) |
| `r` `d` | reverse, duplicate |
| `$X` `^X` | append / prepend byte |
| `sXY` | replace all X with Y |
| `@X` | purge X |
| `[` `]` | delete first / last |

Spaces between functions are optional. Unknown function → parse error. Max 31 functions per line → warning. Stacking = every combination of one line per file, in file order. **Golden tests** compare against real hashcat output in `tests/fixtures/` (D7).

---

## 8. Presets

| Preset | Contents |
|---|---|
| **Exam quick** | keep, `c`; symbols `! @`; numbers 0–9; years current−3…current; year+symbol |
| **Cheat-sheet toolbox** | exactly the cheat-sheet files: `case.rule` 8 lines (`: c u c sa@ c so0 c sa@ so0 c se3 c sa@ so0 se3 si1`), `suffix.rule` 366 lines (`:` + `! @ # $ ? *` + 0–99 + years 1990–2026 × [none + 6 symbols]) |
| **Corporate** | seasons + months as base words, `c`, years current−2…current+1, symbols `! @ #` with year+symbol, policy 8+ upper/lower/digit |
| **Thorough** | keep, `c`, `u`; all leet each + combined; numbers 0–999; years 1950–current; all symbols; year+symbol; number+symbol |

Test: the toolbox preset reproduces the cheat-sheet files byte for byte (fixtures written by the cheat-sheet script).

---

## 9. State, Sharing, Privacy

- One typed `AppState` → JSON.
- Autosave to `localStorage` (try/catch, toggle).
- Share → URL hash `#c=<base64url(deflate(JSON))>` (native `CompressionStream`). Words and hashes excluded by default ("include words (they may identify the target)", off). Hash fragment only, never query strings.
- Google Analytics 4 only with consent (cookie banner, Accept/Decline, "Cookie settings" in the footer); off when no measurement ID is set; never in the offline file; page views without `#fragment`/`?query`. CSP allows only Google Analytics hosts (see D25).
- Footer: "Everything runs in your browser: your hashes, words and commands never leave it." + "Made by dirkx.dev".

---

## 10. Project Structure

```
ruleforge/
├─ index.html · netlify.toml · package.json · vite.config.ts · README.md · CLAUDE.md · SPEC.md
├─ docs/cheatsheet.md          # source material: the hashcat cheat sheet
├─ scripts/gen-fixtures.mjs     # regenerates tests/fixtures with real hashcat
├─ src/
│  ├─ main.tsx · App.tsx · state.ts · presets.ts
│  ├─ engine/  rules.ts · generateRules.ts · wordlist.ts · policy.ts · mask.ts · hashid.ts · estimate.ts
│  ├─ output/  shell.ts · buildSteps.ts · buildScript.ts
│  ├─ worker/  count.worker.ts
│  ├─ data/    hashModes.ts · speeds.ts
│  ├─ ui/      wizard/ (one component per step) · mask/ · Preview.tsx · Output.tsx · components/
│  └─ styles/main.css
└─ tests/  *.test.ts · fixtures/
```

Data flow: **UI → `AppState` → pure functions in `engine/` → `output/` builds `Step[]` → UI renders.** The UI holds no logic.

---

## 11. Test Plan (must-pass)

| Area | Cases |
|---|---|
| `shq()` | `it's` → `'it'\''s'`; `$(id)`, backticks, `!`, newline are inert; round-trip in real bash and zsh |
| heredoc | `RF_EOF` line → delimiter change; `$`, `\`, `` ` ``, `!` written byte-exact by real bash and zsh |
| Rule engine | each function; matches real hashcat fixtures (single rules + stacked toolbox + §5.3) |
| Prepend | `2024` → `^4 ^2 ^0 ^2` → `2024bella` |
| Suffix gen | 0–99 = 100 lines; padding; 2-digit years; year+symbol count; dedupe |
| Leet | same-letter picks never share a line; every-combination count = ∏(k+1) − 1 |
| Policy | TS filter == real `LC_ALL=C` grep/awk chain on a sample list (incl. UTF-8) |
| Preset toolbox | case = 8, suffix = 366, byte-exact vs the cheat-sheet script output |
| Output | §5.3 golden; D5 subshell wrapping; D8/D9 flags |
| Mask | `?u?l?d` = 6,760; `?a`×8 = 95⁸ exact; increment sum; custom charset dedupe; `??` |
| From example | `Summer2024!` → `?u?l?l?l?l?l?d?d?d?d?s` |
| Hash ID | each row; 32-hex ambiguous; `$y$` → John; secretsdump |
| E2E (`npm run test:e2e`) | generated script run with real hashcat: download `.sh` via bash; Copy-all pasted through a pty into interactive bash 5 and `zsh -f`, typed and bracketed → files byte-exact, `policy.list` == TS prediction, hash cracked. UI in Chrome (playwright-core) under the production CSP: wizard, worker count, presets, hash ID, mask builder, share round-trip, 375 px, offline file over file:// with zero network requests |

---

## 12. UX Details

- Dark theme default, light toggle. Monospace for code.
- Every control has a one-line tooltip in cheat-sheet wording.
- Copy buttons show "Copied ✓" for 1.5 s. Ctrl/Cmd+Alt+C = copy all (D14).
- Wizard steps show a one-line summary in the step bar ("8 rules · leet: a,o,e,i").
- Accessible: labelled inputs, focus rings, `aria-live` on the size estimate.
- Responsive down to 375 px.
- Warnings as inline chips: `--force`, huge lists, online spraying, `$ ` space rule, slow hash + big list, `-O` length (D10), potfile (D9).

---

## 13. Milestones

1. ✅ **Scaffold**: Vite + React + TS + Vitest + oxlint/Prettier, `netlify.toml`, `CLAUDE.md`. (Netlify connection: done by the owner.)
2. ✅ **Engine core**: `shell.ts`, `rules.ts`, `generateRules.ts`, `policy.ts`, `presets.ts` + tests, real-hashcat fixtures.
3. ✅ **Output builder**: `buildSteps`, `buildScript` + §5.3 golden test, D4/D5/D8/D9.
4. ✅ **UI Mode A wizard**: steps (words, case, suffix, policy), output panel, copy/download.
5. ✅ **Preview + estimates**: rule-engine preview, Web Worker counting.
6. ✅ **Attack step**: hash ID, hashcat options, online spray builder.
7. ✅ **Mode B**: mask builder, custom charsets, keyspace/time, hybrid `-a 6/7`, `.hcmask`.
8. ✅ **Presets UI, share links, localStorage.**
9. ✅ **Polish**: tooltips, a11y, mobile, offline single-file build, README.

---

## 14. v2 Ideas
- Dictionary step with rockyou + built-in rules (best64 / dive / toggles1), `-a 1` combination, `hashcat --identify` hint (D3).
- John the Ripper rule export (`[List.Rules:RuleForge]`).
- Import an existing `.rule` file and edit it visually.
- Username-based mutations; full-name mangler (`John Smith` → `jsmith`, `john.smith`, `smithj` …).
- PRINCE-style combinations.
