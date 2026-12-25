import { defaults, type TaxSettings } from './tax-settings.ts'
import states from './data/us.json' with { type: 'json' }

type Bands = readonly (readonly number[])[]
export function tax(pay: number, bands: Bands) {
  return bands.reduce(
    (total, [start, rate], i) =>
      total + (Math.max(0, Math.min(pay, bands[i + 1]?.[0] ?? Infinity) - start) * rate) / 100,
    0,
  )
}

const federal: Bands = [
  [0, 10],
  [12400, 12],
  [50400, 22],
  [105700, 24],
  [201775, 32],
  [256225, 35],
  [640600, 37],
]
type State = keyof typeof states

// Piecewise linear 2026 PolicyEngine samples. Above the grid extend the final slope.
function interpolate(points: number[][], pay: number) {
  const end = points.findIndex(([x]) => x >= pay)
  const i = end < 0 ? points.length - 1 : Math.max(1, end)
  const [x, y] = points[i - 1],
    [x2, y2] = points[i]
  return y + ((pay - x) * (y2 - y)) / (x2 - x)
}

// Full-year residents working in the same city, level monthly wages, before refunds.
export const cities: Record<string, { name: string; bands: Bands; source: string }> = {
  'MI-DET': {
    name: 'Detroit, MI',
    bands: [[600, 2.4]],
    source:
      'https://detroitmi.gov/departments/office-chief-financial-officer/ocfo-divisions/office-treasury/income-tax/income-tax-information',
  },
  'MO-KC': {
    name: 'Kansas City, MO',
    bands: [[0, 1]],
    source: 'https://www.kcmo.gov/city-hall/departments/finance/tax-home/tax-faqs',
  },
  'NY-NYC': {
    name: 'New York City, NY',
    bands: [
      [8000, 3.078],
      [20000, 3.762],
      [33000, 3.819],
      [58000, 3.876],
    ],
    source: 'https://www.tax.ny.gov/forms/html-instructions/2026/it/it201i-2026.htm',
  },
  'PA-PHL': {
    name: 'Philadelphia, PA',
    bands: [[0, (3.74 + 3.735) / 2]],
    source: 'https://www.phila.gov/services/business-self-employment/business-taxes/wage-tax-employers/',
  },
  'MO-STL': {
    name: 'St. Louis, MO',
    bands: [[0, 1]],
    source:
      'https://www.stlouis-mo.gov/government/departments/collector/earnings-tax/individual-earnings-tax-info.cfm',
  },
}

const retirementLimit = 24500
const schedules = {
  single: { deduction: 16100, bands: federal, ny: [8000, 12000, 25000, 50000] },
  joint: {
    deduction: 32200,
    bands: [
      [0, 10],
      [24800, 12],
      [100800, 22],
      [211400, 24],
      [403550, 32],
      [512450, 35],
      [768700, 37],
    ] as Bands,
    ny: [16050, 21600, 45000, 90000],
  },
  head: {
    deduction: 24150,
    bands: [
      [0, 10],
      [17700, 12],
      [67450, 22],
      [105700, 24],
      [201750, 32],
      [256200, 35],
      [640600, 37],
    ] as Bands,
    ny: [11200, 14400, 30000, 60000],
  },
}

function usModel(state: string, settings: TaxSettings) {
  const { household, retirement } = settings
  const joint = household.startsWith('joint')
  const children = household === 'single' ? 0 : Number(household.slice(-1))
  const { deduction, bands, ny } = schedules[joint ? 'joint' : children ? 'head' : 'single']
  const data = states[state.slice(0, 2) as State]
  const regionalRates = household === 'single' ? data.income : data[household]
  const payrollRates = data.payroll
  const localRate = settings.byPlace['US-' + state]?.local ?? 0
  const medicareThreshold = joint ? 250000 : 200000
  const phaseout = joint ? 400000 : 200000
  const maxCredit = children * 2200
  const pennsylvania = state.slice(0, 2) === 'PA'
  let cityRates = cities[state]?.bands ?? []
  if (state === 'NY-NYC') {
    const [standard, ...thresholds] = ny
    cityRates = cityRates.map(([, rate], i) => [
      standard + 1000 * children + (thresholds[i - 1] ?? 0),
      rate,
    ])
  }
  if (state === 'MI-DET') cityRates = [[600 * (1 + Number(joint) + children), 2.4]]

  function calculate(pay: number) {
    const contribution = Math.min(retirementLimit, (pay * retirement) / 100)
    const wages = pay - contribution
    const beforeCredit = tax(wages - deduction, bands)
    const steps = Math.ceil(Math.max(0, wages - phaseout - 1e-9) / 1000)
    const credit = Math.min(beforeCredit, Math.max(0, maxCredit - steps * 50))
    const income = beforeCredit - credit
    const fica =
      Math.min(pay, 184500) * 0.062 + pay * 0.0145 + Math.max(0, pay - medicareThreshold) * 0.009
    const stateWages = pennsylvania ? pay : wages
    const regional = interpolate(regionalRates, stateWages)
    const payroll = interpolate(payrollRates, pay)
    const city = tax(stateWages, cityRates)
    const local = (pay * localRate) / 100
    return {
      income,
      credit,
      deduction,
      contribution,
      fica,
      regional,
      payroll,
      city,
      local,
      net: wages - income - fica - regional - payroll - city - local,
    }
  }

  // Convert taxable-wage thresholds back to gross wages. Payroll uses the full gross.
  function grid() {
    const gross = (wages: number) => Math.min(wages / (1 - retirement / 100), wages + retirementLimit)
    const toStateGross = (wages: number) => (pennsylvania ? wages : gross(wages))
    const knots = [
      184500,
      medicareThreshold,
      ...bands.map(([x]) => gross(x + deduction)),
      ...regionalRates.map(([x]) => toStateGross(x)),
      ...cityRates.map(([x]) => toStateGross(x)),
      ...payrollRates.map(([x]) => x),
    ]
    if (retirement) knots.push((retirementLimit * 100) / retirement)
    if (maxCredit) {
      // The nonrefundable credit can exhaust the first two brackets.
      knots.push(
        gross(
          deduction +
            Math.min(maxCredit, bands[1][0] * 0.1) / 0.1 +
            Math.max(0, maxCredit - bands[1][0] * 0.1) / 0.12,
        ),
      )
      for (let i = 0; i < maxCredit / 50; i++) {
        const edge = gross(phaseout + i * 1000)
        // Capture both sides of each $50 downward step in take-home.
        knots.push(edge, edge + 1e-7)
      }
    }
    return [...new Set(knots)].sort((a, b) => a - b).map((x) => [calculate(x).net, x])
  }
  return { calculate, grid }
}

// Only retain the most recent parameter combination per jurisdiction.
const models = new Map<string, { key: string; model: ReturnType<typeof usModel>; grid?: number[][] }>()
function modelFor(state: string, settings: TaxSettings) {
  const key = [
    settings.household,
    settings.retirement,
    settings.byPlace['US-' + state]?.local ?? 0,
  ].join('/')
  let cached = models.get(state)
  if (!cached || cached.key !== key) {
    cached = { key, model: usModel(state, settings) }
    models.set(state, cached)
  }
  return cached
}
export function usTaxes(state: string, pay: number, settings = defaults) {
  return modelFor(state, settings).model.calculate(pay)
}

// Find the first crossing even when a tax credit creates more than one solution.
export function usGross(state: string, target: number, settings = defaults) {
  const cached = modelFor(state, settings)
  cached.grid ??= cached.model.grid()
  return interpolate(cached.grid, target)
}
// 2026 annual rates and personal amounts, not the prorated second-half pay tables.
const provinces: Record<string, [string, number, Bands]> = {
  AB: [
    'Alberta',
    22769,
    [
      [0, 8],
      [61200, 10],
      [154259, 12],
      [185111, 13],
      [246813, 14],
      [370220, 15],
    ],
  ],
  BC: [
    'British Columbia',
    13216,
    [
      [0, 5.6],
      [50363, 7.7],
      [100728, 10.5],
      [115648, 12.29],
      [140430, 14.7],
      [190405, 16.8],
      [265545, 20.5],
    ],
  ],
  MB: [
    'Manitoba',
    15780,
    [
      [0, 10.8],
      [47564, 12.75],
      [101200, 17.4],
    ],
  ],
  NB: [
    'New Brunswick',
    13664,
    [
      [0, 9.4],
      [52333, 14],
      [104666, 16],
      [193861, 19.5],
    ],
  ],
  NL: [
    'Newfoundland and Labrador',
    13094,
    [
      [0, 8.7],
      [44678, 14.5],
      [89354, 15.8],
      [159528, 17.8],
      [223340, 19.8],
      [285319, 20.8],
      [570638, 21.3],
      [1141275, 21.8],
    ],
  ],
  NT: [
    'Northwest Territories',
    18198,
    [
      [0, 5.9],
      [53003, 8.6],
      [106009, 12.2],
      [172346, 14.05],
    ],
  ],
  NS: [
    'Nova Scotia',
    11932,
    [
      [0, 8.79],
      [30995, 14.95],
      [61991, 16.67],
      [97417, 17.5],
      [157124, 21],
    ],
  ],
  NU: [
    'Nunavut',
    19659,
    [
      [0, 4],
      [55801, 7],
      [111602, 9],
      [181439, 11.5],
    ],
  ],
  ON: [
    'Ontario',
    12989,
    [
      [0, 5.05],
      [53891, 9.15],
      [107785, 11.16],
      [150000, 12.16],
      [220000, 13.16],
    ],
  ],
  PE: [
    'Prince Edward Island',
    15000,
    [
      [0, 9.5],
      [33928, 13.47],
      [65820, 16.6],
      [106890, 17.62],
      [142520, 19],
      [200000, 20],
    ],
  ],
  QC: [
    'Québec',
    18952,
    [
      [0, 14],
      [54345, 19],
      [108680, 24],
      [132245, 25.75],
    ],
  ],
  SK: [
    'Saskatchewan',
    20381,
    [
      [0, 10.5],
      [54532, 12.5],
      [155805, 14.5],
    ],
  ],
  YT: [
    'Yukon',
    16452,
    [
      [0, 6.4],
      [58523, 9],
      [117045, 10.9],
      [181440, 12.8],
      [500000, 15],
    ],
  ],
}
const bounded = (n: number, max: number) => Math.min(max, Math.max(0, n))
function ontario(salary: number, incomeTax: number) {
  const surtax = Math.max(0, incomeTax - 5818) * 0.2 + Math.max(0, incomeTax - 7446) * 0.36
  const reduction = bounded(600 - incomeTax, incomeTax)
  const premium =
    bounded((salary - 20000) * 0.06, 300) +
    bounded((salary - 36000) * 0.06, 150) +
    [48000, 72000, 200000].reduce((sum, floor) => sum + bounded((salary - floor) * 0.25, 150), 0)
  return incomeTax + surtax - reduction + premium
}
export function canadaTaxes(province: string, pay: number) {
  const [, basic, bands] = provinces[province]
  const qc = province === 'QC'
  const eligible = bounded(pay - 3500, 71100)
  const base = eligible * (qc ? 0.053 : 0.0495)
  const enhanced = eligible * 0.01 + bounded(pay - 74600, 10400) * 0.04
  const insurance =
    Math.min(pay, 68900) * (qc ? 0.013 : 0.0163) + (qc ? Math.min(pay, 103000) * 0.0043 : 0)
  const salary = pay - enhanced
  const allowance = 16452 - 1623 * bounded((salary - 181440) / (258482 - 181440), 1)
  const employment = Math.min(1501, pay)
  const credits = insurance + base
  const grossTax = tax(salary, [
    [0, 14],
    [58523, 20.5],
    [117045, 26],
    [181440, 29],
    [258482, 33],
  ])
  const income = Math.max(0, grossTax - 0.14 * (allowance + employment + credits)) * (qc ? 0.835 : 1)
  let localBasic = basic
  if (province === 'YT') localBasic = allowance + employment
  if (province === 'MB') localBasic *= 1 - bounded((salary - 200000) / 200000, 1)
  const taxable = salary - (qc ? Math.min(1450, pay * 0.06) : 0)
  let regional = Math.max(
    0,
    tax(taxable, bands) - ((localBasic + (qc ? 0 : credits)) * bands[0][1]) / 100,
  )
  if (province === 'BC') regional -= bounded(690 - Math.max(0, salary - 25570) * 0.0356, regional)
  if (province === 'ON') regional = ontario(salary, regional)
  const payroll = credits + enhanced + (['NT', 'NU'].includes(province) ? pay * 0.02 : 0)
  return { income, regional, payroll, net: pay - income - regional - payroll }
}

export const regions: Record<string, Record<string, string>> = {
  US: Object.fromEntries(Object.entries(states).map(([id, s]) => [id, s.name])),
  CA: Object.fromEntries(Object.entries(provinces).map(([id, [name]]) => [id, name])),
  GB: { ENG: 'England', NIR: 'Northern Ireland', SCT: 'Scotland', WLS: 'Wales' },
}
export const regionLabels: Record<string, string> = {
  US: 'State or DC',
  CA: 'Province or territory',
  GB: 'Nation',
}

// OECD Taxing Wages 2026 country notes, 2025 observations.
export const coverage: Record<string, string> = {
  CH: 'Zürich example',
  IT: 'Rome, Lazio example',
  BE: 'Brussels-Capital example',
  ES: 'Regional average',
  DK: 'Municipal average',
  FI: 'Municipal average',
  IS: 'Municipal average',
  SE: 'Municipal average',
  JP: 'Standard local rates',
  NO: 'Standard rates',
  PT: 'Mainland estimate',
  FR: 'OECD reference rates',
}
