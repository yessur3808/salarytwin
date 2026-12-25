import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { locations, manualCountries } from '../src/finance.ts'
import { matchLocation, timeZoneSuggestion, type Boundaries } from '../src/location.ts'

const map: Boundaries = JSON.parse(
  readFileSync(new URL('../public/regions.json', import.meta.url), 'utf8'),
)
const match = (latitude: number, longitude: number, accuracy = 35) =>
  matchLocation(map, { latitude, longitude, accuracy })

test('The boundary index contains only supported locations and covers each tax model', () => {
  const ids = [...locations, ...manualCountries].map((c) => c.id)
  assert.deepEqual(Object.keys(map).sort(), ids.sort())
})

const points: Record<string, [number, number]> = {
  'US-NY-NYC': [40.7128, -74.006],
  'US-CA': [37.7749, -122.4194],
  'US-TX': [30.26, -97.74],
  'US-DC': [38.89, -77.03],
  'US-PA-PHL': [39.9526, -75.1652],
  'US-MO-KC': [39.0997, -94.5786],
  'US-MO-STL': [38.627, -90.1994],
  'US-MI-DET': [42.3314, -83.0458],
  'US-NJ': [40.7282, -74.0776],
  'US-HI': [21.3069, -157.8583],
  'US-AK': [61.2181, -149.9003],
  'GB-ENG': [51.5074, -0.1278],
  'GB-SCT': [55.9533, -3.1883],
  'GB-NIR': [54.5973, -5.9301],
  'GB-WLS': [51.4816, -3.1791],
  'CA-ON': [43.65, -79.38],
  'CA-QC': [45.5017, -73.5673],
  'CA-BC': [49.2827, -123.1207],
  'CA-AB': [51.0447, -114.0719],
  JP: [35.6762, 139.6503],
  EG: [30.0444, 31.2357],
  HK: [22.3193, 114.1694],
  FR: [48.8566, 2.3522],
  SG: [1.3521, 103.8198],
  IN: [19.076, 72.8777],
  AU: [-33.8688, 151.2093],
  DE: [52.52, 13.405],
  AE: [25.2048, 55.2708],
  NZ: [-36.8509, 174.7645],
  ZA: [-33.9249, 18.4241],
  IE: [53.3498, -6.2603],
  BR: [-23.55, -46.63],
  FI: [60.1699, 24.9384],
  DK: [55.6761, 12.5683],
  NL: [52.3676, 4.9041],
}
test('City boundaries take priority over states and regional lookups preserve tax jurisdictions', () => {
  for (const [id, [latitude, longitude]] of Object.entries(points)) {
    assert.equal(match(latitude, longitude)?.id, id)
  }
  assert.equal(match(40.7128, -74.006, 300)?.id, 'US-NY-NYC')
  assert.equal(match(37.7749, -122.4194, 2000)?.id, 'US-CA')
  assert.equal(match(19.076, 72.8777)?.model, 'manual')
})

test('Ambiguous, missing and invalid positions do not invent a home region', () => {
  assert.equal(match(0, 0), undefined)
  assert.equal(match(40.7128, -74.006, 10000), undefined)
  assert.equal(match(51.5074, -0.1278, 80000), undefined)
  assert.equal(match(91, 0), undefined)
  assert.equal(match(NaN, 0), undefined)
  assert.equal(match(19.076, 72.8777, -1), undefined)
  assert.equal(
    matchLocation(
      {
        DE: [
          [
            [0, 0, 20000, 0, 0, 20000, -20000, 0],
            [5000, 5000, 10000, 0, 0, 10000, -10000, 0],
          ],
        ],
      },
      { latitude: 1, longitude: 1, accuracy: 10 },
    ),
    undefined,
  )
})

test('Hong Kong covers waterfronts, islands and reclaimed land but stops at the border', () => {
  for (const [lat, lon] of [
    [22.2819, 114.1589], // Central
    [22.2868, 114.15], // Sheung Wan
    [22.291, 114.2], // North Point
    [22.29, 114.17], // Victoria Harbour
    [22.308, 113.9185], // airport
    [22.307, 114.26], // Tseung Kwan O
    [22.3, 114.015], // Discovery Bay
    [22.21, 114.029], // Cheung Chau
  ]) {
    assert.equal(match(lat, lon, 500)?.id, 'HK')
  }
  assert.equal(match(22.5431, 114.0579)?.id, 'CN')
  assert.notEqual(match(22.1987, 113.5439)?.id, 'HK')
  assert.equal(match(22.3193, 114.1694, 40000), undefined)
})

test('Only named zones with an unambiguous calculator suggest a starting location', () => {
  assert.equal(timeZoneSuggestion('Asia/Hong_Kong')?.currency, 'HKD')
  assert.equal(timeZoneSuggestion('Africa/Cairo')?.currency, 'EGP')
  assert.equal(timeZoneSuggestion('Hongkong')?.id, 'HK')
  assert.equal(timeZoneSuggestion('Asia/Singapore')?.id, 'SG')
  for (const zone of [
    'Asia/Shanghai',
    'Etc/GMT-8',
    'UTC',
    'America/New_York',
    'Europe/London',
    'America/Toronto',
    'unknown',
  ])
    assert.equal(timeZoneSuggestion(zone), undefined)
})
