import type { Country } from './finance.ts'

export const households = {
  single: 'Single, no children',
  joint0: 'Married filing jointly, no children',
  joint1: 'Married filing jointly, 1 child',
  joint2: 'Married filing jointly, 2 children',
  head1: 'Head of household, 1 child',
  head2: 'Head of household, 2 children',
}
export type Household = keyof typeof households
export type Adjustment = { monthly: number; local: number }
export type TaxSettings = {
  household: Household
  retirement: number
  byPlace: Record<string, Adjustment>
}
export const defaults: TaxSettings = { household: 'single', retirement: 0, byPlace: {} }
export const noAdjustment: Adjustment = { monthly: 0, local: 0 }
export const canAddLocal = (c: Country) => c.model === 'USA' && c.id.length === 5 && c.id !== 'US-DC'

export function readSettings(params: URLSearchParams, places: Country[]): TaxSettings {
  const household = params.get('filing') as Household
  const value = (s: string | null, max: number) =>
    s && /^\d{1,10}(\.\d{1,2})?$/.test(s) && +s <= max ? +s : 0
  const byPlace: TaxSettings['byPlace'] = {}
  for (const c of places) {
    const monthly = value(params.get('monthly.' + c.id), 1e9)
    const local = canAddLocal(c) ? value(params.get('local.' + c.id), 10) : 0
    if (monthly || local) byPlace[c.id] = { monthly, local }
  }
  return {
    household: Object.hasOwn(households, household) ? household : defaults.household,
    retirement: value(params.get('401k'), 50),
    byPlace,
  }
}

export function writeSettings(params: URLSearchParams, settings: TaxSettings, places: Country[]) {
  if (places.some((c) => c.model === 'USA')) {
    if (settings.household !== defaults.household) params.set('filing', settings.household)
    if (settings.retirement) params.set('401k', String(settings.retirement))
  }
  for (const c of places) {
    const adjustment = settings.byPlace[c.id]
    if (adjustment?.monthly) params.set('monthly.' + c.id, String(adjustment.monthly))
    if (adjustment?.local && canAddLocal(c)) params.set('local.' + c.id, String(adjustment.local))
  }
}
