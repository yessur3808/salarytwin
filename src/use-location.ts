import { useEffect, useRef, useState } from 'react'
import { countryCode, type Country } from './finance.ts'
import { matchLocation, type Boundaries } from './location.ts'

async function boundaries(signal: AbortSignal): Promise<Boundaries> {
  const embedded = document.getElementById('location-boundaries')
  if (embedded?.textContent) return JSON.parse(embedded.textContent)
  const response = await fetch(import.meta.env.BASE_URL + 'regions.json', {
    signal,
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  })
  if (!response.ok) throw new Error('Boundary data unavailable')
  return response.json()
}

export function useCurrentLocation(
  auto: boolean,
  region: string | undefined,
  apply: (country: Country) => void,
) {
  const pending = useRef<AbortController | null>(null)
  const [label, setLabel] = useState('Location')
  const [message, setMessage] = useState('')

  function cancel() {
    if (!pending.current) return
    pending.current.abort()
    pending.current = null
    setLabel('Location')
  }

  function reset() {
    cancel()
    setMessage('')
    setLabel('Location')
  }

  function locate(automatic = false) {
    reset()
    const request = new AbortController()
    pending.current = request
    const { signal } = request
    setLabel('Locating…')
    function fail(reason: string) {
      if (signal.aborted) return
      cancel()
      if (automatic) setLabel('Example location')
      else setMessage(reason + ' Choose your location manually.')
    }
    const unavailable = () => fail('Location unavailable.')
    const timeout = window.setTimeout(unavailable, 15000)
    signal.addEventListener('abort', () => clearTimeout(timeout), { once: true })
    try {
      if (!navigator.geolocation) return unavailable()
      navigator.geolocation.getCurrentPosition(
        async ({ coords }) => {
          if (signal.aborted) return
          try {
            const map = await boundaries(signal)
            if (signal.aborted) return
            const country = matchLocation(map, coords)
            if (!country) return fail('Couldn’t identify your tax region.')
            if (automatic && region && countryCode(country) !== region)
              return fail('Outside this region.')
            cancel()
            setLabel('Detected location')
            apply(country)
          } catch {
            unavailable()
          }
        },
        (error) => fail(error.code === 1 ? 'Location access is off.' : 'Location unavailable.'),
        { enableHighAccuracy: false, maximumAge: 60000, timeout: 10000 },
      )
    } catch {
      unavailable()
    }
  }

  useEffect(() => {
    // A late answer must never change the currency after a visitor starts editing.
    // Let React read the entered value before changing the location label.
    const events = ['pointerdown', 'keydown', 'input', 'click']
    for (const event of events) document.addEventListener(event, cancel, event !== 'input')
    if (auto) locate(true)
    return () => {
      pending.current?.abort()
      for (const event of events) document.removeEventListener(event, cancel, event !== 'input')
    }
  }, [])
  return { label, message, reset, locate: () => locate() }
}
