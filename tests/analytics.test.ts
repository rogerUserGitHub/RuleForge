import { describe, expect, it } from 'vitest'
import { GA_PLACEHOLDER, cleanLocation, measurementId } from '../src/analytics/consent.ts'

describe('analytics config', () => {
  it('only a real GA4 ID turns analytics on', () => {
    expect(measurementId(undefined)).toBeNull()
    expect(measurementId('')).toBeNull()
    expect(measurementId(GA_PLACEHOLDER)).toBeNull()
    expect(measurementId('UA-12345-1')).toBeNull()
    expect(measurementId('G-<script>')).toBeNull()
    expect(measurementId(' g-ab12cd34ef ')).toBe('G-AB12CD34EF')
  })

  it('never sends the #fragment (share links) or ?query to GA', () => {
    expect(cleanLocation('https://x.netlify.app/#c=abc')).toBe('https://x.netlify.app/')
    expect(cleanLocation('https://x.netlify.app/faq/?q=1#top')).toBe('https://x.netlify.app/faq/')
  })
})
