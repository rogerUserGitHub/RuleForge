/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Google Analytics 4 ID (G-…). Empty or G-XXXXXXXXXX = analytics off. */
  readonly VITE_GA_MEASUREMENT_ID?: string
}
