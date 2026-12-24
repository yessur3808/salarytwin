import site from '../site.json' with { type: 'json' }
import { pages } from '../src/pages.ts'
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined),
})
try {
  const page = await browser.newPage()
  page.setDefaultTimeout(4000)
  const errors = []
  const base = new URL(site.url).pathname
  const home = 'https://app.test' + base
  page.on('console', (msg) => {
    if (msg.type() === 'error' && msg.text().includes('React')) errors.push(msg.text())
  })
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('https://app.test/**', (r) => {
    const url = new URL(r.request().url())
    if (!url.pathname.startsWith(base)) throw new Error('Outside Pages base ' + url.href)
    const path = url.pathname.slice(base.length) + (url.pathname.endsWith('/') ? 'index.html' : '')
    return r.fulfill({ path: resolve('dist', path) })
  })
  await page.route('https://api.frankfurter.dev/**', (r) => r.abort())
  const btn = (name) => page.getByRole('button', { name })
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto(home)
  const bg = () => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)
  const dark = await bg()
  assert.equal(await btn('System default').getAttribute('aria-pressed'), 'true')
  await page.emulateMedia({ colorScheme: 'light' })
  const light = await bg()
  assert.notEqual(light, dark)
  await btn('Dark mode').click()
  await btn('Estimated take-home').click()
  assert.match(await page.locator('dialog').innerText(), /2026\/27/)
  assert.equal(
    await page
      .locator('dialog a')
      .first()
      .getAttribute('href')
      .then((u) => u.startsWith('https://www.gov.uk/')),
    true,
  )
  await btn('Close').click()
  await page.reload()
  assert.equal(await bg(), dark)
  await btn('Light mode').click()
  await page.emulateMedia({ colorScheme: 'dark' })
  assert.equal(await bg(), light)
  await btn('System default').click()
  assert.equal(await bg(), dark)
  await btn('Add location').click()
  await page.getByRole('searchbox').fill('NYC')
  await page.keyboard.press('Enter')
  await btn('New York City').click()
  assert.match(await page.locator('dialog').innerText(), /Resident city tax/)
  await btn('Close').click()
  await btn('Add location').click()
  await btn('Enter a local rate').click()
  await page.getByRole('searchbox').fill('United States')
  await page.keyboard.press('Enter')
  await page.locator('form input').fill('Denver')
  await btn('Continue to tax rate').click()
  await page.locator('form input').fill('28')
  await btn('Use this rate').click()
  await btn('Share comparison').click()
  const customLink = await page.getByLabel('Comparison link').inputValue()
  await page.goto('about:blank')
  await page.goto(customLink)
  assert.match(await page.locator('.results').innerText(), /Denver/)
  assert.match(await page.locator('.results').innerText(), /New York City/)
  await page.emulateMedia({ colorScheme: 'light' })
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 830 })
    await page.goto(home)
    await page.locator('.result').first().waitFor()
    const gross = page.getByLabel('Gross salary', { exact: true })
    const result = page.locator('.big').first()
    assert.match(await result.innerText(), /48,257/)
    await gross.click()
    await gross.pressSequentially('80000')
    assert.equal(await gross.inputValue(), '80,000')
    await btn('Monthly').click()
    assert.equal(await gross.inputValue(), '6,666.67')
    await btn('Yearly').click()
    assert.equal(await gross.inputValue(), '80,000')
    await gross.fill('0')
    assert.equal(await page.locator('.result').count(), 0)
    await gross.fill('72000')
    await btn('Your country').click()
    await page.getByRole('searchbox').fill('usa')
    await page.keyboard.press('Enter')
    assert.equal(await page.locator('dialog .choice').count(), 56)
    await page.locator('dialog').getByRole('button', { name: 'California CA' }).click()
    assert.match(await result.innerText(), /\$/)
    assert.match(await page.locator('.result .name').first().innerText(), /England/)
    await btn('Add location').click()
    await page.getByRole('searchbox').fill('japan')
    await btn('Japan').click()
    await btn('Standard local rates').click()
    assert.equal(await page.locator('.result').count(), 8)
    await btn('Japan').click()
    assert.match(await page.locator('dialog').innerText(), /JPY/)
    await btn('Remove from comparison').click()
    assert.equal(await page.locator('.result').count(), 7)
    await btn('Local currency').click()
    await btn('All in USD').click()
    assert.ok((await page.locator('.required small').allInnerTexts()).every((t) => t === 'USD'))
    if (width < 701) await btn('Sort results').click()
    await btn('Gross salary needed').click()
    const values = (await page.locator('.required strong').allInnerTexts()).map((s) =>
      Number(s.replace(/[^0-9.]/g, '')),
    )
    assert.deepEqual(
      values,
      values.toSorted((a, b) => a - b),
    )
    await btn('Texas').click()
    assert.match(await page.locator('dialog').innerText(), /State or DC income tax/)
    await btn('Change state').click()
    assert.equal(await page.locator('dialog .choice').count(), 55)
    await btn('New York NY').click()
    for (const name of ['Texas', 'Scotland', 'Quebec']) {
      await btn('Add location').click()
      await page.getByRole('searchbox').fill(name)
      await page.keyboard.press('Enter')
    }
    await btn('Add location').click()
    await page.getByRole('searchbox').fill('Switzerland')
    await page.keyboard.press('Enter')
    await btn('Enter a local rate').click()
    await page.locator('form input').fill('Bern')
    await btn('Continue to tax rate').click()
    await page.locator('form input').fill('24')
    await btn('Use this rate').click()
    await btn('How it works').click()
    await page.keyboard.press('Escape')
    await btn('Share').click()
    const link = await page.getByLabel('Comparison link').inputValue()
    await page.goto('about:blank')
    await page.goto(link)
    assert.equal(await gross.inputValue(), '72,000')
    assert.match(await page.locator('.country-field').innerText(), /California/)
    const list = await page.locator('.results').innerText()
    for (const place of ['Bern', 'Texas', 'New York', 'Scotland', 'Québec', 'Ontario'])
      assert.ok(list.includes(place), place)

    await btn('Add location').click()
    await page.getByRole('searchbox').fill('India')
    await btn('India INR').click()
    await page.locator('form input').fill('21.5')
    await btn('Use this rate').click()
    assert.match(await page.locator('.result').first().innerText(), /21.5%/)
    await page.locator('.result').first().click()
    await btn('Edit your').click()
    await page.locator('form input').fill('27')
    await btn('Use this rate').click()
    assert.match(await page.locator('.result').first().innerText(), /27.0%/)
    await btn('Your country').click()
    await page.getByRole('searchbox').fill('India')
    await btn('India INR').click()
    assert.equal(await page.locator('form input').inputValue(), '27')
    await btn('Use this rate').click()
    assert.match(await result.innerText(), /52,560/)
    await btn('Add location').click()
    await page.getByRole('searchbox').fill('United States')
    await page.keyboard.press('Enter')
    await btn('Add all').click()
    assert.equal(
      await page.locator('.result .name small').filter({ hasText: 'United States' }).count(),
      51,
    )
    console.log('Interaction checks passed at ' + width + ' px')
  }
  for (const p of pages) {
    await page.goto(home + p.slug)
    await page.waitForLoadState('networkidle')
    assert.equal(await page.locator('h1').innerText(), p.heading)
    assert.equal(await page.locator('.result').count(), p.to.length)
    assert.equal(await page.locator('.guide aside a').count(), pages.length - 1)
    assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), site.url + p.slug)
    assert.ok(
      await page.evaluate(() => Array.from(document.images).every((img) => img.naturalWidth > 0)),
    )
    await btn('Monthly').click()
    assert.match(await page.locator('.summary .big').innerText(), /month/)
    await page.locator('.guide aside a').first().click()
    assert.notEqual(page.url(), home + p.slug)
  }
  const { locations, manualCountries } = await import('../src/finance.ts')
  const codes = [...locations.map((c) => c.id), ...manualCountries.map((c) => c.id + ':24')]
  await page.goto(
    pathToFileURL(resolve(site.name + '.html')).href + '#gross=98000&to=' + codes.join(','),
  )
  await page.locator('.result').first().waitFor()
  await btn('Dark mode').click()
  assert.equal(await bg(), dark)
  await page.evaluate(() => document.fonts.ready)
  assert.equal(await page.locator('.result').count(), 267)
  assert.ok(await page.evaluate(() => Array.from(document.images).every((img) => img.naturalWidth > 0)))
  await btn('Share').click()
  assert.match(await page.getByLabel('Comparison summary').inputValue(), /98,000/)
  await btn('Close').click()
  for (const width of [320, 375, 510, 600, 768, 900, 1000, 1440]) {
    await page.setViewportSize({ width, height: 820 })
    const issues = await page.evaluate(() =>
      [document.documentElement, ...document.querySelectorAll('.calculator,.result,.toolbar')]
        .filter((e) => e.scrollWidth > e.clientWidth + 1)
        .map((e) => e.innerText.slice(0, 40)),
    )
    assert.deepEqual(issues, [], width + 'px overflow: ' + JSON.stringify(issues))
  }
  assert.deepEqual(errors, [])
  console.log(
    'Standalone file renders all flags and destinations offline, with no row overflow at 8 widths.',
  )
} finally {
  await browser.close()
}
