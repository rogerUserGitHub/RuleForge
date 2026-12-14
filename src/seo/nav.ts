/** Site tabs, shared by the React header and the static pages. */
/** `privacy` is linked from the footer only, not the tab row. */
export type PageId = 'builder' | 'guide' | 'hash-modes' | 'faq' | 'privacy'

export const NAV: readonly { id: PageId; href: string; label: string }[] = [
  { id: 'builder', href: '/', label: 'Builder' },
  { id: 'guide', href: '/guide/', label: 'Guide' },
  { id: 'hash-modes', href: '/hash-modes/', label: 'Hash modes' },
  { id: 'faq', href: '/faq/', label: 'FAQ' },
]
