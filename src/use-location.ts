import { useEffect, useRef, useState } from 'react'
import { countryCode, type Country } from './finance.ts'
import { matchLocation, timeZoneSuggestion, type Boundaries } from './location.ts'

export async function boundaries(signal: AbortSignal): Promise<Boundaries> {
  const embedded = document.getElementById('location-boundaries')
  if (embedded?.textContent) return JSON.parse(embedded.textContent)
  const response = await fetch(import.meta.env.BASE_URL + 'regions.json?v=2', {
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
  const [label, setLabel] = useState(auto ? 'Example location' : 'Location')
  const [message, setMessage] = useState('')
  const [alternative, setAlternative] = useState<Country>()
  const [busy, setBusy] = useState(false)

  function cancel() {
    if (!pending.current) return
    pending.current.abort()
    pending.current = null
    setBusy(false)
  }

  function reset() {
    cancel()
    setMessage('')
    setAlternative(undefined)
    setLabel('Location')
  }

  function locate(automatic = false, suggestion?: Country) {
    cancel()
    setMessage('')
    const request = new AbortController()
    pending.current = request
    const { signal } = request
    setBusy(true)
    function fail(reason: string) {
      if (signal.aborted) return
      cancel()
      if (!automatic) setMessage(reason + ' Choose your location manually.')
    }
    const unavailable = () => fail('Location unavailable.')
    const timeout = window.setTimeout(unavailable, 20000)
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
            setAlternative(suggestion?.id !== country.id ? suggestion : undefined)
            setLabel('Detected location')
            apply(country)
          } catch {
            unavailable()
          }
        },
        (error) => fail(error.code === 1 ? 'Location access is off.' : 'Location unavailable.'),
        { enableHighAccuracy: !automatic, maximumAge: 0, timeout: 15000 },
      )
    } catch {
      unavailable()
    }
  }

  useEffect(() => {
    // Allow scrolling while locating. Cancel before a deliberate choice, or
    // after React has read an edited value, so a late result can't change pay.
    function onClick(event: MouseEvent) {
      if (event.target instanceof Element && event.target.closest('button, input, select, a, summary'))
        cancel()
    }
    document.addEventListener('click', onClick, true)
    document.addEventListener('input', cancel)
    if (auto) {
      const suggestion = region
        ? undefined
        : timeZoneSuggestion(Intl.DateTimeFormat().resolvedOptions().timeZone)
      if (suggestion) {
        apply(suggestion)
        setLabel('From time zone')
      }
      locate(true, suggestion)
    }
    return () => {
      pending.current?.abort()
      document.removeEventListener('click', onClick, true)
      document.removeEventListener('input', cancel)
    }
  }, [])
  return { label, message, busy, alternative, reset, locate: () => locate() }
}
