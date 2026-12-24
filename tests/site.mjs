import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import site from '../site.json' with { type: 'json' }
import { pages, example } from '../src/pages.ts'
const base = new URL(site.url).pathname
const urls = pages.map((p) => site.url + p.slug)
const sitemap = readFileSync('dist/sitemap.xml', 'utf8')
assert.deepEqual(
  [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]),
  urls,
)
const titles = new Set(),
  descriptions = new Set()
for (const p of pages) {
  const html = readFileSync('dist/' + p.slug + 'index.html', 'utf8')
  assert.ok(html.includes('<h1>' + p.heading + '</h1>'))
  assert.ok(html.includes(example(p)))
  assert.equal(html.match(/<h1>/g).length, 1)
  assert.equal(html.match(/rel="canonical"/g).length, 1)
  assert.ok(html.includes('rel="canonical" href="' + site.url + p.slug + '"'))
  assert.ok(html.includes('property="og:url" content="' + site.url + p.slug + '"'))
  assert.ok(html.includes('property="og:image" content="' + site.url + 'share.png"'))
  assert.ok(html.includes('name="description" content="' + p.description + '"'))
  assert.ok(!html.includes('noindex'))
  titles.add(html.match(/<title>(.+)<\/title>/)[1])
  descriptions.add(p.description)
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">(.+?)<\/script>/)[1])
  assert.equal(schema['@graph'][1].url, site.url + p.slug)
  for (const sibling of pages.filter((o) => o !== p))
    assert.ok(html.includes('href="' + base + sibling.slug + '"'))
  for (const [, url] of html.matchAll(/(?:src|href)="(\/[^"]+)"/g)) {
    assert.ok(url.startsWith(base), url)
    readFileSync('dist/' + url.slice(base.length) + (url.endsWith('/') ? 'index.html' : ''))
  }
}
assert.equal(titles.size, pages.length)
assert.equal(descriptions.size, pages.length)
const card = readFileSync('dist/share.png')
assert.deepEqual([card.readUInt32BE(16), card.readUInt32BE(20)], [1200, 630])
console.log(
  'Verified crawlable pages, project paths, sitemap, structured data, canonical URLs and social preview.',
)
