import test from 'node:test'
import assert from 'node:assert/strict'
import { budget, cityLocations, incomeStanding, incomes, mapPaths, scenarios } from '../src/explore.ts'
import { byId, decodeCountry, exchange, fallback, locations, net } from '../src/finance.ts'
import { defaults } from '../src/tax-settings.ts'
import data from '../src/data/percentiles.json' with { type: 'json' }

const hk = byId.get('HK')!
test('WID coverage, currencies, complete monotone thresholds and top-income boundaries', () => {
  const ranks = incomes(hk, 780000, fallback)
  assert.equal(ranks.length, Object.keys(data).length)
  for (const [index, r] of ranks.entries()) {
    assert.equal(r.cuts.length, 99)
    assert.equal(r.currency, r.dest.currency)
    assert.ok(r.year >= 2025)
    assert.ok(r.cuts.every((v, i) => Number.isFinite(v) && (!i || v >= r.cuts[i - 1])))
    assert.equal(r.gross, 780000 * exchange(hk, r.dest, fallback))
    if (index) assert.ok(ranks[index - 1].rank >= r.rank)
  }
  const rank = (amount: number) => incomes(hk, amount, fallback).find((r) => r.dest.id === 'HK')!.rank
  assert.equal(rank(data.HK.cuts[89] - 0.01), 89)
  assert.equal(rank(data.HK.cuts[89]), 90)
  assert.equal(rank(data.HK.cuts[98] * 10), 99)
})
test('Income groups use the percentile reached and respect the endpoints', () => {
  assert.equal(incomeStanding(0), 'Bottom 1%')
  assert.equal(incomeStanding(9), 'Bottom 10%')
  assert.equal(incomeStanding(49), 'Bottom 50%')
  assert.equal(incomeStanding(50), 'Top 50%')
  assert.equal(incomeStanding(85), 'Top 15%')
  assert.equal(incomeStanding(99), 'Top 1%')
})
test('Same gross and equivalent pay use the calculator, including federal, state and city tax and user adjustments', () => {
  const annual = 780000
  const settings = {
    ...defaults,
    retirement: 5,
    byPlace: { 'US-CA': { monthly: 125, local: 1 }, HK: { monthly: 300, local: 0 } },
  }
  const rows = scenarios(hk, annual, fallback, settings, [])
  assert.equal(rows.length, locations.length)
  const ca = rows.find((r) => r.dest.id === 'US-CA')!
  assert.ok(ca.same.rate > 20)
  assert.equal(ca.same.monthly, 125)
  const ny = rows.find((r) => r.dest.id === 'US-NY')!
  const city = rows.find((r) => r.dest.id === 'US-NY-NYC')!
  assert.ok(city.netHome < ny.netHome)
  for (const { dest, same, match, netHome } of rows) {
    assert.equal(same.required, annual * exchange(hk, dest, fallback))
    assert.equal(netHome, net(dest, same.required, settings) / same.fx)
    assert.ok(Math.abs(match.take / match.fx - net(hk, annual, settings)) < 0.01, dest.id)
    assert.ok(Number.isFinite(match.converted))
  }
  const manual = decodeCountry('IN:24')!
  assert.equal(
    scenarios(manual, annual, fallback, defaults, []).find((s) => s.dest.id === manual.id)!.netHome,
    annual * 0.76,
  )
})
test('All cities resolve to distinct tax locations, monthly costs can exceed net pay', () => {
  for (const id of Object.keys(cityLocations)) assert.equal(byId.get(id)?.id, id)
  assert.deepEqual(budget(2000, ['900.25', '', '100', '25', '0']), { spent: 1025.25, left: 974.75 })
  assert.equal(budget(250, ['300']).left, -50)
})
test('Map drawing preserves delta coordinates, latitude direction, holes and city overlay order', () => {
  const paths = mapPaths({
    'US-NY-NYC': [],
    'US-NY': [
      [
        [10000, 20000, 20000, 0, 0, 10000],
        [20000, 21000, 300, 0, 0, 300],
      ],
    ],
  })
  assert.equal(paths[0].id, 'US-NY')
  assert.equal(paths[0].d, 'M1 -2L3 -2L3 -3ZM2 -2.1L2.03 -2.1L2.03 -2.13Z')
})
