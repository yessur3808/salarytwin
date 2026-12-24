// Capture the real default calculator with only example figures for public link previews.
import { chromium } from 'playwright'
import { resolve } from 'node:path'
import { existsSync } from 'node:fs'
import site from '../site.json' with { type: 'json' }
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined),
})
try {
  const page = await browser.newPage({
    colorScheme: 'light',
    timezoneId: 'UTC',
    viewport: { width: 1200, height: 630 },
    javaScriptEnabled: true,
  })
  await page.route('**/*', (route) => {
    const url = route.request().url()
    if (!url.startsWith(site.url)) return route.abort()
    return route.fulfill({ path: resolve('dist', url.slice(site.url.length) || 'index.html') })
  })
  await page.goto(site.url, { timeout: 6000 })
  await page.addStyleTag({
    content: `
    header{border:none;background:transparent}
    header .wrap{height:112px}
    .intro{height:184px}
    .intro p{font-size:21px;max-width:565px}
    h1{font-size:48px}
    .world{width:45%}
    .brand{font-size:38px}
    .brand img{width:54px;height:54px}
    .calculator{margin-top:14px}
    nav,section[aria-label="Salary comparison"],.guide{display:none}
  `,
  })
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: 'public/share.png' })
} finally {
  await browser.close()
}
