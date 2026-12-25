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
import { normalize, percent } from '../src/format.ts'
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

test('Singapore relief, Hong Kong MPF and 2026/27 allowance, UAE expat', () => {
  near(net(byId.get('SG')!, 81000), 81000 - 3350)
  near(net(byId.get('HK')!, 350000), 350000 - 17500 - 14250)
  near(grossFor(byId.get('HK')!, 84000), 84000)
  near(grossFor(byId.get('AE')!, 123456), 123456)
})

test('Monthly HKD and annual HKD produce different California income and payroll shares', () => {
  const hk = byId.get('HK')!
  const ca = byId.get('US-CA')!
  // Fix both FX quotes so a weekly refresh cannot change the expected bracket.
  const rates = {
    ...fallback,
    HKD: { ...fallback.HKD, rate: 8.3813 },
    USD: { ...fallback.USD, rate: 1.0688 },
  }
  const annual = compare(hk, 65000, ca, rates)
  assert.equal(annual.payrollOnly, true)
  assert.equal(annual.incomeRate, 0)
  assert.equal(percent(annual.rate), '8.95%')
  const monthly = compare(hk, 65000 * 12, ca, rates)
  near(net(hk, 780000), 780000 - 18000 - 86890)
  assert.equal(monthly.required.toFixed(2), '121967.49')
  assert.ok(monthly.parts && 'fica' in monthly.parts)
  near(monthly.parts.income, 17966 + (monthly.required - 16100 - 105700) * 0.24)
  const caTax = 3310.88 + (monthly.required - 5900 - 75197) * 0.093 - 158
  assert.equal(monthly.parts.regional.toFixed(2), caTax.toFixed(2))
  near(monthly.parts.fica, monthly.required * 0.0765)
  near(monthly.parts.payroll, monthly.required * 0.013)
  assert.equal(monthly.payrollOnly, false)
  assert.equal(percent(monthly.incomeRate!), '20.46%')
  assert.equal(percent(monthly.rate), '29.41%')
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
  assert.equal(locations.length, 112)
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
  near(usTaxes('TX', 100000).income, 13170)
  near(usTaxes('TX', 100000).fica, 7650)
  near(usTaxes('TX', 100000).net, 79180)
  near(usTaxes('FL', 250000).fica, 184500 * 0.062 + 250000 * 0.0145 + 50000 * 0.009)
  near(usTaxes('CA', 100000).payroll, 1300)
  near(usTaxes('CA', 100000).regional, 4910.86)
  near(usTaxes('CA', 100000).net, 72969.14)
  near(usTaxes('PA', 100000).regional, 3070)
  const dc = byId.get('US-DC')!
  const target = net(dc, 225000)
  assert.ok(grossFor(dc, target) < 224000)
  near(net(dc, grossFor(dc, target)), target)
})
test('All 50 states and DC deduct federal, state and payroll amounts once in either direction', () => {
  const noWageTax = new Set(['AK', 'FL', 'NH', 'NV', 'SD', 'TN', 'TX', 'WA', 'WY'])
  for (const code of Object.keys(regions.US)) {
    const country = byId.get('US-' + code)!
    const { regional, payroll } = usTaxes(code, 100000)
    assert.equal(regional === 0, noWageTax.has(code), code)
    const take = 100000 - 13170 - 7650 - regional - payroll
    near(net(country, 100000), take)
    near(evaluateSalary(country, 100000, { country, annual: 100000 }, fallback).take, take)
    near(grossFor(country, take), 100000)
  }
  const match = compare(byId.get('US-CA')!, 100000, byId.get('US-TX')!, fallback)
  near(match.take, 72969.14)
  near(match.required, 91171.48543)
})
test('Scottish starter rate, Canadian payroll caps and province differences', () => {
  near(net(byId.get('GB-SCT')!, 14000), 14000 - 1430 * 0.27)
  assert.ok(net(byId.get('GB-SCT')!, 65000) < net(byId.get('GB-ENG')!, 65000))
  near(canadaTaxes('ON', 100000).payroll, 4230.45 + 416 + 1123.07)
  near(canadaTaxes('QC', 100000).payroll, 4479.3 + 416 + 895.7 + 430)
  assert.ok(canadaTaxes('BC', 100000).net > canadaTaxes('ON', 100000).net)
})

test('Resident city taxes add to the correct state without changing state-only estimates', () => {
  for (const [city, amount] of Object.entries({
    'NY-NYC': 12000 * 0.03078 + 13000 * 0.03762 + 25000 * 0.03819 + 42000 * 0.03876,
    'PA-PHL': 3737.5,
    'MI-DET': 2385.6,
    'MO-STL': 1000,
    'MO-KC': 1000,
  })) {
    const state = usTaxes(city.slice(0, 2), 100000)
    const result = usTaxes(city, 100000)
    near(result.city, amount)
    near(result.net, state.net - amount)
    near(grossFor(byId.get('US-' + city)!, result.net), 100000)
  }
  near(usTaxes('NY-NYC', 8000).city, 0)
  near(usTaxes('MI-DET', 600).city, 0)
})
test('Named local overrides are complete rates across all models', () => {
  for (const id of ['US', 'AU', 'IN', 'CA', 'GB']) {
    const place = decodeCountry(id + '~Test%2C%20Town:28.5')!
    near(net(place, 100000), 71500)
    assert.equal(encodeCountry(place), id + '~Test%2C%20Town:28.5')
  }
})
import { mergeRates } from '../src/rates.ts'
test('Refresh retains dated rates on partial, older, future or malformed responses', () => {
  const rates = { ...fallback, USD: { date: '2026-01-01', rate: 1.2 } }
  const quote = { base: 'EUR', quote: 'USD', date: '2026-03-02', rate: 1.21 }
  const today = '2026-03-03'
  for (const bad of [
    { rate: 0 },
    { rate: Infinity },
    { date: '2026-03-04' },
    { date: '2026-02-31' },
    { date: '2025-12-31' },
    { base: 'GBP' },
    { quote: '__proto__' },
  ])
    assert.equal(mergeRates(rates, [{ ...quote, ...bad }], today), rates)
  const refreshed = mergeRates(rates, [quote], today)
  assert.deepEqual(refreshed.USD, { date: quote.date, rate: quote.rate })
  assert.equal(refreshed.GBP, rates.GBP)
  assert.equal(rates.USD.rate, 1.2)
})
import { needsReview } from '../src/finance.ts'
test('Warnings use the correct tax-year boundary and skip custom inputs', () => {
  for (const [id, end, start] of [
    ['US-NY-NYC', '2026-12-31', '2027-01-01'],
    ['CA-ON', '2026-12-31', '2027-01-01'],
    ['GB-SCT', '2027-04-05', '2027-04-06'],
    ['HK', '2027-03-31', '2027-04-01'],
  ]) {
    assert.equal(needsReview(byId.get(id)!, end), false)
    assert.equal(needsReview(byId.get(id)!, start), true)
  }
  assert.equal(needsReview(decodeCountry('US~Denver:25')!, '2029-01-01'), false)
})
import { currencyRate, evaluateSalary, readOffers, currencyCodes } from '../src/finance.ts'

test('Straight conversion preserves the original tax basis across available currencies', () => {
  const rates = {
    ...fallback,
    USD: { rate: 1.2, date: '2026-12-24' },
    GBP: { rate: 0.8, date: '2026-12-24' },
  }
  near(currencyRate('EUR', 'USD', rates), 1.2)
  near(currencyRate('GBP', 'USD', rates), 1.5)
  near(currencyRate('USD', 'EUR', rates), 1 / 1.2)
  for (const code of currencyCodes) {
    near(currencyRate(code, code, rates), 1)
    near(currencyRate('GBP', code, rates) * currencyRate(code, 'GBP', rates), 1)
  }
  const uk = byId.get('GB-ENG')!
  const offer = evaluateSalary(uk, 65000, { country: byId.get('US-TX')!, annual: 100000 }, rates)
  near(offer.take, 79180)
  near(offer.take / offer.fx, 79180 / 1.5)
  near(offer.rate, 20.82)
  near(offer.converted, 100000 / 1.5)
  near(offer.difference, 100 * (100000 / 1.5 / 65000 - 1))
  near(net(uk, 65000) * offer.fx, 48257.4 * 1.5)
})

test('Shared links accept up to four offers including duplicates and named locations', () => {
  const params = new URLSearchParams()
  for (const value of [
    '-3,GB-ENG',
    '0,US-TX',
    'Infinity,US-NY',
    '100,XX',
    '12,US-CA,xx',
    '100,US-CA',
    '200,US-CA',
    '123.45,US~Denver%2C%20CO:25',
    '300,IN:30',
    '400,GB-SCT',
  ])
    params.append('offer', value)
  const offers = readOffers(new URLSearchParams(params.toString()))
  assert.deepEqual(
    offers.map((o) => o.annual),
    [100, 200, 123.45, 300],
  )
  assert.equal(offers[2].country.region, 'Denver, CO')
  near(net(offers[3].country, offers[3].annual), 210)
  assert.deepEqual(readOffers(new URLSearchParams()), [])
})

import { egyptTaxes } from '../src/egypt.ts'
test('Egypt applies the employee insurance limits, fund levy, exemption and lower-band withdrawals', () => {
  const egypt = byId.get('EG')!
  assert.equal(egypt.currency, 'EGP')
  near(egyptTaxes(24000).insurance, 3564)
  near(net(egypt, 120000), 120000 - 13200 - 60 - 1500 - 2250 - 3360)
  near(egyptTaxes(240000).insurance, 22044)
  // Above the insurance cap, taxable earnings are gross less 22,044 and 20,000.
  for (const [taxable, income] of [
    [400000, 74750],
    [600000, 124750],
    [600010, 128752.5],
    [700010, 156502.5],
    [800010, 185002.5],
    [900010, 215002.5],
    [1200010, 300002.75],
  ]) {
    const gross = taxable + 42044
    near(egyptTaxes(gross).income, income)
    near(egyptTaxes(gross + 9.99).income, income)
    const target = net(egypt, gross)
    const match = grossFor(egypt, target)
    assert.ok(match <= gross + 0.001)
    near(net(egypt, match), target)
  }
})
test('Older Egypt links keep an explicit rate while new links get the automatic model', () => {
  assert.equal(decodeCountry('EG')?.model, 'EGY')
  const old = decodeCountry('EG:21.25')!
  assert.equal(encodeCountry(old), 'EG:21.25')
  near(net(old, 100000), 78750)
})
