/**
 * Renders public/og.png (1200×630 social preview) and public/apple-touch-icon.png with Chrome.
 * Run: node scripts/gen-og.mjs  (needs Google Chrome; playwright-core is a devDependency)
 */
import { chromium } from 'playwright-core'

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const og = `<!doctype html><html><head><style>
body{margin:0;width:1200px;height:630px;font-family:'Helvetica Neue',Arial,sans-serif;background:#fff;color:#14171c;display:flex;flex-direction:column}
.band{background:#0b3d91;color:#fff;padding:34px 60px;display:flex;justify-content:space-between;align-items:center}
.band b{font-size:44px;letter-spacing:.1em;font-weight:800}
.band span{font-size:22px;opacity:.8;letter-spacing:.06em;text-transform:uppercase;font-weight:700}
.main{flex:1;padding:44px 60px 0;display:flex;flex-direction:column;gap:30px}
h1{margin:0;font-size:56px;line-height:1.08;letter-spacing:-.02em;font-weight:800;max-width:1000px}
.steps{display:flex;border:2px solid #14171c}
.step{flex:1;padding:16px 18px;border-left:1px solid #cdd2da;display:flex;gap:12px;align-items:center;font-size:22px;font-weight:700}
.step:first-child{border-left:0}
.n{width:34px;height:34px;border-radius:50%;background:#14171c;color:#fff;display:grid;place-items:center;font-size:18px;flex:none}
.step.on .n{background:#0b3d91}
.foot{margin-top:auto;border-top:3px solid #14171c;padding:18px 60px;font:600 24px Menlo,monospace;display:flex;justify-content:space-between}
.foot em{font-style:normal;color:#0b3d91}
</style></head><body>
<div class="band"><b>RULEFORGE</b><span>OSCP · CPTS · pentests</span></div>
<div class="main">
<h1>hashcat rules &amp; custom wordlists, step by step</h1>
<div class="steps">
<div class="step"><span class="n">1</span>Words</div>
<div class="step"><span class="n">2</span>Case &amp; leet</div>
<div class="step"><span class="n">3</span>Suffixes</div>
<div class="step"><span class="n">4</span>Policy</div>
<div class="step on"><span class="n">5</span>hashcat</div>
</div>
</div>
<div class="foot"><span>bella → <em>Bell@2024!</em></span><span>paste-ready bash / zsh</span></div>
</body></html>`
const icon = `<!doctype html><html><body style="margin:0;width:180px;height:180px;background:#0b3d91;display:grid;place-items:center">
<svg width="120" height="120" viewBox="0 0 32 32"><path d="M7 12h14l4-3v6l-4-1h-3v4l4 6H10l4-6v-4H7z" fill="#fff"/></svg></body></html>`

const browser = await chromium.launch({ executablePath: CHROME })
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
await page.setContent(og)
await page.screenshot({ path: 'public/og.png' })
await page.setViewportSize({ width: 180, height: 180 })
await page.setContent(icon)
await page.screenshot({ path: 'public/apple-touch-icon.png' })
await browser.close()
console.log('wrote public/og.png, public/apple-touch-icon.png')
