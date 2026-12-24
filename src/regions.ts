import states from './data/us.json' with { type: 'json' }

type Bands = [number, number][]
export function tax(pay: number, bands: Bands) {
  return bands.reduce(
    (total, [start, rate], i) =>
      total + (Math.max(0, Math.min(pay, bands[i + 1]?.[0] ?? Infinity) - start) * rate) / 100,
    0,
  )
}

const federal: Bands = [
  [0, 10],
  [11925, 12],
  [48475, 22],
  [103350, 24],
  [197300, 32],
  [250525, 35],
  [626350, 37],
]
const deduction = 15750
type State = keyof typeof states

// Piecewise linear 2025 PolicyEngine samples. Above the grid extend the final slope.
function interpolate(points: number[][], pay: number) {
  const end = points.findIndex(([x]) => x >= pay)
  const i = end < 0 ? points.length - 1 : Math.max(1, end)
  const [x, y] = points[i - 1],
    [x2, y2] = points[i]
  return y + ((pay - x) * (y2 - y)) / (x2 - x)
}

export function usTaxes(state: string, pay: number) {
  const data = states[state as State]
  const income = tax(pay - deduction, federal)
  const fica = Math.min(pay, 176100) * 0.062 + pay * 0.0145 + Math.max(0, pay - 200000) * 0.009
  const regional = interpolate(data.income, pay)
  const payroll = interpolate(data.payroll, pay)
  return { income, fica, regional, payroll, net: pay - income - fica - regional - payroll }
}

// Phase-outs can reduce take-home at a threshold. Invert the first crossing,
// including every federal, state income and payroll breakpoint.
const grids = new Map<string, number[][]>()
export function usGross(state: string, target: number) {
  let points = grids.get(state)
  if (!points) {
    const data = states[state as State]
    const knots = [
      176100,
      200000,
      ...federal.map(([x]) => x + deduction),
      ...data.income.map(([x]) => x),
      ...data.payroll.map(([x]) => x),
    ]
    points = [...new Set(knots)].sort((a, b) => a - b).map((x) => [usTaxes(state, x).net, x])
    grids.set(state, points)
  }
  return interpolate(points, target)
}

// 2025 annual rates and personal amounts, not the prorated second-half pay tables.
const provinces: Record<string, [string, number, Bands]> = {
  AB: [
    'Alberta',
    22323,
    [
      [0, 8],
      [60000, 10],
      [151234, 12],
      [181481, 13],
      [241974, 14],
      [362961, 15],
    ],
  ],
  BC: [
    'British Columbia',
    12932,
    [
      [0, 5.06],
      [49279, 7.7],
      [98560, 10.5],
      [113158, 12.29],
      [137407, 14.7],
      [186306, 16.8],
      [259829, 20.5],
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
    13396,
    [
      [0, 9.4],
      [51306, 14],
      [102614, 16],
      [190060, 19.5],
    ],
  ],
  NL: [
    'Newfoundland and Labrador',
    11067,
    [
      [0, 8.7],
      [44192, 14.5],
      [88382, 15.8],
      [157792, 17.8],
      [220910, 19.8],
      [282214, 20.8],
      [564429, 21.3],
      [1128858, 21.8],
    ],
  ],
  NT: [
    'Northwest Territories',
    17842,
    [
      [0, 5.9],
      [51964, 8.6],
      [103930, 12.2],
      [168967, 14.05],
    ],
  ],
  NS: [
    'Nova Scotia',
    11744,
    [
      [0, 8.79],
      [30507, 14.95],
      [61015, 16.67],
      [95883, 17.5],
      [154650, 21],
    ],
  ],
  NU: [
    'Nunavut',
    19274,
    [
      [0, 4],
      [54707, 7],
      [109413, 9],
      [177881, 11.5],
    ],
  ],
  ON: [
    'Ontario',
    12747,
    [
      [0, 5.05],
      [52886, 9.15],
      [105775, 11.16],
      [150000, 12.16],
      [220000, 13.16],
    ],
  ],
  PE: [
    'Prince Edward Island',
    14650,
    [
      [0, 9.5],
      [33328, 13.47],
      [64656, 16.6],
      [105000, 17.62],
      [140000, 19],
    ],
  ],
  QC: [
    'Québec',
    18571,
    [
      [0, 14],
      [53255, 19],
      [106495, 24],
      [129590, 25.75],
    ],
  ],
  SK: [
    'Saskatchewan',
    19491,
    [
      [0, 10.5],
      [53463, 12.5],
      [152750, 14.5],
    ],
  ],
  YT: [
    'Yukon',
    16129,
    [
      [0, 6.4],
      [57375, 9],
      [114750, 10.9],
      [177882, 12.8],
      [500000, 15],
    ],
  ],
}
const bounded = (n: number, max: number) => Math.min(max, Math.max(0, n))
function ontario(salary: number, incomeTax: number) {
  const surtax = Math.max(0, incomeTax - 5710) * 0.2 + Math.max(0, incomeTax - 7307) * 0.36
  const reduction = bounded(588 - incomeTax, incomeTax)
  const premium =
    bounded((salary - 20000) * 0.06, 300) +
    bounded((salary - 36000) * 0.06, 150) +
    [48000, 72000, 200000].reduce((sum, floor) => sum + bounded((salary - floor) * 0.25, 150), 0)
  return incomeTax + surtax - reduction + premium
}
export function canadaTaxes(province: string, pay: number) {
  const [, basic, bands] = provinces[province]
  const qc = province === 'QC'
  const eligible = bounded(pay - 3500, 67800)
  const base = eligible * (qc ? 0.054 : 0.0495)
  const enhanced = eligible * 0.01 + bounded(pay - 71300, 9900) * 0.04
  const insurance =
    Math.min(pay, 65700) * (qc ? 0.0131 : 0.0164) + (qc ? Math.min(pay, 98000) * 0.00494 : 0)
  const salary = pay - enhanced
  const allowance = 16129 - 1591 * bounded((salary - 177882) / (253414 - 177882), 1)
  const employment = Math.min(1471, pay)
  const credits = insurance + base
  const grossTax = tax(salary, [
    [0, 14.5],
    [57375, 20.5],
    [114750, 26],
    [177882, 29],
    [253414, 33],
  ])
  const income = Math.max(0, grossTax - 0.145 * (allowance + employment + credits)) * (qc ? 0.835 : 1)
  let localBasic = basic
  if (province === 'YT') localBasic = allowance + employment
  if (province === 'MB') localBasic *= 1 - bounded((salary - 200000) / 200000, 1)
  const taxable = salary - (qc ? Math.min(1420, pay * 0.06) : 0)
  let regional = Math.max(
    0,
    tax(taxable, bands) - ((localBasic + (qc ? 0 : credits)) * bands[0][1]) / 100,
  )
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
