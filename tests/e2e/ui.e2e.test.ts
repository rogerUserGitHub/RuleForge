/**
 * UI smoke test in a real browser (installed Google Chrome via playwright-core), against
 * `vite preview` serving dist/ with the production security headers (CSP) from netlify.toml.
 * Run: npm run build && npm run test:e2e
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium, type Browser, type Locator, type Page } from 'playwright-core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const ROOT = join(import.meta.dirname, '../..')
const SHOTS = join(ROOT, 'tests/e2e/screenshots')
const PORT = 4179
const URL = `http://localhost:${PORT}/`
const CHROME = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find(existsSync)
const canRun =
  !!CHROME &&
  existsSync(join(ROOT, 'dist/index.html')) &&
  existsSync(join(ROOT, 'dist/ruleforge.html'))

let server: ChildProcess
let browser: Browser

async function waitForServer(): Promise<void> {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(URL)).ok) return
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 100))
  }
  throw new Error('preview server did not start')
}

async function newPage(width = 1280): Promise<{ page: Page; errors: string[] }> {
  const ctx = await browser.newContext({
    viewport: { width, height: 900 },
    permissions: ['clipboard-read', 'clipboard-write'],
  })
  const page = await ctx.newPage()
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto(URL)
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  return { page, errors }
}

/** Click a wizard step in the stepper (not the Back/Next buttons). */
const goStep = (page: Page, name: string) =>
  page
    .locator('.stepper')
    .getByRole('button', { name: new RegExp(name) })
    .click()

const visible = (l: Locator) => l.first().waitFor({ state: 'visible', timeout: 10_000 })

async function clipboard(page: Page, re: RegExp): Promise<string> {
  let text = ''
  await expect
    .poll(async () => (text = await page.evaluate(() => navigator.clipboard.readText())), {
      timeout: 5000,
    })
    .toMatch(re)
  return text
}

describe.skipIf(!canRun)('UI in Chrome (production build + CSP)', () => {
  beforeAll(async () => {
    mkdirSync(SHOTS, { recursive: true })
    server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], {
      cwd: ROOT,
      stdio: 'ignore',
    })
    await waitForServer()
    browser = await chromium.launch({ executablePath: CHROME, headless: true })
  })

  afterAll(async () => {
    await browser?.close()
    server?.kill()
  })

  it('serves the CSP header', async () => {
    const res = await fetch(URL)
    const csp = res.headers.get('content-security-policy') ?? ''
    expect(csp).toContain("default-src 'self'")
    // Only Google Analytics may be contacted (and only after consent; see analytics tests).
    expect(csp).toMatch(/connect-src https:\/\/\*\.google-analytics\.com [^;]*;/)
    expect(csp).not.toMatch(/connect-src[^;]*('self'|\*[ ;])/)
  })

  it('walks the wizard, previews, counts in the worker, and copies all', async () => {
    const { page, errors } = await newPage()
    await goStep(page, 'Words')
    await page.getByLabel('OSINT words').fill('bella\nlondon')
    await goStep(page, 'Case & leet')
    await page.getByRole('button', { name: 'a→@' }).click()
    await page.getByRole('button', { name: 'o→0' }).click()

    // Preview uses the rule engine; policy-passing candidates are not struck through.
    const preview = page.getByRole('list', { name: 'Candidates for bella' })
    await expect.poll(() => preview.locator('li.pass').allTextContents()).toContain('Bell@2024!')

    // Exact count comes from the Web Worker (blob: worker must be allowed by the CSP).
    await expect
      .poll(() => page.locator('.size-line').allTextContents(), { timeout: 10_000 })
      .toEqual(expect.arrayContaining([expect.stringMatching(/unique → [\d,]+ after policy/)]))

    await goStep(page, 'Run')
    await visible(page.getByRole('heading', { name: /Run it/ }))
    await page.getByRole('button', { name: 'Copy all' }).first().click()
    const clip = await clipboard(page, /RF_EOF/)
    expect(clip).toContain("cat > words.list <<'RF_EOF'\nbella\nlondon\nRF_EOF")
    expect(clip).toContain('set -euo pipefail')
    await page.screenshot({ path: join(SHOTS, 'run-desktop.png'), fullPage: true })
    expect(errors).toEqual([])
  })

  it('detects hashes and asks MD5 vs NTLM', async () => {
    const { page, errors } = await newPage()
    await page.getByLabel('Hashes (optional)').fill('5f4dcc3b5aa765d61d8327deb882cf99')
    await visible(page.getByText('32 hex: MD5 or NTLM'))
    await page.getByText('Web app database → MD5 (0)').click()
    await expect
      .poll(() => page.locator('.stepper-summary').first().textContent())
      .toMatch(/-m 0 MD5/)
    await page.getByLabel('Hashes (optional)').fill('root:$6$abc$def:19000:0:99999:7:::')
    await visible(page.getByText(/shadow lines/))
    await page.screenshot({ path: join(SHOTS, 'target-desktop.png'), fullPage: true })
    expect(errors).toEqual([])
  })

  it('mask builder: from example, keyspace, command', async () => {
    const { page, errors } = await newPage()
    await page.locator('.topbar').getByText('Mask Builder').click()
    await page.getByLabel('From an example password').fill('Summer2024!')
    await page.getByRole('button', { name: /^Use \?u\?l/ }).click()
    await expect
      .poll(() => page.getByLabel('Quick type').inputValue())
      .toBe('?u?l?l?l?l?l?d?d?d?d?s')
    await visible(page.getByRole('heading', { name: 'Keyspace' }))
    await visible(
      page.locator('.code').filter({ hasText: "-a 3 hash.txt '?u?l?l?l?l?l?d?d?d?d?s'" }),
    )
    await page.screenshot({ path: join(SHOTS, 'mask-desktop.png'), fullPage: true })
    expect(errors).toEqual([])
  })

  it('share link round-trips without words by default', async () => {
    const { page, errors } = await newPage()
    await goStep(page, 'Words')
    await page.getByLabel('OSINT words').fill('secretcorp')
    await goStep(page, 'Suffixes')
    await page.getByRole('button', { name: '@', exact: true }).click()
    await page.getByRole('button', { name: 'Share config' }).click()
    await page.getByRole('button', { name: 'Copy link' }).click()
    const link = await clipboard(page, /#c=[A-Za-z0-9_-]+$/)
    const { page: p2 } = await newPage()
    await p2.goto(link)
    await visible(p2.getByText('Loaded a shared config.'))
    await goStep(p2, 'Words')
    expect(await p2.getByLabel('OSINT words').inputValue()).toBe('')
    await goStep(p2, 'Suffixes')
    expect(
      await p2.getByRole('button', { name: '@', exact: true }).getAttribute('aria-pressed'),
    ).toBe('true')
    expect(errors).toEqual([])
  })

  it('offline single file works from file:// without any network request', async () => {
    const file = join(ROOT, 'dist/ruleforge.html')
    const ctx = await browser.newContext()
    const page = await ctx.newPage()
    const requests: string[] = []
    const errors: string[] = []
    page.on('request', (r) => {
      if (
        !r.url().startsWith('file:') &&
        !r.url().startsWith('data:') &&
        !r.url().startsWith('blob:')
      )
        requests.push(r.url())
    })
    page.on('pageerror', (e) => errors.push(String(e)))
    await page.goto(`file://${file}`)
    await goStep(page, 'Words')
    await page.getByLabel('OSINT words').fill('bella')
    await expect
      .poll(() => page.locator('.size-line').allTextContents(), { timeout: 10_000 })
      .toEqual(expect.arrayContaining([expect.stringMatching(/unique → [\d,]+ after policy/)]))
    expect(await page.getByText('Download offline version').count()).toBe(0)
    expect(requests).toEqual([])
    expect(errors).toEqual([])
    await ctx.close()
  })

  it('guide, hash modes and FAQ are separate pages, readable without JavaScript', async () => {
    const ctx = await browser.newContext({ javaScriptEnabled: false })
    const page = await ctx.newPage()
    await page.goto(URL)
    expect(await page.title()).toMatch(/hashcat rule/i)
    expect(await page.locator('#guide, .faq-item, .guide-table').count()).toBe(0)
    const pages: [string, RegExp, string][] = [
      ['guide/', /Targeted password cracking/, '.guide-steps li'],
      ['hash-modes/', /hash modes/i, '.guide-table tbody tr'],
      ['faq/', /questions and answers/, '.faq-item'],
    ]
    for (const [path, h1, item] of pages) {
      await page.goto(URL + path)
      await visible(page.getByRole('heading', { level: 1, name: h1 }))
      expect(await page.locator(item).count(), path).toBeGreaterThan(5)
      expect(await page.locator('link[rel=canonical]').getAttribute('href')).toMatch(
        new RegExp(`/${path}$`),
      )
      expect(await page.locator('.site-tabs a[aria-current=page]').getAttribute('href')).toBe(
        '/' + path,
      )
    }
    await page.goto(URL + 'privacy/')
    await visible(page.getByRole('heading', { level: 1, name: /Privacy/ }))
    expect(await page.locator('.footer a[href="/privacy/"]').count()).toBe(1)
    for (const f of ['robots.txt', 'sitemap.xml', 'og.png'])
      expect((await fetch(URL + f)).ok, f).toBe(true)
    expect(await (await fetch(URL + 'sitemap.xml')).text()).toContain('/hash-modes/</loc>')
    await ctx.close()
  })

  it('tabs link the builder and the guide pages', async () => {
    const { page, errors } = await newPage()
    await page.locator('.site-tabs').getByRole('link', { name: 'Hash modes' }).click()
    await visible(page.locator('.guide-table'))
    await page.screenshot({ path: join(SHOTS, 'hash-modes.png'), fullPage: true })
    await page.locator('.site-tabs').getByRole('link', { name: 'FAQ' }).click()
    await page.locator('.faq-item summary').first().click()
    await page.screenshot({ path: join(SHOTS, 'faq.png'), fullPage: true })
    await page.locator('.site-tabs').getByRole('link', { name: 'Builder' }).click()
    await visible(page.locator('.stepper'))
    expect(errors).toEqual([])
  })

  it('has no horizontal scroll at 375 px', async () => {
    const { page, errors } = await newPage(375)
    for (const step of ['Target', 'Words', 'Case & leet', 'Suffixes', 'Policy', 'Attack', 'Run']) {
      await goStep(page, step)
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      )
      expect(overflow, step).toBeLessThanOrEqual(0)
    }
    await goStep(page, 'Suffixes')
    await page.screenshot({ path: join(SHOTS, 'suffix-mobile.png'), fullPage: true })
    await page.locator('.topbar').getByText('Mask Builder').click()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(0)
    for (const path of ['guide/', 'hash-modes/', 'faq/', 'privacy/']) {
      await page.goto(URL + path)
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      )
      expect(overflow, path).toBeLessThanOrEqual(0)
    }
    await page.screenshot({ path: join(SHOTS, 'faq-mobile.png'), fullPage: true })
    expect(errors).toEqual([])
  })
})
