import test from 'node:test'
import assert from 'node:assert/strict'
import {
  byId,
  compare,
  countries,
  locations,
  exchange,
  fallback,
  grossFor,
  net,
  outside,
} from '../src/finance.ts'
import { normalize } from '../src/format.ts'
import tables from '../src/data/oecd.json' with { type: 'json' }

function near(actual: number, expected: number) {
  assert.ok(
    Math.abs(expected - actual) < Math.max(0.000001, Math.abs(expected) * 1e-10),
    actual + ' != ' + expected,
  )
}

test('UK PAYE, including allowance taper and additional rate', () => {
  const uk = byId.get('GB')!
  near(net(uk, 12570), 12570)
  near(net(uk, 65000), 48257.4)
  near(net(uk, 110000), 72357.4)
  near(net(uk, 200000), 117786.4)
})

test('Singapore relief, Hong Kong MPF and tax credit, UAE expat', () => {
  near(net(byId.get('SG')!, 81000), 81000 - 3350)
  near(net(byId.get('HK')!, 350000), 350000 - 17500 - 16085 + 3000)
  near(grossFor(byId.get('HK')!, 84000), 84000)
  near(grossFor(byId.get('AE')!, 123456), 123456)
})

test('OECD values match all 201 observations per country using a table', () => {
  for (const country of countries) {
    if (['GBR', 'USA', 'CAN'].includes(country.model) || !(country.model in tables)) continue
    const curve = tables[country.model as keyof typeof tables]
    assert.equal(curve.net.length, 201)
    curve.net.forEach((target, i) => {
      const salary = (curve.wage * (50 + i)) / 100
      near(net(country, salary), target)
      assert.ok(grossFor(country, target) <= salary + 0.01)
      assert.equal(outside(country, salary), false)
    })
    assert.ok(outside(country, curve.wage * 3))
    assert.ok(outside(country, curve.wage * 0.2))
  }
})

test('All automatic regional and country comparisons preserve take-home in home currency', () => {
  assert.equal(locations.length, 106)
  for (const from of locations)
    for (const to of locations) {
      if (from === to) continue
      near(exchange(from, to, fallback) * exchange(to, from, fallback), 1)
      for (const gross of [0, 1, 32000, 65000, 123456.78, 1e7, 1e9]) {
        const row = compare(from, gross, to, fallback)
        near(net(to, row.required) / row.fx, net(from, gross))
        assert.ok(row.rate >= -0.001 && row.rate < 100)
      }
    }
})

test('Grouped digits and decimals are preserved while editing', () => {
  assert.equal(normalize('12345.00'), '12,345.00')
  assert.equal(normalize('1,234,567.'), '1,234,567.')
  assert.equal(normalize(''), '')
  for (const s of ['1.2.3', '-10', '45x', '1e99', '3.442']) assert.equal(normalize(s), null)
})

import { manualCountries, decodeCountry, encodeCountry } from '../src/finance.ts'
test('Custom countries require an explicit rate and convert in both directions', () => {
  const uk = byId.get('GB')!
  assert.equal(new Set([...countries, ...manualCountries].map((c) => c.id)).size, 198)
  for (const entry of manualCountries) {
    assert.equal(decodeCountry(entry.id), undefined)
    assert.equal(decodeCountry(entry.id + ':100'), undefined)
    assert.equal(decodeCountry(entry.id + ':-1'), undefined)
    const c = decodeCountry(entry.id + ':18.75')!
    assert.equal(encodeCountry(c), entry.id + ':18.75')
    near(net(c, 100000), 81250)
    near(grossFor(c, 81250), 100000)
    for (const [from, to] of [
      [uk, c],
      [c, uk],
    ]) {
      const row = compare(from, 75000, to, fallback)
      near(net(to, row.required) / row.fx, net(from, 75000))
    }
  }
})

import { usTaxes, regions, canadaTaxes } from '../src/regions.ts'
test('all US states and DC, Canadian provinces and territories and UK nations have stable IDs', () => {
  for (const [id, count] of Object.entries({ US: 51, CA: 13, GB: 4 })) {
    assert.equal(Object.keys(regions[id]).length, count)
    for (const code in regions[id]) {
      const c = byId.get(id + '-' + code)!
      assert.equal(decodeCountry(encodeCountry(c)), c)
      assert.equal(c.region, regions[id][code])
    }
  }
})
test('US single filer with a standard deduction, employee payroll taxes and state taxes', () => {
  near(usTaxes('TX', 100000).income, 13449)
  near(usTaxes('TX', 100000).fica, 7650)
  near(usTaxes('TX', 100000).net, 78901)
  near(usTaxes('FL', 250000).fica, 176100 * 0.062 + 250000 * 0.0145 + 50000 * 0.009)
  near(usTaxes('CA', 100000).payroll, 1200)
  near(usTaxes('CA', 100000).regional, 5054.98)
  near(usTaxes('CA', 100000).net, 72646.02)
  near(usTaxes('PA', 100000).regional, 3070)
  const dc = byId.get('US-DC')!
  const target = net(dc, 220000)
  assert.ok(grossFor(dc, target) < 219000)
  near(net(dc, grossFor(dc, target)), target)
})
test('Scottish starter rate, Canadian payroll caps and province differences', () => {
  near(net(byId.get('GB-SCT')!, 14000), 14000 - 1430 * 0.27)
  assert.ok(net(byId.get('GB-SCT')!, 65000) < net(byId.get('GB-ENG')!, 65000))
  near(canadaTaxes('ON', 100000).payroll, 4034.1 + 396 + 1077.48)
  near(canadaTaxes('QC', 100000).payroll, 4339.2 + 396 + 860.67 + 484.12)
  assert.ok(canadaTaxes('BC', 100000).net > canadaTaxes('ON', 100000).net)
})
