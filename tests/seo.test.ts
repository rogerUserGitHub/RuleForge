import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FAQ, PAGES, faqHtml, headHtml, jsonLd, toText } from '../src/seo/content.ts'

describe('SEO content', () => {
  for (const [id, p] of Object.entries(PAGES)) {
    it(`${id}: title and description fit search-result limits`, () => {
      expect(p.title.length).toBeLessThanOrEqual(70)
      expect(p.description.length).toBeGreaterThan(110)
      expect(p.description.length).toBeLessThanOrEqual(165)
    })
  }

  it('titles are unique per page', () => {
    const titles = Object.values(PAGES).map((p) => p.title)
    expect(new Set(titles).size).toBe(titles.length)
  })

  it('JSON-LD is valid JSON; the FAQ page mirrors the visible FAQ', () => {
    for (const id of Object.keys(PAGES) as (keyof typeof PAGES)[])
      expect(() => JSON.parse(jsonLd(id, 'https://x.netlify.app'))).not.toThrow()
    const data = JSON.parse(jsonLd('faq', 'https://x.netlify.app'))
    const faq = data['@graph'].find((g: { '@type': string }) => g['@type'] === 'FAQPage')
    expect(faq.mainEntity.map((q: { name: string }) => q.name)).toEqual(FAQ.map((f) => f.q))
    for (const q of faq.mainEntity) expect(q.acceptedAnswer.text).not.toMatch(/<|&gt;|&amp;/)
    expect(jsonLd('faq', 'x')).not.toContain('</')
    expect(headHtml('guide', 'https://x.netlify.app')).toContain(
      '<link rel="canonical" href="https://x.netlify.app/guide/" />',
    )
  })

  it('answers are balanced HTML', () => {
    for (const f of FAQ) {
      for (const tag of ['code', 'sup']) {
        expect(f.a.split(`<${tag}>`).length, f.q).toBe(f.a.split(`</${tag}>`).length)
      }
    }
    expect(faqHtml().match(/<details/g)).toHaveLength(FAQ.length)
    expect(toText('a <code>b &gt; c</code> 2<sup>6</sup>')).toBe('a b > c 2^6')
  })

  it('every page file has its placeholders', () => {
    const files: Record<string, string> = {
      builder: 'index.html',
      guide: 'guide/index.html',
      'hash-modes': 'hash-modes/index.html',
      faq: 'faq/index.html',
      privacy: 'privacy/index.html',
    }
    for (const [id, f] of Object.entries(files)) {
      const html = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')
      expect(html, f).toContain(`<!--RF_HEAD:${id}-->`)
      if (id !== 'builder') expect(html, f).toContain(`<!--RF_HEADER:${id}-->`)
    }
  })
})
