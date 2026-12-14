/**
 * Static, crawlable page content (rendered into index.html at build time by the `seo` plugin in
 * vite.config.ts). One source for the visible guide/FAQ and the JSON-LD, so they never disagree.
 * Answers are trusted HTML written here, never user input.
 */
import { HASH_MODES } from '../data/hashModes.ts'
import { NAV, type PageId } from './nav.ts'

export const SITE_NAME = 'RuleForge'
export const TITLE = 'RuleForge – Hashcat Rule & Custom Wordlist Generator (OSCP, CPTS)'
export const DESCRIPTION =
  'Free hashcat rule and custom wordlist generator. Turn OSINT into leetspeak and year/symbol rules, filter by password policy, build masks. Paste-ready commands.'
export const OG_DESCRIPTION =
  'When rockyou.txt fails: build a targeted wordlist, hashcat rules, a password-policy filter and masks step by step, with paste-ready bash/zsh commands. Runs in your browser.'

export interface PageMeta {
  path: string
  title: string
  description: string
  /** Shorter title for social cards. */
  ogTitle: string
}

export const PAGES: Record<PageId, PageMeta> = {
  builder: {
    path: '/',
    title: TITLE,
    description: DESCRIPTION,
    ogTitle: 'RuleForge – hashcat rules & custom wordlists, step by step',
  },
  guide: {
    path: '/guide/',
    title: 'Targeted Password Cracking with hashcat Rules: Step-by-Step Guide',
    description:
      'When rockyou.txt fails: build a custom wordlist from OSINT, add leetspeak and year/symbol rules, filter to the password policy, crack with hashcat.',
    ogTitle: 'Targeted password cracking with hashcat, step by step',
  },
  'hash-modes': {
    path: '/hash-modes/',
    title: 'hashcat Hash Modes (-m): NTLM, sha512crypt, Kerberoast Cheat Sheet',
    description:
      'Which hashcat -m do you need? Modes for NTLM, NetNTLMv2, /etc/shadow ($6$, $y$ yescrypt), Kerberoast, AS-REP, bcrypt and more, with where each hash comes from.',
    ogTitle: 'hashcat hash modes (-m) cheat sheet',
  },
  faq: {
    path: '/faq/',
    title: 'hashcat Rules & Wordlists FAQ: Leetspeak, Policy Filter, Masks',
    description:
      'Answers with commands: custom hashcat wordlists, rules that add years and symbols, leetspeak, policy filtering, mask keyspace and password spraying.',
    ogTitle: 'hashcat rules & wordlists: questions and answers',
  },
  privacy: {
    path: '/privacy/',
    title: 'Privacy Policy – RuleForge',
    description:
      'What RuleForge stores and sends: your hashes and words stay in your browser. Google Analytics only after you accept cookies. How to withdraw consent.',
    ogTitle: 'RuleForge privacy policy',
  },
}

const FAVICON =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%230b3d91'/%3E%3Cpath d='M7 12h14l4-3v6l-4-1h-3v4l4 6H10l4-6v-4H7z' fill='%23ffffff'/%3E%3C/svg%3E"

/** Everything in <head> except scripts: title, description, canonical, social cards, icons, JSON-LD. */
export function headHtml(id: PageId, siteUrl: string): string {
  const p = PAGES[id]
  const url = siteUrl + p.path
  return [
    '<meta charset="UTF-8" />',
    '<meta name="viewport" content="width=device-width, initial-scale=1.0" />',
    `<title>${esc(p.title)}</title>`,
    `<meta name="description" content="${esc(p.description)}" />`,
    `<link rel="canonical" href="${url}" />`,
    '<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />',
    '<meta name="referrer" content="no-referrer" />',
    '<meta name="theme-color" content="#0b3d91" />',
    '<meta name="color-scheme" content="light dark" />',
    '<meta property="og:type" content="website" />',
    '<meta property="og:site_name" content="RuleForge" />',
    `<meta property="og:title" content="${esc(p.ogTitle)}" />`,
    `<meta property="og:description" content="${esc(p.description)}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${siteUrl}/og.png" />`,
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="630" />',
    '<meta property="og:image:alt" content="RuleForge: words, case and leet rules, suffix rules, policy filter, hashcat" />',
    '<meta name="twitter:card" content="summary_large_image" />',
    `<meta name="twitter:title" content="${esc(p.ogTitle)}" />`,
    `<meta name="twitter:description" content="${esc(p.description)}" />`,
    `<meta name="twitter:image" content="${siteUrl}/og.png" />`,
    `<link rel="icon" href="${FAVICON}" />`,
    '<link rel="apple-touch-icon" href="/apple-touch-icon.png" />',
    `<script type="application/ld+json">${jsonLd(id, siteUrl)}</script>`,
  ].join('\n    ')
}

/** Tabs row (static pages; the React header renders the same NAV). */
export function tabsHtml(active: PageId): string {
  const links = NAV.map(
    (n) =>
      `<a href="${n.href}"${n.id === active ? ' aria-current="page" class="on"' : ''}>${esc(n.label)}</a>`,
  ).join('')
  return `<nav class="site-tabs" aria-label="Site">${links}</nav>`
}

export function headerHtml(active: PageId): string {
  return `<header class="topbar">
      <div class="brand">
        <span class="logo" aria-hidden="true">⚒</span>
        <a class="brand-name" href="/">RuleForge</a>
        <span class="tagline">hashcat rules, wordlists &amp; masks → paste-ready commands</span>
      </div>
      <div class="topbar-controls"><a class="btn btn-primary btn-band" href="/">Open the builder</a></div>
      ${tabsHtml(active)}
    </header>`
}

export function footerHtml(): string {
  return `<footer class="footer">
      <p><strong>For authorized security testing only.</strong> RuleForge runs entirely in your browser: your hashes, words and commands never leave it.</p>
      <p class="footer-links">${NAV.map((n) => `<a href="${n.href}">${esc(n.label)}</a>`).join('')}<a href="/privacy/">Privacy</a><button type="button" class="link-button" data-cookie-settings>Cookie settings</button></p>
      <p class="footer-credit">Made by <a href="https://www.dirkx.dev" referrerpolicy="origin">dirkx.dev</a></p>
    </footer>`
}

export interface Faq {
  q: string
  a: string
}

export const FAQ: readonly Faq[] = [
  {
    q: 'How do I make a custom wordlist for hashcat from OSINT?',
    a: `Collect what you found about the target: names, pets, kids, the city, the company, products, hobbies, sports teams. Add words from their website with CeWL (<code>cewl -d 2 -m 5 -w cewl.list http://target</code>). Put one word per line in <code>words.list</code>, lowercase it, and let rules create the variations: <code>hashcat words.list -r case.rule -r suffix.rule --stdout | sort -u &gt; mut.list</code>. RuleForge writes every one of these files for you.`,
  },
  {
    q: 'How do I write a hashcat rule that adds a year and a symbol?',
    a: `The <code>$</code> function appends one character, so <code>$2 $0 $2 $4 $!</code> turns <code>bella</code> into <code>bella2024!</code>. Put <code>c</code> in front to capitalise the first letter: <code>c $2 $0 $2 $4 $!</code> gives <code>Bella2024!</code>. Keep case rules and suffix rules in two files and pass both with <code>-r case.rule -r suffix.rule</code>: hashcat then tries every case rule with every suffix rule.`,
  },
  {
    q: 'How do I make leetspeak rules for hashcat?',
    a: `<code>sXY</code> replaces every X with Y: <code>sa@</code> turns a into @, <code>so0</code> o into 0, <code>se3</code> e into 3, <code>ss$</code> s into $. Combine them on one line: <code>c sa@ so0</code> turns <code>password</code> into <code>P@ssw0rd</code>. Real users usually swap one or two letters, not all of them, so one line per swap plus one line with all swaps covers most passwords without blowing up the list.`,
  },
  {
    q: 'How do I filter a wordlist to match a password policy?',
    a: `hashcat has no policy option for wordlist attacks. Generate the candidates with <code>--stdout</code>, then keep only the ones the policy allows: <code>LC_ALL=C grep -E '^.{8,}$' mut.list | LC_ALL=C grep '[A-Z]' | LC_ALL=C grep '[a-z]' | LC_ALL=C grep '[0-9]' &gt; policy.list</code>. Find the policy with <code>nxc smb TARGET -u USER -p PASS --pass-pol</code> or from the sign-up page. A smaller list cracks faster and costs fewer attempts against a lockout.`,
  },
  {
    q: 'Which hashcat mode (-m) do I need for my hash?',
    a: `See the <a href="/hash-modes/">hash mode table</a> or run <code>hashcat --identify hash.txt</code>. A 32-character hex hash is ambiguous: from a web app database it is usually MD5 (<code>-m 0</code>), from SAM or secretsdump it is NTLM (<code>-m 1000</code>). Linux <code>/etc/shadow</code> hashes start with <code>$6$</code> (<code>-m 1800</code>), <code>$1$</code> (<code>-m 500</code>) or <code>$y$</code> (yescrypt, <code>-m 36100</code> on hashcat 7 and later, otherwise John the Ripper).`,
  },
  {
    q: 'Why does hashcat run but crack nothing?',
    a: `The most common cause is the wrong <code>-m</code>: hashcat gives no error, it just finds nothing. Next: extra fields in the hash file (shadow lines must be cut to <code>user:hash</code> and cracked with <code>--username</code>), or a password that simply is not in the list. Lab and exam hashes usually crack in minutes; if it runs for hours, check the mode and the hash file first.`,
  },
  {
    q: 'How do I calculate the keyspace and time of a hashcat mask?',
    a: `Multiply the size of every position: <code>?l</code> and <code>?u</code> are 26, <code>?d</code> is 10, <code>?s</code> is 33 and <code>?a</code> is 95. <code>?u?l?l?l?l?l?d?d</code> is 26<sup>6</sup> × 10<sup>2</sup> ≈ 30.9 billion candidates. Divide by your speed from <code>hashcat -b -m MODE</code>. RuleForge's Mask Builder does this live, including <code>--increment</code>, custom charsets and hybrid attacks (<code>-a 6</code>, <code>-a 7</code>).`,
  },
  {
    q: 'How do I build a password spraying list without locking out accounts?',
    a: `Read the lockout threshold first (<code>--pass-pol</code>) and stay well below it per observation window. Keep the list short and likely: season + year, month + year, company + year, <code>Welcome1</code>-style bases, all filtered to the password policy. Then spray with <code>nxc smb TARGET -u users.txt -p list.txt --continue-on-success</code> or hydra for SSH, FTP and web logins.`,
  },
  {
    q: 'Does RuleForge send my hashes or wordlists anywhere?',
    a: `No. Hashes, words, settings and the generated commands stay in your browser; nothing you type is sent anywhere. If you accept analytics cookies, Google Analytics counts page views (the page address without anything after <code>#</code>, plus browser and country). If you decline, nothing is loaded from Google. The offline HTML file contains no analytics at all and makes no network requests, so you can open it on a VM without internet.`,
  },
  {
    q: 'Is RuleForge free?',
    a: 'Yes. It is free, needs no account and works in any modern browser. Use it only on systems you are authorized to test.',
  },
]

/** Minimal HTML escaping for text that comes from our own data files. */
export function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** Plain text for JSON-LD: drop tags, decode the few entities used above. */
export function toText(html: string): string {
  return html
    .replace(/<sup>(\d+)<\/sup>/g, '^$1')
    .replace(/<[^>]+>/g, '')
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
}

export function faqHtml(): string {
  return FAQ.map(
    (f) =>
      `<details class="faq-item"><summary><h3>${esc(f.q)}</h3></summary><p>${f.a}</p></details>`,
  ).join('\n')
}

export function hashTableRows(): string {
  return HASH_MODES.map(
    (m) =>
      `<tr><td><code>-m ${m.mode}</code></td><td>${esc(m.name)}</td><td>${esc(m.source ?? '')}</td><td><code>${esc(m.example)}</code></td></tr>`,
  ).join('\n')
}

export function jsonLd(id: PageId, siteUrl: string): string {
  const home = `${siteUrl}/`
  const app = {
    '@type': 'WebApplication',
    '@id': `${siteUrl}/#app`,
    name: SITE_NAME,
    url: home,
    description: OG_DESCRIPTION,
    applicationCategory: 'SecurityApplication',
    operatingSystem: 'Any (runs in the browser)',
    browserRequirements: 'Requires JavaScript',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    featureList: [
      'Custom wordlist generator from OSINT and CeWL',
      'hashcat case, leetspeak, prefix and suffix rule generator',
      'Password policy filter (grep/awk) for wordlists',
      'Hash type identification and hashcat -m mode picker',
      'Mask builder with keyspace and time calculator, .hcmask files',
      'Password spraying commands for nxc and hydra',
      'Paste-ready bash and zsh scripts, offline single-file version',
    ],
    keywords:
      'hashcat rules, hashcat rule generator, custom wordlist generator, password policy filter, hashcat mask calculator, leetspeak rules, OSCP, CPTS, password cracking, password spraying',
  }
  const page = PAGES[id]
  const crumbs = {
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'RuleForge', item: home },
      { '@type': 'ListItem', position: 2, name: page.ogTitle, item: siteUrl + page.path },
    ],
  }
  const faq = {
    '@type': 'FAQPage',
    '@id': `${siteUrl}/faq/#faq`,
    mainEntity: FAQ.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: toText(f.a) },
    })),
  }
  const graph =
    id === 'builder'
      ? [app]
      : id === 'faq'
        ? [faq, crumbs]
        : id === 'privacy'
          ? [{ '@type': 'WebPage', name: page.title, url: siteUrl + page.path }, crumbs]
          : [
              {
                '@type': 'TechArticle',
                headline: page.title,
                description: page.description,
                url: siteUrl + page.path,
                isPartOf: { '@id': `${siteUrl}/#app` },
              },
              crumbs,
            ]
  // `</` would end the <script> element early.
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(
    /<\//g,
    '<\\/',
  )
}
