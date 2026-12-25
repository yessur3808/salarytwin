import { tax } from './regions.ts'
import { familyDetails, type TaxSettings } from './tax-settings.ts'
import data from './data/world.json' with { type: 'json' }

// Annual lower thresholds and marginal percentages in the salary currency.
// Separate payroll schedules have independent caps. See README for provenance.
type Bands = number[][]
type Rule = {
  income: Bands
  payroll: Bands[]
  source: string
  atlas?: string
  supplement?: string
  year?: string
  note?: string
  allow?: number
  family?: { spouse: number; child: number; dependants?: number; source: string }
  socDed?: boolean
  expense?: number[]
  minExpense?: number
  credit?: number
  taxCap?: number
  rebateBelow?: number
  surcharge?: number
  surtax?: Bands
  relief?: number[]
  socFloor?: number
}
export const worldRules: Record<string, Rule> = data
export const actc = 'https://allcountrytaxcalculator.com/api/'
export const atlas = 'https://taxatlas.io/data'

export function worldTaxes(id: string, gross: number, settings: TaxSettings) {
  const r = worldRules[id]
  let payroll = 0
  for (const bands of r.payroll) payroll += tax(gross, bands)
  let family = 0
  if (r.family) {
    const { married, children } = familyDetails(settings)
    family =
      (married ? r.family.spouse : 0) +
      children * r.family.child +
      (married || children ? (r.family.dependants ?? 0) : 0)
  }
  const expense = r.expense ? Math.min((gross * r.expense[0]) / 100, r.expense[1] ?? Infinity) : 0
  const allowance = Math.max(r.allow ?? 0, gross * (r.minExpense ?? 0)) + family + expense
  const taxable = Math.max(0, gross - allowance - (r.socDed ? Math.max(payroll, r.socFloor ?? 0) : 0))
  let income = tax(taxable, r.income)
  if (r.taxCap) income = Math.min(income, (taxable * r.taxCap) / 100)
  if (r.surtax) income += tax(income, r.surtax)
  if (r.rebateBelow && gross <= r.rebateBelow) income = 0
  if (id === 'IN') income = Math.min(income, Math.max(0, taxable - 1200000))
  if (r.relief) income -= Math.max(0, r.relief[0] - gross * r.relief[1])
  income = Math.max(0, income - (r.credit ?? 0)) * (1 + (r.surcharge ?? 0))
  return { net: gross - income - payroll, income, payroll, family, taxable }
}

export function worldGross(id: string, target: number, settings: TaxSettings) {
  // Rebate and surcharge thresholds can produce more than one salary with
  // the same net pay. Search the first interval that reaches the target.
  let lo = 0,
    hi = target * 5
  const thresholds = id === 'IN' ? [1275000, 5075000, 10075000, 20075000] : [worldRules[id].rebateBelow]
  for (const point of thresholds) {
    if (!point || point >= hi) break
    if (worldTaxes(id, point, settings).net >= target) {
      hi = point
      break
    }
    lo = point
  }
  for (let i = 0; i < 55; i++) {
    const mid = (lo + hi) / 2
    if (worldTaxes(id, mid, settings).net < target) lo = mid
    else hi = mid
  }
  return hi
}
