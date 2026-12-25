import { egyptGross, egyptTaxes } from './egypt.ts'
import { defaults, families, familyDetails, hkRentDeduction, type TaxSettings } from './tax-settings.ts'
import rules from './data/rules.json' with { type: 'json' }
import years from './data/years.json' with { type: 'json' }
import { cities, coverage, regions, tax, usTaxes, usGross, canadaTaxes } from './regions.ts'
import { worldTaxes, worldGross, worldRules } from './world-tax.ts'
import world from './data/world.json' with { type: 'json' }
import other from './data/manual.json' with { type: 'json' }
import tables from './data/oecd.json' with { type: 'json' }
import snapshot from './data/rates.json' with { type: 'json' }

type Model = keyof typeof tables | 'SGP' | 'ARE' | 'HKG' | 'EGY' | 'world' | 'manual'
export type Currency = keyof typeof snapshot | 'EUR'
export type Country = {
  id: string
  model: Model
  name: string
  currency: Currency
  symbol: string
  region?: string
  customRate?: number
}
const entries: [string, Model, string, Currency, string][] = [
  ['AU', 'AUS', 'Australia', 'AUD', '$'],
  ['AT', 'AUT', 'Austria', 'EUR', '€'],
  ['BE', 'BEL', 'Belgium', 'EUR', '€'],
  ['CA', 'CAN', 'Canada', 'CAD', '$'],
  ['CL', 'CHL', 'Chile', 'CLP', '$'],
  ['CO', 'COL', 'Colombia', 'COP', '$'],
  ['CR', 'CRI', 'Costa Rica', 'CRC', '₡'],
  ['CZ', 'CZE', 'Czechia', 'CZK', 'Kč'],
  ['DK', 'DNK', 'Denmark', 'DKK', 'kr'],
  ['EG', 'EGY', 'Egypt', 'EGP', 'E£'],
  ['EE', 'EST', 'Estonia', 'EUR', '€'],
  ['FI', 'FIN', 'Finland', 'EUR', '€'],
  ['FR', 'FRA', 'France', 'EUR', '€'],
  ['DE', 'DEU', 'Germany', 'EUR', '€'],
  ['GR', 'GRC', 'Greece', 'EUR', '€'],
  ['HK', 'HKG', 'Hong Kong', 'HKD', '$'],
  ['HU', 'HUN', 'Hungary', 'HUF', 'Ft'],
  ['IS', 'ISL', 'Iceland', 'ISK', 'kr'],
  ['IE', 'IRL', 'Ireland', 'EUR', '€'],
  ['IL', 'ISR', 'Israel', 'ILS', '₪'],
  ['IT', 'ITA', 'Italy', 'EUR', '€'],
  ['JP', 'JPN', 'Japan', 'JPY', '¥'],
  ['LV', 'LVA', 'Latvia', 'EUR', '€'],
  ['LT', 'LTU', 'Lithuania', 'EUR', '€'],
  ['LU', 'LUX', 'Luxembourg', 'EUR', '€'],
  ['MX', 'MEX', 'Mexico', 'MXN', '$'],
  ['NL', 'NLD', 'Netherlands', 'EUR', '€'],
  ['NZ', 'NZL', 'New Zealand', 'NZD', '$'],
  ['NO', 'NOR', 'Norway', 'NOK', 'kr'],
  ['PL', 'POL', 'Poland', 'PLN', 'zł'],
  ['PT', 'PRT', 'Portugal', 'EUR', '€'],
  ['SG', 'SGP', 'Singapore', 'SGD', '$'],
  ['SK', 'SVK', 'Slovakia', 'EUR', '€'],
  ['SI', 'SVN', 'Slovenia', 'EUR', '€'],
  ['KR', 'KOR', 'South Korea', 'KRW', '₩'],
  ['ES', 'ESP', 'Spain', 'EUR', '€'],
  ['SE', 'SWE', 'Sweden', 'SEK', 'kr'],
  ['CH', 'CHE', 'Switzerland', 'CHF', 'Fr'],
  ['TR', 'TUR', 'Türkiye', 'TRY', '₺'],
  ['AE', 'ARE', 'United Arab Emirates', 'AED', 'AED'],
  ['GB', 'GBR', 'United Kingdom', 'GBP', '£'],
  ['US', 'USA', 'United States', 'USD', '$'],
]
const names = new Intl.DisplayNames(['en'], { type: 'region' })
function country(id: string, currency: Currency, model: 'manual' | 'world'): Country {
  const symbol = new Intl.NumberFormat('en', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
  })
    .formatToParts(1)
    .find((p) => p.type === 'currency')!.value
  return { id, model, name: names.of(id)!, currency, symbol }
}
export const manualCountries = Object.entries(other).map(([id, currency]) =>
  country(id, currency as Currency, 'manual'),
)
export const groups: Country[] = entries.map(([id, model, name, currency, symbol]) => ({
  id,
  model,
  name,
  currency,
  symbol,
  region: coverage[id],
}))
for (const [id, rule] of Object.entries(world))
  groups.push(country(id, rule.currency as Currency, 'world'))
// Regional IDs are distinct throughout selection, sorting and sharing.
export const locations = groups.flatMap((c) =>
  regions[c.id]
    ? Object.entries(regions[c.id]).map(([code, region]) => ({ ...c, id: c.id + '-' + code, region }))
    : [c],
)
const usa = groups.find((c) => c.id === 'US')!
locations.push(
  ...Object.entries(cities).map(([code, city]) => ({ ...usa, id: 'US-' + code, region: city.name })),
)
function directRule(key: Model) {
  return Object.hasOwn(rules, key) ? rules[key as keyof typeof rules] : undefined
}
export function taxYear(c: Country) {
  if (c.model === 'world') return (worldRules[c.id].year ?? '2026') + ' · Simplified'
  if (c.model === 'manual') return 'Custom rate'
  return directRule(c.model)?.year ?? 'OECD ' + years[c.model as keyof typeof years]
}
export function needsReview(c: Country, today: string) {
  if (!today || c.model === 'manual') return false
  if (c.model === 'world')
    return Number(today.slice(0, 4)) > Number((worldRules[c.id].year ?? '2026').slice(0, 4))
  const rule = directRule(c.model)
  if (rule) return today >= rule.expires
  return Number(today.slice(0, 4)) > years[c.model as keyof typeof years] + 1
}
export const oecdYears = [
  ...new Set(
    Object.entries(years)
      .filter(([key]) => !Object.hasOwn(rules, key))
      .map(([, year]) => year),
  ),
]
  .sort()
  .join(', ')
export const byId = new Map(locations.map((c) => [c.id, c]))
// Older links carried a country alone. Display the example jurisdiction explicitly.
for (const [id, code] of Object.entries({ US: 'US-CA', GB: 'GB-ENG', CA: 'CA-ON' }))
  byId.set(id, byId.get(code)!)
export const countries = groups.map((c) => byId.get(c.id)!)
export function fullName(c: Country) {
  if (coverage[c.id]) return c.name + ' (' + c.region + ')'
  return c.region ? c.region + ', ' + c.name : c.name
}
export function countryCode(c: Country) {
  return c.id.slice(0, 2)
}
export function regionalTaxes(
  c: Country,
  gross: number,
  settings = defaults,
): ReturnType<typeof usTaxes> | ReturnType<typeof canadaTaxes> | null {
  if (c.model === 'USA') return usTaxes(c.id.slice(3), gross, settings)
  if (c.model === 'CAN') return canadaTaxes(c.id.slice(3), gross)
  return null
}
export function localCountry(base: Country, name: string): Country {
  return {
    ...base,
    model: 'manual',
    id: countryCode(base) + '~' + encodeURIComponent(name.toLowerCase()),
    region: name,
  }
}
export function encodeCountry(c: Country) {
  if (c.customRate === undefined) return c.id
  const code = c.region ? countryCode(c) + '~' + encodeURIComponent(c.region) : c.id
  return code + ':' + c.customRate
}
export function decodeCountry(code: string) {
  if (byId.has(code)) return byId.get(code)
  const [id, value] = code.split(':')
  let c = manualCountries.find((m) => m.id === id)
  const [parent, ...pieces] = id.split('~')
  const place = pieces.join('~')
  const base = groups.find((c) => c.id === parent) ?? manualCountries.find((c) => c.id === parent)
  // Older comparisons can specify a fixed rate for a now-automatic country.
  if (base && !place && (id === 'EG' || base.model === 'world')) c = { ...base, model: 'manual' }
  if (base && place) {
    try {
      const label = decodeURIComponent(place).trim()
      if (!label || label.length > 40) return
      c = localCountry(base, label)
    } catch {
      return
    }
  }
  if (!c || !value || !Number.isFinite(+value) || +value < 0 || +value >= 100) return
  return { ...c, customRate: +value }
}

export const currencies = Object.keys(snapshot) as (keyof typeof snapshot)[]
export const fallback = snapshot
export type Rates = typeof snapshot
export const currencyCodes: Currency[] = [...currencies, 'EUR' as const].sort()
export function currencyRate(from: Currency, to: Currency, rates: Rates) {
  const rate = (c: Currency) => (c === 'EUR' ? 1 : rates[c].rate)
  return rate(to) / rate(from)
}
export function exchange(from: Country, to: Country, rates: Rates) {
  return currencyRate(from.currency, to.currency, rates)
}

function uk(g: number, scottish: boolean) {
  const allowance = Math.max(0, 12570 - Math.max(0, g - 100000) / 2)
  return (
    g -
    tax(
      g - allowance,
      scottish
        ? [
            [0, 19],
            [3967, 20],
            [16956, 21],
            [31092, 42],
            [62430, 45],
            [125140, 48],
          ]
        : [
            [0, 20],
            [37700, 40],
            [125140, 45],
          ],
    ) -
    tax(g, [
      [12570, 8],
      [50270, 2],
    ])
  )
}
function singaporeRelief(settings: TaxSettings) {
  const { married, children } = familyDetails(settings)
  return 1000 + (married ? 2000 : 0) + children * 4000
}
function singapore(g: number, settings: TaxSettings) {
  const relief = singaporeRelief(settings)
  return (
    g -
    tax(g - relief, [
      [20000, 2],
      [30000, 3.5],
      [40000, 7],
      [80000, 11.5],
      [120000, 15],
      [160000, 18],
      [200000, 19],
      [240000, 19.5],
      [280000, 20],
      [320000, 22],
      [500000, 23],
      [1000000, 24],
    ])
  )
}
function hongKong(g: number, settings: TaxSettings) {
  const { married, children } = familyDetails(settings)
  // A qualifying single parent gets the basic and single-parent allowances.
  const allowance = (married ? 290000 : 145000 + (children ? 145000 : 0)) + children * 140000
  const mpf = g < 85200 ? 0 : Math.min(g * 0.05, 18000)
  const earnings = g - mpf
  const rent = hkRentDeduction(settings)
  const income = earnings - rent
  const progressive = tax(income - allowance, [
    [0, 2],
    [50000, 6],
    [100000, 10],
    [150000, 14],
    [200000, 17],
  ])
  const standard = tax(income, [
    [0, 15],
    [5000000, 16],
  ])
  const liability = Math.min(progressive, standard)
  return { net: earnings - liability, mpf, allowance, rent, liability, standard: standard < progressive }
}

function table(c: Country, settings = defaults) {
  const key = c.model
  if (
    key === 'USA' ||
    key === 'CAN' ||
    key === 'world' ||
    key === 'manual' ||
    key === 'GBR' ||
    key === 'ARE' ||
    key === 'SGP' ||
    key === 'EGY' ||
    key === 'HKG'
  )
    return null
  const curve = tables[key]
  const { family } = settings
  // OECD publishes zero- and two-child profiles only. Never infer a partial credit.
  if (!family || family === 'single' || family === 'head1') return curve
  return { wage: curve.wage, net: curve[family === 'joint1' ? 'joint0' : family] }
}

export function familyLimits(places: Country[], settings: TaxSettings) {
  if (!settings.family || settings.family === 'single') return ''
  const names = (list: Country[]) => [...new Set(list.map((c) => c.name))].join(', ')
  const fixed = names(
    places.filter(
      (c) =>
        ['CAN', 'GBR', 'EGY', 'ARE'].includes(c.model) ||
        (c.model === 'world' && !worldRules[c.id].family),
    ),
  )
  const childless = familyDetails(settings).children === 1 && names(places.filter((c) => table(c)))
  return [
    childless &&
      'No child adjustment for ' + childless + '. The OECD only reports zero or two children.',
    fixed && 'No household adjustment for ' + fixed + '.',
    places.some((c) => c.model === 'manual') && 'Custom rates stay fixed.',
  ]
    .filter(Boolean)
    .join(' ')
}

export function outside(c: Country, gross: number) {
  const t = table(c)
  return !!t && (gross < t.wage * 0.5 - 0.01 || gross > t.wage * 2.5 + 0.01)
}

// Net at 50–250% of the national average wage, spaced one percentage point apart.
// Beyond the upper endpoint use the slope over the final ten intervals.
export function net(c: Country, g: number, settings = defaults): number {
  return Math.max(0, afterTaxes(c, g, settings) - (settings.byPlace[c.id]?.monthly ?? 0) * 12)
}

function afterTaxes(c: Country, g: number, settings: TaxSettings): number {
  if (g <= 0) return 0
  switch (c.model) {
    case 'world':
      return worldTaxes(c.id, g, settings).net
    case 'manual':
      if (c.customRate === undefined) throw new Error('Enter an effective tax rate for ' + c.name)
      return g * (1 - c.customRate / 100)
    case 'GBR':
      return uk(g, c.id === 'GB-SCT')
    case 'CAN':
    case 'USA':
      return regionalTaxes(c, g, settings)!.net
    case 'SGP':
      return singapore(g, settings)
    case 'ARE':
      return g
    case 'EGY':
      return egyptTaxes(g).net
    case 'HKG':
      return hongKong(g, settings).net
  }
  const { wage, net: a } = table(c, settings)!
  const i = (g / wage) * 100 - 50
  if (i <= 0) return (g * a[0]) / (wage * 0.5)
  if (i >= 200) return a[200] + ((i - 200) * (a[200] - a[190])) / 10
  const j = Math.floor(i)
  return a[j] + (i - j) * (a[j + 1] - a[j])
}

export function grossFor(c: Country, target: number, settings = defaults) {
  if (target <= 0) return 0
  target += (settings.byPlace[c.id]?.monthly ?? 0) * 12
  if (c.model === 'world') return worldGross(c.id, target, settings)
  if (c.model === 'USA') return usGross(c.id.slice(3), target, settings)
  if (c.model === 'EGY') return egyptGross(target)
  if (c.model === 'manual') return target / net(c, 1)
  const t = table(c, settings)
  if (t) {
    // Search left to right. Tax credits can create more than one solution.
    const { wage, net: a } = t
    const i = a.findIndex((n) => n >= target)
    if (i === 0) return (wage * 0.5 * target) / a[0]
    if (i === -1) return wage * (2.5 + (0.1 * (target - a[200])) / (a[200] - a[190]))
    return (wage / 100) * (49 + i + (target - a[i - 1]) / (a[i] - a[i - 1]))
  }
  if (c.model === 'ARE' || (c.model === 'HKG' && target < 85200)) return target
  let lo = 0,
    hi = target * 3
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2
    if (afterTaxes(c, mid, settings) < target) lo = mid
    else hi = mid
  }
  return hi
}

export function compare(home: Country, gross: number, dest: Country, rates: Rates, settings = defaults) {
  const fx = exchange(home, dest, rates)
  const take = net(home, gross, settings) * fx
  const required = grossFor(dest, take, settings)
  return salaryResult(gross, dest, required, fx, take, settings)
}

function salaryResult(
  gross: number,
  dest: Country,
  required: number,
  fx: number,
  take: number,
  settings: TaxSettings,
) {
  const converted = required / fx
  const parts = regionalTaxes(dest, required, settings)
  const monthly = settings.byPlace[dest.id]?.monthly ?? 0
  const extra = monthly ? Math.min(monthly * 12, afterTaxes(dest, required, settings)) : 0
  const us = parts && 'fica' in parts ? parts : null
  const incomeRate =
    us && required ? (100 * (us.income + us.regional + us.city + us.local)) / required : undefined
  return {
    dest,
    required,
    converted,
    parts,
    incomeRate,
    payrollOnly: incomeRate === 0 && !us?.contribution && !extra,
    household: settings.household,
    world: dest.model === 'world' ? worldTaxes(dest.id, required, settings) : null,
    hk: dest.model === 'HKG' ? hongKong(required, settings) : null,
    sgRelief: dest.model === 'SGP' ? singaporeRelief(settings) : 0,
    familyNote:
      dest.model !== 'USA' && settings.family && settings.family !== 'single'
        ? familyLimits([dest], settings) || families[settings.family] + ' · One earner'
        : '',
    monthly,
    extra,
    fx,
    take,
    rate: required ? 100 * (1 - take / required) : 0,
    difference: gross ? 100 * (converted / gross - 1) : 0,
    projected: required > 0 && outside(dest, required),
  }
}
export type Result = ReturnType<typeof compare>

export const maxSalaries = 5
export type Salary = { country: Country; annual: number }

export function readOffers(params: URLSearchParams): Salary[] {
  const offers: Salary[] = []
  for (const value of params.getAll('offer')) {
    const [amount, code, extra] = value.split(',')
    if (!code || extra !== undefined || !(Number(amount) > 0 && Number(amount) < 12e12)) continue
    const country = decodeCountry(code)
    if (country) offers.push({ country, annual: Number(amount) })
    if (offers.length === maxSalaries - 1) break
  }
  return offers
}

// An entered offer has its own gross pay. Convert the net after applying its local rules.
export function evaluateSalary(
  home: Country,
  gross: number,
  { country: dest, annual: required }: Salary,
  rates: Rates,
  settings = defaults,
): Result {
  const fx = exchange(home, dest, rates)
  return salaryResult(gross, dest, required, fx, net(dest, required, settings), settings)
}
