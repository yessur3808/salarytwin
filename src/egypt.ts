import { tax } from './regions.ts'

// Full-year employee, level monthly wages, whole salary insurable within
// the 2026 limits. The Martyrs Fund levy does not reduce taxable income.
const minimum = 2700 * 12
const maximum = 16700 * 12
const insuranceRate = 0.11
const fundRate = 0.0005
const bands: [number, number][] = [
  [0, 0],
  [40000, 10],
  [55000, 15],
  [70000, 20],
  [200000, 22.5],
  [400000, 25],
  [1200000, 27.5],
]
// Law 7/2024, Article 8. Higher incomes progressively lose lower bands.
const limits = [600000, 700000, 800000, 900000, 1200000]

export function egyptTaxes(gross: number) {
  const insurance = gross > 0 ? Math.min(maximum, Math.max(minimum, gross)) * insuranceRate : 0
  const fund = gross * fundRate
  const taxable = Math.max(0, Math.floor((gross - insurance - 20000) / 10) * 10)
  const first = limits.filter((limit) => taxable > limit).length
  const income = tax(taxable, [[0, bands[first][1]], ...bands.slice(first + 1)])
  return { insurance, fund, income, net: Math.max(0, gross - insurance - fund - income) }
}

// Take-home drops when a lower bracket is withdrawn. Starting with zero tax
// and increasing the withheld amount finds the first gross that pays the target.
export function egyptGross(target: number) {
  if (target <= 0) return 0
  let income = 0
  for (let step = 0; step < 64; step++) {
    const beforeIncomeTax = target + income
    const uncapped = beforeIncomeTax / (1 - insuranceRate - fundRate)
    const gross =
      uncapped < minimum || uncapped > maximum
        ? (beforeIncomeTax + (uncapped < minimum ? minimum : maximum) * insuranceRate) / (1 - fundRate)
        : uncapped
    const next = egyptTaxes(gross).income
    if (next === income) return gross
    income = next
  }
  throw new Error('Egypt gross salary failed to converge')
}
