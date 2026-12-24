import type { Country } from './finance.ts'

const integer = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const decimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
export function money(c: Country, n: number) {
  const space = c.symbol.length > 1 ? '\u00a0' : ''
  return c.symbol + space + (n > 0 && n < 100 ? decimal : integer).format(n)
}
export function salaryText(n: number) {
  return decimal.format(n)
}
const percentage = new Intl.NumberFormat('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 2 })
export const percent = (n: number) => percentage.format(n) + '%'
export function normalize(value: string) {
  const clean = value.replace(/[,\s]/g, '')
  if (!/^\d{0,12}(\.\d{0,2})?$/.test(clean)) return null
  if (!clean) return ''
  const [whole, fraction] = clean.split('.')
  return integer.format(Number(whole)) + (fraction === undefined ? '' : '.' + fraction)
}
