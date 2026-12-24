import assert from 'node:assert/strict'
import test from 'node:test'
import { byId, compare, evaluateSalary, fallback, grossFor, locations, net } from '../src/finance.ts'
import { usTaxes } from '../src/regions.ts'
import {
  defaults,
  households,
  readSettings,
  writeSettings,
  type Household,
  type TaxSettings,
} from '../src/tax-settings.ts'

function near(actual: number, expected: number) {
  assert.ok(Math.abs(actual - expected) < 0.00001, actual + ' != ' + expected)
}
const joint: TaxSettings = { ...defaults, household: 'joint2' }
const head: TaxSettings = { ...defaults, household: 'head1' }
const ca = byId.get('US-CA')!
const tx = byId.get('US-TX')!
const hk = byId.get('HK')!

test('Filing status changes standard deductions, brackets, credits, state tax and Additional Medicare', () => {
  const married = usTaxes('CA', 100000, joint)
  near(married.deduction, 32200)
  near(married.credit, 4400)
  near(married.income, 3240)
  near(married.regional, 964.16)
  // A wage-only household has no public-assistance exemption from Idaho's building fund tax.
  near(
    usTaxes('ID', 100000, joint).regional,
    usTaxes('ID', 100000, { ...joint, household: 'joint0' }).regional,
  )
  near(married.net, 86845.84)
  near(usTaxes('TX', 100000, head).income, 7388)
  near(usTaxes('TX', 100000, { ...joint, household: 'joint0' }).income, 7640)
  near(usTaxes('TX', 35000, joint).income, 0)
  near(usTaxes('TX', 35000, joint).credit, 280)
  near(usTaxes('TX', 400000, joint).credit, 4400)
  near(usTaxes('TX', 400001, joint).credit, 4350)
  near(usTaxes('TX', 201000, head).credit, 2150)
  near(usTaxes('TX', 244000, head).credit, 0)
  near(usTaxes('TX', 300000, head).fica - usTaxes('TX', 300000, joint).fica, 450)
  near(usTaxes('NY-NYC', 100000, joint).city, 21600 * 0.03078 + 23400 * 0.03762 + 36950 * 0.03819)
  near(usTaxes('MI-DET', 100000, joint).city, (100000 - 2400) * 0.024)
})

test('Traditional deferrals reduce cash and income tax, retain payroll wages and respect PA and the annual cap', () => {
  const settings = { ...defaults, retirement: 10 }
  const result = usTaxes('CA', 100000, settings)
  near(result.contribution, 10000)
  near(result.income, 10970)
  near(result.regional, usTaxes('CA', 90000).regional)
  near(result.fica, 7650)
  near(result.payroll, 1300)
  near(usTaxes('TX', 300000, settings).contribution, 24500)
  const philly = usTaxes('PA-PHL', 100000, settings)
  near(philly.regional, 3070)
  near(philly.city, 3737.5)
  near(usTaxes('MO-KC', 100000, settings).city, 900)
})

test('Extra local and after-tax costs follow the location across offers, exchange rates and target salaries', () => {
  const settings = {
    ...defaults,
    byPlace: { 'US-TX': { monthly: 250, local: 1.25 }, HK: { monthly: 600, local: 0 } },
  }
  near(net(tx, 100000, settings), 79180 - 1250 - 3000)
  near(net(hk, 350000, settings), 350000 - 17500 - 14250 - 7200)
  near(net(tx, 1000, settings), 0)
  const offer = evaluateSalary(hk, 350000, { country: tx, annual: 100000 }, fallback, settings)
  near(offer.take, 74930)
  near(offer.extra, 3000)
  for (const dest of locations) {
    const options = { ...joint, byPlace: { ...settings.byPlace, [dest.id]: { monthly: 275, local: 0 } } }
    const result = compare(hk, 350000, dest, fallback, options)
    near(net(dest, result.required, options) / result.fx, net(hk, 350000, options))
  }
})

test('All US household profiles invert through retirement caps, tax brackets and credit thresholds', () => {
  for (const household of Object.keys(households) as Household[]) {
    for (const retirement of [0, 7.5, 50]) {
      for (const place of locations.filter((c) => c.model === 'USA')) {
        const settings = {
          household,
          retirement,
          byPlace: { [place.id]: { monthly: 275, local: place.id === 'US-CA' ? 2.5 : 0 } },
        }
        for (const gross of [
          14000, 55000, 100000, 184500, 200000, 200001, 206500, 224501, 245000, 250000, 326666.67,
          400000, 400001, 475000, 1000000, 4e7,
        ]) {
          const target = net(place, gross, settings)
          const answer = grossFor(place, target, settings)
          near(net(place, answer, settings), target)
          assert.ok(answer <= gross + 0.00001)
        }
      }
    }
  }
})

test('Share only active places and validate personalized inputs from links', () => {
  const params = new URLSearchParams()
  const settings = {
    ...joint,
    retirement: 4.75,
    byPlace: { 'US-CA': { monthly: 150.5, local: 1.25 }, HK: { monthly: 800, local: 0 } },
  }
  writeSettings(params, settings, [ca, hk])
  assert.deepEqual(readSettings(params, [ca, hk]), settings)
  const filtered = new URLSearchParams()
  writeSettings(filtered, settings, [hk])
  assert.equal(filtered.toString(), 'monthly.HK=800')
  assert.deepEqual(
    readSettings(
      new URLSearchParams(
        'filing=constructor&401k=51&local.US-CA=12&monthly.HK=-1&local.HK=2&monthly.US-TX=4',
      ),
      [ca, hk],
    ),
    defaults,
  )
})
