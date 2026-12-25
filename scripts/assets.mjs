import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs'
import { feature } from 'topojson-client'

mkdirSync('src/assets/flags', { recursive: true })
const automatic =
  'AE AT AU BE CA CH CL CO CR CZ DE DK EE EG ES FI FR GB GR HK HU IE IL IS IT JP KR LT LU LV MX NL NO NZ PL PT SE SG SI SK TR US'.split(
    ' ',
  )
const other = Object.keys(JSON.parse(readFileSync('src/data/manual.json')))
const world = Object.keys(JSON.parse(readFileSync('src/data/world.json')))
for (const id of [...automatic, ...world, ...other]) {
  copyFileSync('node_modules/country-flag-icons/1x1/' + id + '.svg', 'src/assets/flags/' + id + '.svg')
}
copyFileSync('node_modules/country-flag-icons/LICENSE', 'public/flags-license.txt')

// Project Natural Earth shorelines onto a small, evenly spaced halftone grid.
const atlas = JSON.parse(readFileSync('node_modules/world-atlas/land-50m.json'))
const polygons = feature(atlas, atlas.objects.land).features[0].geometry.coordinates
let dots = ''
for (let y = 2; y < 212; y += 5) {
  const lat = (113 - y) / 1.34
  const xs = []
  for (const [ring] of polygons) {
    for (let i = 1; i < ring.length; i++) {
      const [a, b] = ring[i - 1],
        [c, d] = ring[i]
      if (b > lat != d > lat) xs.push(258 + (a + ((c - a) * (lat - b)) / (d - b)) * 1.44)
    }
  }
  xs.sort((a, b) => a - b)
  for (let x = 3; x < 520; x += 5)
    if (xs.filter((edge) => edge < x).length % 2) dots += 'M' + x + ' ' + y + 'h.01'
}
writeFileSync(
  'src/assets/world.svg',
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 520 212"><path d="${dots}" stroke="#c0d2fa" stroke-width="3.05" stroke-linecap="round"/></svg>`,
)
