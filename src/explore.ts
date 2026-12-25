import dataset from './data/percentiles.json' with { type: 'json' }
import {
  compare,
  countryCode,
  evaluateSalary,
  exchange,
  groups,
  locations,
  type Country,
  type Rates,
} from './finance.ts'
import type { TaxSettings } from './tax-settings.ts'
import type { Boundaries } from './location.ts'

export function scenarios(
  home: Country,
  annual: number,
  rates: Rates,
  settings: TaxSettings,
  selected: Country[],
) {
  const manual = [home, ...selected].filter((c) => c.model === 'manual')
  const destinations = new Map([...locations, ...manual].map((c) => [c.id, c]))
  return [...destinations.values()].map((dest) => {
    const same = evaluateSalary(
      home,
      annual,
      { country: dest, annual: annual * exchange(home, dest, rates) },
      rates,
      settings,
    )
    const match = dest.id === home.id ? same : compare(home, annual, dest, rates, settings)
    return { dest, same, match, netHome: same.take / same.fx }
  })
}
export type Scene = ReturnType<typeof scenarios>[number]

// Rank counts the percentile cutoffs reached. Below the median, use the
// next cutoff as the upper bound so a salary below P1 is in the bottom 1%.
export function incomeStanding(rank: number) {
  return rank >= 50 ? 'Top ' + (100 - rank) + '%' : 'Bottom ' + (rank + 1) + '%'
}

export function incomes(home: Country, annual: number, rates: Rates) {
  return groups
    .flatMap((dest) => {
      const data = dataset[countryCode(dest) as keyof typeof dataset]
      if (!data || data.currency !== dest.currency) return []
      const fx = exchange(home, dest, rates)
      const gross = annual * fx
      const rank = data.cuts.filter((cut) => gross >= cut).length
      const multiple = gross / data.cuts[49]
      return [{ dest, annual, fx, rank, gross, multiple, ...data }]
    })
    .sort((a, b) => b.rank - a.rank || b.multiple - a.multiple)
}

export const expenses = ['Housing', 'Groceries', 'Transport', 'Bills & utilities', 'Other spending']
export function budget(net: number, values: string[]) {
  const spent = values.reduce((sum, v) => sum + Number(v), 0)
  return { spent, left: net - spent }
}

export const cityLocations: Record<string, string> = {
  NL: 'Amsterdam',
  'US-TX': 'Austin',
  ES: 'Barcelona',
  DE: 'Berlin',
  CO: 'Bogotá',
  BE: 'Brussels',
  HU: 'Budapest',
  'US-IL': 'Chicago',
  EG: 'Cairo',
  DK: 'Copenhagen',
  'US-MI-DET': 'Detroit',
  AE: 'Dubai',
  IE: 'Dublin',
  'GB-SCT': 'Edinburgh',
  FI: 'Helsinki',
  HK: 'Hong Kong',
  'US-MO-KC': 'Kansas City',
  PT: 'Lisbon',
  'GB-ENG': 'London',
  MX: 'Mexico City',
  'US-FL': 'Miami',
  'CA-QC': 'Montréal',
  'US-NY-NYC': 'New York City',
  NO: 'Oslo',
  FR: 'Paris',
  'US-PA-PHL': 'Philadelphia',
  CZ: 'Prague',
  IT: 'Rome',
  'US-CA': 'San Francisco',
  'US-WA': 'Seattle',
  KR: 'Seoul',
  SG: 'Singapore',
  'US-MO-STL': 'St. Louis',
  SE: 'Stockholm',
  AU: 'Sydney',
  JP: 'Tokyo',
  'CA-ON': 'Toronto',
  'CA-BC': 'Vancouver',
  AT: 'Vienna',
  PL: 'Warsaw',
  CH: 'Zürich',
}

// Use the same delta-encoded boundaries as the on-device location lookup.
// Keep small islands and simplify the display only, never the lookup data.
export function mapPaths(map: Boundaries) {
  return Object.entries(map)
    .sort(([a], [b]) => a.length - b.length)
    .map(([id, polygons]) => {
      let d = ''
      for (const rings of polygons)
        for (const ring of rings) {
          let x = 0,
            y = 0,
            px = 0,
            py = 0
          for (let i = 0; i < ring.length; i += 2) {
            x += ring[i]
            y -= ring[i + 1]
            if (i && Math.abs(x - px) + Math.abs(y - py) < 900 && ring.length > 16) continue
            d += (i ? 'L' : 'M') + Math.round(x / 100) / 100 + ' ' + Math.round(y / 100) / 100
            px = x
            py = y
          }
          d += 'Z'
        }
      return { id, d }
    })
}
