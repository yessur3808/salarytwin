import { useEffect, useState } from 'react'
import { currencies, fallback } from './finance.ts'

export function useRates() {
  const [rates, setRates] = useState(fallback)
  useEffect(() => {
    const stop = new AbortController()
    const timer = setTimeout(() => stop.abort(), 7000)
    fetch('https://api.frankfurter.dev/v2/rates?base=EUR', {
      signal: stop.signal,
      referrerPolicy: 'no-referrer',
    })
      .then((r) => r.json())
      .then((data) => {
        const updated = { ...fallback }
        for (const code of currencies) {
          const entry = data.find((d: { quote: string }) => d.quote === code)
          if (
            !entry ||
            entry.base !== 'EUR' ||
            !Number.isFinite(entry.rate) ||
            entry.rate <= 0 ||
            !/^\d{4}-\d\d-\d\d$/.test(entry.date) ||
            entry.date < fallback[code].date
          )
            continue
          updated[code] = { rate: entry.rate, date: entry.date }
        }
        setRates(updated)
      })
      .catch(() => {
        /* Retain the dated snapshot when offline. */
      })
      .finally(() => clearTimeout(timer))
    return () => {
      clearTimeout(timer)
      stop.abort()
    }
  }, [])
  return rates
}
