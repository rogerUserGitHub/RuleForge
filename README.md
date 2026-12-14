# RuleForge

Guided builder for targeted hashcat attacks: base words → case/leet rules → suffix rules → password-policy filter → crack or spray, plus a mask builder. It outputs ready-to-paste shell commands (bash or zsh) that create `words.list`, `case.rule`, `suffix.rule` … on your Kali / Parrot / Pwnbox machine and run the pipeline.

The app never cracks anything and never sends data anywhere: everything runs in your browser.

**For authorized security testing only.**

## Development

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit + golden tests
npm run build      # dist/ + dist/ruleforge.html (offline single file)
npm run test:e2e   # paste into real bash/zsh + crack with real hashcat; UI in Chrome under the production CSP
```

## How it works

1. **Target**: paste hashes (plain, `user:hash`, `/etc/shadow`, secretsdump); the type is detected (32 hex asks MD5 vs NTLM).
2. **Words**: OSINT words, seasons, months, common bases, optional CeWL.
3. **Case & leet** → `case.rule`.
4. **Suffixes** → `suffix.rule` / `prefix.rule`.
5. **Policy** → `grep`/`awk` filter (`LC_ALL=C`).
6. **Attack**: hashcat options or an online spray (nxc / hydra).
7. **Run**: copy step by step, or _Copy all_ (runs in a `( set -euo pipefail … )` subshell so errors can't close your terminal), or download `ruleforge.sh`.

The live preview and counts use a TypeScript port of the hashcat rule functions, tested line for line against real `hashcat --stdout`. A **Mask Builder** mode covers `-a 3/6/7`, custom charsets, increment, `.hcmask` and keyspace/time estimates.

**Offline:** the footer links `ruleforge.html`, a single self-contained file you can keep on your VM.

Golden tests compare the built-in rule engine with real `hashcat --stdout` output stored in `tests/fixtures/`. To regenerate them you need hashcat installed (`brew install hashcat` or `apt install hashcat`), then `npm run fixtures`.

## SEO

Besides the builder (`/`), the site has three static pages that search engines and no-JS visitors can read: `/guide/` (what it does, the steps, a worked example), `/hash-modes/` (hashcat `-m` cheat sheet) and `/faq/`, plus `/privacy/` (linked from the footer). Each has its own title, description, canonical URL, social-card tags and JSON-LD. The build writes `robots.txt` and `sitemap.xml`. The canonical URL comes from Netlify's `URL` variable (set `SITE_URL` to override). After the first deploy, add the site to Google Search Console (URL-prefix property) and submit `/sitemap.xml`.

## Analytics (optional)

Google Analytics 4 runs only after a visitor clicks **Accept** in the cookie banner. Set the measurement ID in Netlify → Site configuration → Environment variables as `VITE_GA_MEASUREMENT_ID` (see `.env.example`), then redeploy. Without it, or with the placeholder `G-XXXXXXXXXX`, there is no banner and no tracking. GA receives page views only (address without `#…`/`?…`); hashes, words and commands never leave the browser. The offline file never contains analytics.

## Deploy (Netlify, free tier)

1. Push this repo to GitHub.
2. Netlify → **Add new site** → **Import from Git** → pick the repo.
3. Netlify reads `netlify.toml` (build command, `dist/`, Node 22, security headers incl. a strict CSP).

See `SPEC.md` for the full specification.
