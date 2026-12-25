import test from 'node:test'
import examples from './world-examples.json' with { type: 'json' }
import assert from 'node:assert/strict'
import {
  byId,
  countries,
  decodeCountry,
  encodeCountry,
  familyLimits,
  grossFor,
  manualCountries,
  needsReview,
  net,
  currencyCodes,
} from '../src/finance.ts'
import { worldRules, worldTaxes } from '../src/world-tax.ts'
import { defaults } from '../src/tax-settings.ts'

test('All country profiles have a known currency, coverage mode and a valid tax source', () => {
  assert.equal(countries.length, 197)
  assert.deepEqual(
    manualCountries.map((c) => c.id),
    ['KP'],
  )
  assert.equal(Object.keys(worldRules).length, 155)
  for (const [id, r] of Object.entries(worldRules)) {
    const c = byId.get(id)!
    assert.equal(c.model, 'world')
    assert.ok(currencyCodes.includes(c.currency))
    assert.equal(decodeCountry(encodeCountry(c)), c)
    assert.equal(net(decodeCountry(id + ':22')!, 100), 78)
    assert.ok(r.source === 'actc' || new URL(r.source).protocol === 'https:')
    assert.equal(needsReview(c, '2026-12-25'), ['SS', 'CU'].includes(id))
    for (const bands of [r.income, ...r.payroll]) {
      assert.equal(bands[0][0], 0)
      for (const [i, [start, rate]] of bands.entries()) {
        assert.ok(i === 0 || start > bands[i - 1][0], id)
        assert.ok(rate >= 0 && rate < 100, id)
      }
    }
  }
})

test('Reference salaries match the published calculations and distinguish contributions from tax', () => {
  // Adapted from https://allcountrytaxcalculator.com/api/take-home.csv (CC BY 4.0).
  assert.deepEqual(
    Object.keys(examples),
    Object.keys(worldRules).filter((id) => worldRules[id].source === 'actc'),
  )
  for (const [id, points] of Object.entries(examples))
    for (const [gross, take] of points)
      assert.ok(Math.abs(net(byId.get(id)!, gross) - take) <= 0.50001, id)
  assert.equal(net(byId.get('PS')!, 200000), 186650)
  assert.equal(net(byId.get('BH')!, 100000), 99000)
  assert.equal(net(byId.get('QA')!, 100000), 100000)
  assert.equal(worldTaxes('UA', 100000, defaults).income, 23000)
  assert.equal(worldTaxes('DM', 100000, defaults).payroll, 5670)
  assert.equal(worldTaxes('KH', 18000000, defaults).income, 0)
  assert.equal(worldTaxes('KH', 24000000, defaults).income, 300000)
})

test('Reverse salaries match net pay near contribution limits, rebate cliffs, and new household deductions', () => {
  const settings = { ...defaults, family: 'joint2' as const, household: 'joint2' as const }
  for (const [id, r] of Object.entries(worldRules)) {
    const c = byId.get(id)!
    const points = [
      ...r.income.map((b) => b[0] + (r.allow ?? 0)),
      ...r.payroll.flat().map((b) => b[0]),
      r.rebateBelow ?? 0,
    ]
    if (id === 'IN') points.push(1275000, 5075000, 10075000, 20075000)
    if (id === 'BR') points.push(60000, 88200)
    for (const p of points)
      for (const g of [p - 0.01, p, p + 0.01]) {
        if (g <= 0) continue
        const target = net(c, g, settings)
        const answer = grossFor(c, target, settings)
        const tolerance = Math.max(1e-5, g * 1e-12)
        assert.ok(
          answer <= g + tolerance && Math.abs(net(c, answer, settings) - target) < tolerance,
          id + ' at ' + g,
        )
      }
    assert.equal(!!familyLimits([c], settings), !r.family, id)
    if (r.family) assert.ok(net(c, 1e10, settings) > net(c, 1e10), id)
  }
  assert.equal(worldTaxes('ID', 100000000, settings).family, 13500000)
  assert.equal(worldTaxes('TH', 500000, settings).family, 120000)
  assert.equal(worldTaxes('VN', 500000000, settings).family, 148800000)
})
