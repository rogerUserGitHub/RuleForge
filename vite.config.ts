import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { defineConfig } from 'vitest/config'
import { resolve } from 'node:path'
import {
  PAGES,
  faqHtml,
  footerHtml,
  hashTableRows,
  headHtml,
  headerHtml,
} from './src/seo/content.ts'
import type { PageId } from './src/seo/nav.ts'

/** Public address: Netlify sets URL at build time; override with SITE_URL. */
const SITE_URL = (
  process.env.SITE_URL ??
  process.env.URL ??
  'https://rule-forge.netlify.app'
).replace(/\/+$/, '')

/** Fills the placeholders in the HTML pages and writes robots.txt + sitemap.xml. */
function seo(offline: boolean): Plugin {
  return {
    name: 'ruleforge-seo',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        // Function replacers: the content contains `$'` and `$&`, which a string replacement
        // would expand as special patterns.
        html = html
          .replace(/<!--RF_HEAD:([a-z-]+)-->/, (_, id: PageId) => headHtml(id, SITE_URL))
          .replace(/<!--RF_HEADER:([a-z-]+)-->/, (_, id: PageId) => headerHtml(id))
          .replace('<!--RF_FOOTER-->', () => footerHtml())
          .replace('<!--RF_HASH_MODES-->', () => hashTableRows())
          .replace('<!--RF_FAQ-->', () => faqHtml())
        const left = html.match(/<!--RF_[A-Z_:a-z-]*-->|%RF_[A-Z_]+%/)
        if (left) throw new Error(`unknown or unfilled placeholder ${left[0]}`)
        return html
      },
    },
    generateBundle() {
      if (offline) return
      const today = new Date().toISOString().slice(0, 10)
      const urls = Object.values(PAGES)
        .map(
          (p) =>
            `  <url>\n    <loc>${SITE_URL}${p.path}</loc>\n    <lastmod>${today}</lastmod>\n  </url>`,
        )
        .join('\n')
      this.emitFile({
        type: 'asset',
        fileName: 'robots.txt',
        source: `User-agent: *\nAllow: /\nDisallow: /ruleforge.html\n\nSitemap: ${SITE_URL}/sitemap.xml\n`,
      })
      this.emitFile({
        type: 'asset',
        fileName: 'sitemap.xml',
        source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
      })
    },
  }
}

/** Security headers from netlify.toml, so `vite preview` behaves like production (CSP included). */
function netlifyHeaders(): Record<string, string> {
  const toml = readFileSync(new URL('./netlify.toml', import.meta.url), 'utf8')
  const block = toml.split('[headers.values]')[1] ?? ''
  const headers: Record<string, string> = {}
  for (const m of block.matchAll(/^\s*([A-Za-z-]+)\s*=\s*"(.*)"\s*$/gm)) headers[m[1]!] = m[2]!
  return headers
}

const root = import.meta.dirname
const PAGE_INPUTS = {
  main: resolve(root, 'index.html'),
  guide: resolve(root, 'guide/index.html'),
  hashModes: resolve(root, 'hash-modes/index.html'),
  faq: resolve(root, 'faq/index.html'),
  privacy: resolve(root, 'privacy/index.html'),
}

// `vite build --mode offline` → dist-offline/index.html: one self-contained file (JS, CSS and
// the count worker inlined) to keep on an exam VM without internet.
export default defineConfig(({ mode }) => ({
  plugins: mode === 'offline' ? [react(), seo(true), viteSingleFile()] : [react(), seo(false)],
  // The offline file is the builder only; the guide pages are online.
  build:
    mode === 'offline'
      ? { outDir: 'dist-offline', emptyOutDir: true, copyPublicDir: false }
      : { rollupOptions: { input: PAGE_INPUTS } },
  preview: { headers: netlifyHeaders() },
  test: {
    include: ['tests/**/*.test.ts'],
    exclude: ['tests/e2e/**', 'node_modules/**'],
  },
}))
