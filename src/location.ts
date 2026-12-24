import { byId, manualCountries, type Country } from './finance.ts'

import zones from './data/time-zones.json' with { type: 'json' }

// Use named IANA zones only for countries with one automatic model. A UTC
// offset or language cannot distinguish Hong Kong from nearby jurisdictions.
export function timeZoneSuggestion(zone: string) {
  if (!Object.hasOwn(zones, zone)) return
  const id = zones[zone as keyof typeof zones]
  const country = byId.get(id)
  return country?.id === id ? country : undefined
}

// Every ring starts at (0, 0). Points are alternating longitude and latitude
// deltas in ten-thousandths of a degree, produced by scripts/boundaries.py.
export type Boundaries = Record<string, number[][][]>

function contains(ring: number[], x: number, y: number) {
  let inside = false
  let a = ring[0],
    b = ring[1]
  for (let i = 2; i <= ring.length; i += 2) {
    const c = i === ring.length ? ring[0] : a + ring[i]
    const d = i === ring.length ? ring[1] : b + ring[i + 1]
    if (b > y !== d > y && x < a + ((y - b) * (c - a)) / (d - b)) inside = !inside
    a = c
    b = d
  }
  return inside
}

function lookup(map: Boundaries, longitude: number, latitude: number) {
  const x = longitude * 10000,
    y = latitude * 10000
  let matched: string | undefined
  for (const [id, polygons] of Object.entries(map)) {
    if (
      !polygons.some(
        (rings) => contains(rings[0], x, y) && !rings.slice(1).some((ring) => contains(ring, x, y)),
      )
    )
      continue
    // A city intentionally overlaps its state. Reject other conflicting matches.
    if (matched && !id.startsWith(matched + '-') && !matched.startsWith(id + '-')) return
    if (!matched || matched.length < id.length) matched = id
  }
  return matched
}

type Position = Pick<GeolocationCoordinates, 'longitude' | 'latitude' | 'accuracy'>
export function matchLocation(
  map: Boundaries,
  { longitude, latitude, accuracy }: Position,
): Country | undefined {
  if (!(Math.abs(longitude) <= 180 && Math.abs(latitude) <= 90 && accuracy >= 0 && accuracy <= 50000))
    return
  const id = lookup(map, longitude, latitude)
  if (!id) return
  // Don't guess a jurisdiction if a coarse position spans a tax boundary.
  if (accuracy > 100) {
    const dy = accuracy / 111320
    const dx = dy / Math.cos((latitude * Math.PI) / 180)
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4
      const nearby = lookup(map, longitude + dx * Math.cos(angle), latitude + dy * Math.sin(angle))
      if (nearby && nearby !== id) return
    }
  }
  return byId.get(id) ?? manualCountries.find((c) => c.id === id)
}
