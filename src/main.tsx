import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import './styles/main.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Analytics + cookie banner: online build only; the offline file never contains it.
if (import.meta.env.MODE !== 'offline') {
  void import('./analytics/consent.ts').then((m) =>
    m.initConsent(import.meta.env.VITE_GA_MEASUREMENT_ID),
  )
}
