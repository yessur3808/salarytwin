import assert from 'node:assert/strict'
import test from 'node:test'
import tables from '../src/data/oecd.json' with { type: 'json' }
import {
  byId,
  compare,
  countries,
  evaluateSalary,
  familyLimits,
  fallback,
  grossFor,
  locations,
  net,
} from '../src/finance.ts'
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

function profile(family: Household): TaxSettings {
  return { ...defaults, family, household: family }
}

test('Hong Kong applies qualifying family allowances to progressive rates only', () => {
  const annual = 65000 * 12
  for (const [family, tax] of [
    ['single', 86890],
    ['joint0', 62240],
    ['joint1', 38440],
    ['head1', 38440],
    ['joint2', 14880],
    ['head2', 14880],
  ] as const) {
    const settings = profile(family)
    near(net(hk, annual, settings), annual - 18000 - tax)
    near(grossFor(hk, annual - 18000 - tax, settings), annual)
    near(net(hk, 10018000, settings), 10000000 - 750000 - 800000)
  }
})

test('Qualifying HK rent reduces both tax bases, never cash wages, and respects the basic cap', () => {
  const rent = (amount: number) => ({
    ...profile('joint2'),
    byPlace: { HK: { monthly: 0, local: 0, rent: amount } },
  })
  near(net(hk, 780000, rent(5000)), 762000 - 7200)
  near(net(hk, 780000, rent(20000)), 762000 - 3520)
  near(net(hk, 10018000, rent(20000)), 10000000 - 750000 - 784000)
  near(grossFor(hk, 758480, rent(20000)), 780000)
  near(net(hk, 50000, rent(20000)), 50000)
  near(net(tx, 120000, rent(20000)), net(tx, 120000, joint))
})

test('Singapore spouse and qualifying child relief account for changes at bracket thresholds', () => {
  const sg = byId.get('SG')!
  near(net(sg, 81000, profile('joint2')), 81000 - 2650)
  near(net(sg, 81000, profile('head1')), 81000 - 3070)
  near(net(sg, 31000, profile('joint2')), 31000)
  near(grossFor(sg, 81000 - 2650, profile('joint2')), 81000)
})

test('Household links work without US locations, preserve overrides and keep older US-only settings local', () => {
  const settings = { ...profile('joint2'), byPlace: { HK: { monthly: 0, local: 0, rent: 12000 } } }
  const params = new URLSearchParams()
  writeSettings(params, settings, [hk])
  assert.deepEqual(readSettings(params, [hk]), settings)
  const override = { ...settings, household: 'single' as const }
  writeSettings(params, override, [hk, ca])
  assert.deepEqual(readSettings(params, [hk, ca]), override)
  const legacy = readSettings(new URLSearchParams('filing=joint2'), [hk, ca])
  near(net(hk, 780000, legacy), net(hk, 780000))
  near(net(ca, 100000, legacy), net(ca, 100000, joint))
  assert.deepEqual(readSettings(new URLSearchParams('family=constructor&rent.HK=-100'), [hk]), defaults)
})

test('OECD household estimates use matching forward and reverse curves, including projections', () => {
  let count = 0
  for (const c of countries) {
    if (!(c.model in tables) || ['CAN', 'GBR', 'USA'].includes(c.model)) continue
    count++
    const curve = tables[c.model as keyof typeof tables]
    for (const family of ['joint0', 'joint2', 'head2'] as const) {
      const settings = profile(family)
      const pay = curve[family]
      assert.equal(pay.length, 201)
      for (let i = 0; i < pay.length; i++) {
        const gross = (curve.wage * (50 + i)) / 100
        near(net(c, gross, settings), pay[i])
        const required = grossFor(c, pay[i], settings)
        assert.ok(required <= gross + 0.01)
        near(net(c, required, settings), pay[i])
      }
      for (const salary of [curve.wage * 0.2, curve.wage * 1.345, curve.wage * 4]) {
        const target = net(c, salary, settings)
        near(net(c, grossFor(c, target, settings), settings), target)
      }
    }
    near(net(c, curve.wage, profile('head1')), curve.net[50])
    near(net(c, curve.wage, profile('joint1')), curve.joint0[50])
    assert.match(familyLimits([c], profile('joint1')), /No child adjustment/)
    assert.equal(familyLimits([c], profile('joint2')), '')
  }
  assert.equal(count, 35)
})
