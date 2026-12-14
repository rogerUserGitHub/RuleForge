import { useEffect, useMemo, useState } from 'react'
import { buildPasteScript } from './output/buildScript.ts'
import { NAV } from './seo/nav.ts'
import { encodeShare } from './share.ts'
import { copyText } from './ui/clipboard.ts'
import { MaskBuilder, MaskEstimate } from './ui/mask/MaskBuilder.tsx'
import { OutputPanel } from './ui/OutputPanel.tsx'
import { StoreProvider, useStore } from './ui/store.tsx'
import { CountsProvider } from './ui/useCounts.tsx'
import { Wizard } from './ui/wizard/Wizard.tsx'

const OFFLINE_BUILD = import.meta.env.MODE === 'offline'

export function App() {
  return (
    <StoreProvider>
      <CountsProvider>
        <Shell />
      </CountsProvider>
    </StoreProvider>
  )
}

function Shell() {
  const { state, output, setNotice, notice } = useStore()
  const paste = useMemo(() => buildPasteScript(output.steps), [output.steps])

  // Alt+Shift+C: copy all (not while typing in a field). Ctrl/Cmd+Shift+C and Cmd+Alt+C open devtools.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyC')) return
      const t = e.target as HTMLElement | null
      if (
        t &&
        (t.tagName === 'INPUT' ||
          t.tagName === 'TEXTAREA' ||
          t.tagName === 'SELECT' ||
          t.isContentEditable)
      )
        return
      e.preventDefault()
      void copyText(paste).then((ok) => setNotice(ok ? 'All commands copied.' : 'Copy failed.'))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [paste, setNotice])

  return (
    <div className="app">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Header />
      <div className="notice" role="status" aria-live="polite">
        {notice}
      </div>
      <main id="main" className="layout">
        <div className="main-col">{state.mode === 'wordlist' ? <Wizard /> : <MaskBuilder />}</div>
        <div className="side-col">
          {state.mode === 'mask' && (
            <aside className="output-panel mask-estimate" aria-label="Keyspace">
              <MaskEstimate />
            </aside>
          )}
          <OutputPanel />
        </div>
      </main>
      <Footer />
    </div>
  )
}

function Header() {
  const { state, update, reset, prefs, setPrefs } = useStore()
  const [shareOpen, setShareOpen] = useState(false)
  return (
    <header className="topbar">
      <div className="brand">
        <span className="logo" aria-hidden="true">
          ⚒
        </span>
        <h1>RuleForge</h1>
        <span className="tagline">hashcat rules, wordlists &amp; masks → paste-ready commands</span>
      </div>
      <div className="topbar-controls">
        <div className="segmented" role="radiogroup" aria-label="Mode">
          {(
            [
              ['wordlist', 'Wordlist + Rules'],
              ['mask', 'Mask Builder'],
            ] as const
          ).map(([m, label]) => (
            <label key={m} className={state.mode === m ? 'on' : ''}>
              <input
                type="radio"
                name="mode"
                checked={state.mode === m}
                onChange={() => update((d) => void (d.mode = m))}
              />
              {label}
            </label>
          ))}
        </div>
        <button
          type="button"
          className="btn btn-small"
          onClick={() => {
            if (confirm('Reset everything to the defaults?')) reset()
          }}
        >
          Reset
        </button>
        <div className="popover-wrap">
          <button
            type="button"
            className="btn btn-small"
            aria-expanded={shareOpen}
            onClick={() => setShareOpen((o) => !o)}
          >
            Share config
          </button>
          {shareOpen && <SharePopover onClose={() => setShareOpen(false)} />}
        </div>
        <button
          type="button"
          className="btn btn-small btn-ghost"
          aria-label={`Switch to ${prefs.theme === 'dark' ? 'light' : 'dark'} theme`}
          onClick={() => setPrefs({ theme: prefs.theme === 'dark' ? 'light' : 'dark' })}
        >
          {prefs.theme === 'dark' ? '☀' : '☾'}
        </button>
      </div>
      {!OFFLINE_BUILD && (
        <nav className="site-tabs" aria-label="Site">
          {NAV.map((n) => (
            <a
              key={n.id}
              href={n.href}
              className={n.id === 'builder' ? 'on' : undefined}
              aria-current={n.id === 'builder' ? 'page' : undefined}
            >
              {n.label}
            </a>
          ))}
        </nav>
      )}
    </header>
  )
}

function SharePopover({ onClose }: { onClose: () => void }) {
  const { state, setNotice } = useStore()
  const [include, setInclude] = useState(false)
  return (
    <div className="popover" role="dialog" aria-label="Share config">
      <p>
        Creates a link with your settings in the URL fragment (<code className="inline">#c=…</code>
        ), which browsers never send to the server.
      </p>
      <label className="check">
        <input type="checkbox" checked={include} onChange={(e) => setInclude(e.target.checked)} />
        <span className="check-text">
          <span className="check-label">Include words, hashes, hosts and users</span>
          <span className="hint">They may identify the target. Off by default.</span>
        </span>
      </label>
      <div className="actions">
        <button
          type="button"
          className="btn btn-small btn-primary"
          onClick={async () => {
            const hash = await encodeShare(state, include)
            const url = `${location.origin}${location.pathname}${hash}`
            setNotice((await copyText(url)) ? 'Share link copied.' : url)
            onClose()
          }}
        >
          Copy link
        </button>
        <button type="button" className="btn btn-small btn-ghost" onClick={onClose}>
          Cancel
        </button>
      </div>
    </div>
  )
}

function Footer() {
  const { prefs, setPrefs } = useStore()
  return (
    <footer className="footer">
      <p>
        <strong>For authorized security testing only.</strong> Everything runs in your browser: your
        hashes, words and commands never leave it.
      </p>
      <p className="footer-links">
        <label className="check compact">
          <input
            type="checkbox"
            checked={prefs.autosave}
            onChange={(e) => setPrefs({ autosave: e.target.checked })}
          />
          <span>Remember my settings in this browser</span>
        </label>
        {!OFFLINE_BUILD && (
          <a href="ruleforge.html" download="ruleforge.html">
            Download offline version (single HTML file)
          </a>
        )}
        {!OFFLINE_BUILD && <a href="/privacy/">Privacy</a>}
        <button type="button" className="link-button" data-cookie-settings>
          Cookie settings
        </button>
      </p>
      <p className="footer-credit">
        Made by{' '}
        <a href="https://www.dirkx.dev" referrerPolicy="origin">
          dirkx.dev
        </a>
      </p>
    </footer>
  )
}
