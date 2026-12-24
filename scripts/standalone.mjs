// Package the same production app for offline use, including its font and artwork.
import { readFileSync, writeFileSync } from 'node:fs'
import site from '../site.json' with { type: 'json' }
const base = new URL(site.url).pathname
const asset = (path) => 'dist/' + path.slice(base.length)
const read = (path) => readFileSync(asset(path), 'utf8')
const uri = (path, mime) => 'data:' + mime + ';base64,' + readFileSync(asset(path)).toString('base64')
let html = read(base + 'index.html')
const script = read(html.match(/<script[^>]+src="([^"]+)"/)[1])
const style = read(html.match(/rel="stylesheet"[^>]+href="([^"]+)"/)[1]).replace(
  /url\((\/[^)]+\/assets\/[^)]+\.woff2)\)/g,
  (_, file) => 'url(' + uri(file, 'font/woff2') + ')',
)
const license = [
  'react',
  'react-dom',
  '@fontsource-variable/inter',
  'lucide-react',
  'country-flag-icons',
]
  .map((pkg) => pkg + '\n' + readFileSync('node_modules/' + pkg + '/LICENSE', 'utf8'))
  .concat(
    'Hong Kong district boundary data (simplified) © Government of the Hong Kong SAR, Home Affairs Department. Source: DATA.GOV.HK https://data.gov.hk/en-data/dataset/hk-had-json1-hong-kong-administrative-boundaries',
  )
  .join('\n\n')
html = html
  .replace(/<script[^>]+src="[^"]+"><\/script>/, '')
  .replace(/<link rel="stylesheet"[^>]+>/, () => '<style>' + style + '</style>')
  .replace(
    '</body>',
    () => '<script type="module">' + script.replace(/<\/script/gi, '<\\/script') + '</script></body>',
  )
  .replace(
    '</body>',
    () =>
      '<script type="application/json" id="location-boundaries">' +
      read(base + 'regions.json') +
      '</script></body>',
  )
  .replaceAll(base + 'globe.svg', uri(base + 'globe.svg', 'image/svg+xml'))
  .replace('</html>', () => '<!--\n' + license.replaceAll('--', '—') + '\n-->\n</html>')
writeFileSync(site.name + '.html', html)
writeFileSync('dist/licenses.txt', license)
