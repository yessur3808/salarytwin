import { useState } from 'react'
import { ChevronDown, ArrowUpDown, LocateFixed, Info, X } from 'lucide-react'
import { Flag, Detail, Picker, RateForm } from './components.tsx'
import { cities, coverage } from './regions.ts'
import {
  fullName,
  taxYear,
  currencyCodes,
  fallback,
  type Country,
  type Result,
  type Currency,
  type Rates,
  type Salary,
} from './finance.ts'
import { money, normalize, percent, salaryText } from './format.ts'

export function Place({ country }: { country: Country }) {
  const reference = coverage[country.id]
  return (
    <span className="place">
      {reference ? country.name : (country.region ?? country.name)}
      {country.region && <small>{reference ?? country.name}</small>}
    </span>
  )
}

export function Deductions({ row, period }: { row: Result; period: number }) {
  const { dest, required, monthly, extra } = row
  if (!required) return null
  return (
    <>
      <USDeductions row={row} period={period} />
      {monthly > 0 && (
        <span className="extra-pay">
          {money(dest, extra / period)} after-tax deductions
          {extra < monthly * 12 && ' · Capped at available pay'}
        </span>
      )}
    </>
  )
}

function USDeductions({ row, period }: { row: Result; period: number }) {
  const { dest, parts } = row
  if (!parts || !('fica' in parts)) return null
  const code = dest.id.slice(3)
  const amount = (annual: number) => money(dest, annual / period)
  return (
    <span className="us-deductions">
      <span>Federal {amount(parts.income)}</span>
      <span>
        {code === 'DC' ? 'DC' : 'State'} {amount(parts.regional)}
      </span>
      {cities[code] && <span>City {amount(parts.city)}</span>}
      {parts.local > 0 && <span>Local {amount(parts.local)}</span>}
      {parts.contribution > 0 && <span>401(k) {amount(parts.contribution)}</span>}
      <span>Payroll {amount(parts.fica + parts.payroll)}</span>
    </span>
  )
}

export function SalaryFields({
  home,
  annual,
  period,
  setAnnual,
  pick,
  location,
  number,
  focus,
}: {
  home: Country
  annual: number
  period: number
  setAnnual: (annual: number) => void
  pick: () => void
  location?: { label: string; busy: boolean; locate: () => void }
  number?: number
  focus?: boolean
}) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <div className="fields">
      <div>
        <div className="label location-label">
          <span aria-live="polite">{location?.label ?? 'Location'}</span>
          {location && (
            <button
              className="locate"
              aria-label="Use my location"
              title="Use my location"
              onClick={location.locate}
            >
              <LocateFixed size={15} />
              <span>{location.busy ? 'Locating…' : 'Locate me'}</span>
            </button>
          )}
        </div>
        <button
          className="field country-field"
          aria-label={(number ? 'Salary ' + number + ' location, ' : 'Your country, ') + fullName(home)}
          onClick={pick}
        >
          <Flag country={home} />
          <Place country={home} />
          <ChevronDown size={18} />
        </button>
      </div>
      <label>
        <span className="label">Gross salary per {period === 12 ? 'month' : 'year'}</span>
        <span className="field pay">
          <span>{home.symbol}</span>
          <input
            type="text"
            inputMode="decimal"
            aria-label={number ? 'Salary ' + number + ' gross salary' : 'Gross salary'}
            aria-description={period === 12 ? 'Per month' : 'Per year'}
            autoFocus={focus}
            placeholder="0"
            value={draft ?? (annual ? salaryText(annual / period) : '')}
            aria-invalid={annual <= 0}
            onFocus={(e) => e.target.select()}
            onChange={(e) => {
              const el = e.currentTarget
              const next = normalize(el.value)
              if (next === null) return
              const end = el.selectionStart ?? el.value.length
              const rest = el.value.slice(end).replace(/,/g, '').length
              let pos = next.length
              for (let i = 0; i < rest && pos > 0;) if (next[--pos] !== ',') i++
              setDraft(next)
              setAnnual(Number(next.replaceAll(',', '')) * period)
              queueMicrotask(() => el.setSelectionRange(pos, pos))
            }}
            onBlur={() => setDraft(null)}
          />
          {home.symbol !== home.currency && <small>{home.currency}</small>}
        </span>
      </label>
    </div>
  )
}

export function Offer({
  number,
  salary,
  row,
  home,
  annual,
  take,
  period,
  update,
  remove,
  swap,
  focus,
}: {
  number: number
  salary: Salary
  row: Result
  home: Country
  annual: number
  take: number
  period: number
  update: (salary: Salary) => void
  remove: () => void
  swap: () => void
  focus: boolean
}) {
  const [panel, setPanel] = useState<'pick' | 'details' | 'rate' | null>(null)
  const { country } = salary
  const close = () => setPanel(null)
  const choose = (country: Country) => {
    update({ ...salary, country })
    close()
  }
  const inHome = row.take / row.fx
  const difference = inHome - take
  const change = difference / period
  const valid = salary.annual > 0
  const same = Math.abs(change) < 0.005
  const currencyChanged = country.currency !== home.currency
  return (
    <section className="offer" aria-label={'Salary ' + number}>
      <div className="entry">
        <div className="line">
          <h3>Salary {number}</h3>
          <div className="offer-tools">
            <button
              onClick={swap}
              disabled={!valid || !annual}
              title="Use this salary as the starting point for all comparisons"
              aria-label={'Make salary ' + number + ' current'}
            >
              <ArrowUpDown size={15} />
              Make current
            </button>
            <button onClick={remove} aria-label={'Remove salary ' + number} title="Remove salary">
              <X size={18} />
            </button>
          </div>
        </div>
        <SalaryFields
          number={number}
          home={country}
          annual={salary.annual}
          period={period}
          focus={focus}
          setAnnual={(annual) => update({ ...salary, annual })}
          pick={() => setPanel('pick')}
        />
        {valid && currencyChanged && (
          <div className="home-equivalent">
            ≈ {money(home, row.converted / period)} {home.currency} gross / {period === 12 ? 'mo' : 'yr'}
          </div>
        )}
      </div>
      <div className="offer-result" aria-live="polite">
        {valid ? (
          <>
            <button
              className="net-label"
              onClick={() => setPanel('details')}
              aria-label={'Salary ' + number + ' tax breakdown'}
            >
              Take-home in {home.currency} <Info size={15} />
            </button>
            <strong>
              {money(home, inHome / period)}
              {row.projected ? '*' : ''} <small>/ {period === 1 ? 'year' : 'month'}</small>
            </strong>
            {take > 0 && (
              <div className={same ? '' : change > 0 ? 'less' : 'more'}>
                {same
                  ? 'Same take-home as your salary'
                  : money(home, Math.abs(change)) +
                    ' ' +
                    (change > 0 ? 'more' : 'less') +
                    ' (' +
                    percent(Math.abs(difference / take) * 100) +
                    ')'}
              </div>
            )}
            <span className="basis">
              <Deductions row={row} period={period} />
              {currencyChanged && (
                <>
                  {money(country, row.take / period)} {country.currency} net ·{' '}
                </>
              )}
              {percent(row.rate)} deducted · {taxYear(country)}
            </span>
          </>
        ) : (
          <span>Enter a gross salary above zero to compare take-home pay.</span>
        )}
      </div>
      {panel === 'pick' && (
        <Picker home={country} selected={[]} adding={false} choose={choose} close={close} />
      )}
      {panel === 'rate' && <RateForm country={country} choose={choose} close={close} />}
      {panel === 'details' && (
        <Detail
          changeRate={choose}
          row={row}
          home={home}
          gross={annual}
          period={period}
          edit={() => setPanel(country.model === 'manual' ? 'rate' : 'pick')}
          close={close}
        />
      )}
    </section>
  )
}

const names = new Intl.DisplayNames(['en'], { type: 'currency' })
export function Converter({
  home,
  annual,
  take,
  period,
  target,
  setTarget,
  rates,
  fx,
}: {
  home: Country
  annual: number
  take: number
  period: number
  target: Currency
  setTarget: (code: Currency) => void
  rates: Rates
  fx: number
}) {
  const dates = [home.currency, target]
    .filter((c) => c !== 'EUR')
    .map((code) => rates[code].date)
    .sort()
  const when = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' }).formatRange(
    new Date(dates[0]),
    new Date(dates.at(-1)!),
  )
  const unit = period === 1 ? 'year' : 'month'
  const format = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: target,
    currencyDisplay: 'code',
  })
  const converted = (value: number) => (annual ? format.format((value * fx) / period) : '—')
  return (
    <section className="converter" aria-label="Current salary conversion">
      <label>
        <span className="label">Convert current salary to</span>
        <select
          className="field"
          aria-label="Convert current salary to"
          value={target}
          onChange={(e) => setTarget(e.target.value as Currency)}
        >
          {currencyCodes
            .filter((code) => code !== home.currency)
            .map((code) => (
              <option key={code} value={code}>
                {code} · {names.of(code)}
              </option>
            ))}
        </select>
      </label>
      <div className="converted-pay" aria-live="polite">
        <div>
          <span className="label">Gross per {unit}</span>
          <strong>{converted(annual)}</strong>
        </div>
        <div>
          <span className="label">Take-home per {unit}</span>
          <strong>{converted(take)}</strong>
        </div>
      </div>
      <p>
        1 {home.currency} = {Number(fx.toPrecision(6))} {target} ·{' '}
        {rates === fallback ? 'Saved rate' : 'Rate'} · {when} · Taxes unchanged
      </p>
    </section>
  )
}
