import { useEffect, useState } from 'react'
import { fallback, type Rates } from './finance.ts'

export function mergeRates(current: Rates, data: unknown, today: string) {
  if (!Array.isArray(data)) return current
  let next = current
  for (const row of data) {
    if (
      !row ||
      row.base !== 'EUR' ||
      typeof row.quote !== 'string' ||
      !Object.hasOwn(current, row.quote)
    )
      continue
    const currency = row.quote as keyof Rates
    const date = row.date
    if (
      !Number.isFinite(row.rate) ||
      row.rate <= 0 ||
      typeof date !== 'string' ||
      !/^\d{4}-\d\d-\d\d$/.test(date) ||
      date > today ||
      date < next[currency].date ||
      !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date
    )
      continue
    if (next === current) next = { ...current }
    next[currency] = { rate: row.rate, date }
  }
  return next
}

export function useRates() {
  const [rates, setRates] = useState(fallback)
  useEffect(() => {
    let active: AbortController | undefined
    let last = 0
    async function refresh() {
      if (document.hidden || active || Date.now() - last < 3600000) return
      active = new AbortController()
      const timer = setTimeout(() => active?.abort(), 10000)
      try {
        const response = await fetch('https://api.frankfurter.dev/v2/rates?base=EUR', {
          signal: active.signal,
          referrerPolicy: 'no-referrer',
        })
        if (!response.ok) return
        const data = await response.json()
        const today = new Date().toISOString().slice(0, 10)
        setRates((prev) => mergeRates(prev, data, today))
        last = Date.now()
      } catch {
        // Keep the most recent validated rates if offline.
      } finally {
        clearTimeout(timer)
        active = undefined
      }
    }
    void refresh()
    const timer = setInterval(refresh, 3600000)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('online', refresh)
    return () => {
      active?.abort()
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('online', refresh)
    }
  }, [])
  return rates
}
