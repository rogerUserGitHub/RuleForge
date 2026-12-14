/** Entry for the static pages (guide, hash modes, FAQ): styles + the theme the user picked in the app. */
import { initConsent } from './analytics/consent.ts'
import './styles/main.css'

try {
  const prefs = JSON.parse(localStorage.getItem('ruleforge:prefs:v1') ?? 'null') as {
    theme?: string
  } | null
  if (prefs?.theme === 'dark') document.documentElement.dataset.theme = 'dark'
} catch {
  /* storage unavailable: keep the light default */
}

initConsent(import.meta.env.VITE_GA_MEASUREMENT_ID)
