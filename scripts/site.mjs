import { writeFileSync, readFileSync, mkdirSync } from 'node:fs'
import site from '../site.json' with { type: 'json' }
import { pages, render } from '../.ssr/render.js'

const template = readFileSync('dist/index.html', 'utf8')
const attr = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')
const image = site.url + 'share.png'
for (const page of pages) {
  const url = site.url + page.slug
  const title = page.title + ' | ' + site.name
  const graph = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': site.url + '#website',
        url: site.url,
        name: site.name,
        inLanguage: 'en',
      },
      {
        '@type': 'WebPage',
        url,
        name: title,
        description: page.description,
        inLanguage: 'en',
        isPartOf: { '@id': site.url + '#website' },
        mainEntity: {
          '@type': 'WebApplication',
          name: site.name + ' ' + page.label,
          url,
          description: page.description,
          applicationCategory: 'FinanceApplication',
          operatingSystem: 'Any',
          isAccessibleForFree: true,
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        },
      },
    ],
  }
  const meta = `<title>${attr(title)}</title>
    <link rel="canonical" href="${url}" />
    <link rel="sitemap" type="application/xml" href="${site.url}sitemap.xml" />
    <meta name="description" content="${attr(page.description)}" />
    <meta name="robots" content="index,follow,max-image-preview:large" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="${attr(site.name)}" />
    <meta property="og:title" content="${attr(title)}" />
    <meta property="og:description" content="${attr(page.description)}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:image" content="${image}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${attr(site.name)} international take-home pay calculator" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${attr(title)}" />
    <meta name="twitter:description" content="${attr(page.description)}" />
    <meta name="twitter:image" content="${image}" />
    <script type="application/ld+json">${JSON.stringify(graph).replaceAll('<', '\\u003c')}</script>`
  const html = template
    .replace(/<meta\s+name="description"[^>]*>/, '')
    .replace(/<title>.*?<\/title>/, () => meta)
    .replace('<div id="root"></div>', () => '<div id="root">' + render(url) + '</div>')
  mkdirSync('dist/' + page.slug, { recursive: true })
  writeFileSync('dist/' + page.slug + 'index.html', html)
}
writeFileSync(
  'dist/sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map((p) => '  <url><loc>' + site.url + p.slug + '</loc></url>').join('\n')}
</urlset>\n`,
)
writeFileSync('dist/.nojekyll', '')
