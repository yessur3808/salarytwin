import { actc, atlas, worldRules } from './world-tax.ts'
import { egyptTaxes } from './egypt.ts'
import { households } from './tax-settings.ts'
import stateModel from './data/state-model.json' with { type: 'json' }
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronRight, ChevronLeft, Check, Copy, ExternalLink, Info, Search, X } from 'lucide-react'
import { cities, regions, regionLabels, coverage } from './regions.ts'
import {
  byId,
  oecdYears,
  taxYear,
  manualCountries,
  groups,
  locations,
  localCountry,
  fullName,
  countryCode,
  type Country,
  type Result,
} from './finance.ts'
import { money, percent } from './format.ts'

import mapUrl from './assets/world.svg?inline'
const flags = import.meta.glob<string>('./assets/flags/*.svg', {
  eager: true,
  query: '?inline',
  import: 'default',
})

export function Flag({ country }: { country: Country }) {
  return <img alt="" className="flag" src={flags['./assets/flags/' + countryCode(country) + '.svg']} />
}

export function World() {
  return (
    <svg className="world" aria-hidden="true" viewBox="0 0 520 212" fill="none">
      <image href={mapUrl} width="520" height="212" />
      <g stroke="#739ffd" strokeWidth="1.45" strokeDasharray="4 4" strokeLinecap="round">
        <path d="M120 65Q174 -11 258 46Q335 -15 406 109Q460 88 476 156" />
        <path d="M120 65Q100 131 181 140Q210 73 258 46" />
      </g>
      {[
        [120, 65],
        [258, 46],
        [406, 109],
        [181, 140],
        [476, 156],
      ].map(([x, y]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <circle r="11" fill="#3777ff" opacity=".13" />
          <circle r="6" fill="#356cf7" stroke="white" strokeWidth="2" />
        </g>
      ))}
      <path
        transform="translate(344 40) rotate(31) scale(.94)"
        d="M15 0Q15 -2.4 10 -2.5L4 -2.5L-4 -13L-7 -13L-3 -2.4L-10 -1.9L-14 -6L-16 -6L-14 0L-16 6L-14 6L-10 1.9L-3 2.4L-7 13L-4 13L4 2.5L10 2.5Q15 2.4 15 0Z"
        fill="#3469f6"
        stroke="#f8faff"
        strokeWidth="3.5"
        paintOrder="stroke"
      />
    </svg>
  )
}

export function Modal({
  title,
  close,
  children,
}: {
  title: ReactNode
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    dialog.querySelector<HTMLElement>('input, select')?.focus()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      aria-labelledby="dialog-title"
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="dialog-body">
        <div className="line dialog-heading">
          <h2 id="dialog-title">{title}</h2>
          <button className="icon-button" onClick={close} aria-label="Close">
            <X size={21} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

const aliases: Record<string, string> = {
  GB: 'UK Britain England Wales Northern Ireland',
  US: 'USA America',
  AE: 'UAE Dubai',
  EG: 'Cairo مصر القاهرة',
  TR: 'Turkey',
  NL: 'Holland',
}
export function RateForm({
  country,
  choose,
  close,
  adding = false,
}: {
  adding?: boolean
  country: Country
  choose: (c: Country) => void
  close: () => void
}) {
  const [rate, setRate] = useState(country.customRate?.toString() ?? '')
  const valid = /^\d{1,2}(\.\d{1,2})?$/.test(rate)
  return (
    <Modal
      title={
        <>
          <Flag country={country} />
          {fullName(country)}
        </>
      }
      close={close}
    >
      {country.id === 'KP' && (
        <p>
          North Korea formally abolished domestic taxes, but workers can still face{' '}
          <Source href="https://apnews.com/article/fbbba05711f10bc7b24dc64a1d28cd15">
            other charges
          </Source>
          . Rules for <Source href="https://nklaw.org/en/laws/292/">foreign workers</Source> differ from
          domestic wages. Use your own payslip to estimate deductions.
        </p>
      )}
      <p>
        Enter the total percentage of gross pay you expect to lose to income tax and employee
        contributions.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (valid) choose({ ...country, customRate: Number(rate) })
        }}
      >
        <label>
          <span className="label">Effective tax rate</span>
          <span className="field">
            <input
              inputMode="decimal"
              value={rate}
              placeholder="e.g. 25"
              onChange={(e) => setRate(e.target.value.replace(',', '.'))}
            />
            %
          </span>
        </label>
        <p>
          For example, if you keep 75% of your pay, enter 25. This rate stays fixed as the salary
          changes.
        </p>
        <button className="primary wide" disabled={!valid}>
          {adding ? 'Add to comparison' : 'Use this rate'}
        </button>
      </form>
    </Modal>
  )
}

const normalized = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
export function matchesLocation(c: Country, query: string) {
  const term = normalized(query.trim())
  return [c.name, c.currency, c.id, c.model, c.region || '', aliases[c.id] || ''].some((v) =>
    normalized(v).includes(term),
  )
}

const allCountries = [...groups, ...manualCountries].sort((a, b) => a.name.localeCompare(b.name, 'en'))

export function Picker({
  home,
  selected,
  adding,
  choose,
  close,
  initial,
  addAll,
}: {
  home: Country
  selected: Country[]
  adding: boolean
  choose: (c: Country) => void
  close: () => void
  initial?: Country
  addAll?: (places: Country[]) => void
}) {
  const [query, setQuery] = useState('')
  const [manual, setManual] = useState<Country | null>(null)
  const [group, setGroup] = useState<Country | undefined>(
    initial && groups.find((c) => c.id === countryCode(initial)),
  )
  const [custom, setCustom] = useState(false)
  const [customSearch, setCustomSearch] = useState(false)
  const [place, setPlace] = useState('')
  const search = useRef<HTMLInputElement>(null)
  const available = (c: Country) => !adding || (c.id !== home.id && !selected.some((s) => s.id === c.id))
  const enter = (c?: Country) => {
    setGroup(c)
    setCustom(false)
    setQuery('')
    search.current?.focus()
  }
  if (manual) return <RateForm country={manual} choose={choose} close={close} />
  function pick(c: Country) {
    if (!group && customSearch) {
      enter(c)
      setCustom(true)
      return
    }
    if (!group && (regions[c.id] || coverage[c.id])) return enter(c)
    if (c.model !== 'manual') choose(c)
    else setManual([home, ...selected].find((item) => item.id === c.id) ?? c)
  }
  const term = normalized(query.trim())
  const matches = (c: Country) => matchesLocation(c, term)
  const grouped = group && regions[group.id]
  const options = group ? locations.filter((c) => countryCode(c) === group.id) : allCountries
  const cityOptions =
    group?.id === 'US' ? options.filter((c) => cities[c.id.slice(3)] && available(c) && matches(c)) : []
  const shown = options
    .filter((c) => !cities[c.id.slice(3)])
    .filter(
      (c) =>
        (customSearch || (!group && (regions[c.id] || coverage[c.id])) || available(c)) && matches(c),
    )
  const direct =
    term && !group && !customSearch
      ? locations.filter(
          (c) =>
            regions[countryCode(c)] &&
            available(c) &&
            (normalized(c.region!).includes(term) ||
              c.id.toLowerCase() === term ||
              c.id.slice(3).toLowerCase() === term ||
              c.id.split('-').at(-1)?.toLowerCase() === term),
        )
      : []
  const title = group
    ? group.name
    : customSearch
      ? 'Choose a country for your local rate'
      : adding
        ? 'Add a location'
        : 'Choose your location'
  const local = group && place.trim() ? localCountry(group, place.trim()) : null
  function list(label: string, items: Country[]) {
    if (!items.length) return null
    return (
      <div>
        <h3>{label}</h3>
        {items.map((c) => {
          const nested = !group && !customSearch && (regions[c.id] || coverage[c.id])
          return (
            <button className="choice" key={c.id} onClick={() => pick(c)}>
              <Flag country={c} />
              <span>{group ? c.region : nested ? c.name : fullName(c)}</span>
              {!nested && home.id === c.id && <Check size={17} />}
              <small>
                {nested ? regionLabels[c.id] || 'Local rates' : grouped ? c.id.slice(3) : c.currency}
                {c.model === 'manual' && !customSearch && ' · Your rate'}
              </small>
              {nested && <ChevronRight size={16} />}
            </button>
          )
        })}
      </div>
    )
  }
  return (
    <Modal title={title} close={close}>
      {(group || customSearch) && (
        <button
          className="back"
          onClick={() => {
            setCustomSearch(false)
            enter()
          }}
        >
          <ChevronLeft size={16} />
          All countries
        </button>
      )}
      {group && (!grouped || custom) ? (
        <>
          <p>
            {custom
              ? 'Enter a place name, then its total effective rate including all taxes and payroll deductions.'
              : 'Choose the reference estimate or enter a total rate for your location.'}
          </p>
          {!custom && available(group) && (
            <div className="choices">{list('Automatic estimate', [group])}</div>
          )}
          {custom ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (local && available(local)) pick(local)
              }}
            >
              <label>
                <span className="label">City or region</span>
                <input
                  autoFocus
                  className="field"
                  maxLength={40}
                  value={place}
                  onChange={(e) => setPlace(e.target.value)}
                />
              </label>
              {local && !available(local) && <p>This location is already included.</p>}
              <button disabled={!local || !available(local)} className="primary wide">
                Continue to tax rate
              </button>
            </form>
          ) : (
            <button className="outline wide" onClick={() => setCustom(true)}>
              Enter a local rate
            </button>
          )}
        </>
      ) : (
        <>
          <label className="search field">
            <Search size={18} />
            <input
              ref={search}
              type="search"
              aria-label="Search locations"
              placeholder={
                group
                  ? 'Search ' + group.name
                  : customSearch
                    ? 'Search countries'
                    : 'Search country, state, city or currency'
              }
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                const first =
                  shown.find((c) => c.id.toLowerCase() === term) ??
                  direct[0] ??
                  shown[0] ??
                  cityOptions[0]
                if (e.key === 'Enter' && first) pick(first)
              }}
            />
          </label>
          {grouped && addAll && !term && shown.length > 1 && (
            <button className="bulk" onClick={() => addAll(shown)}>
              Add all {shown.length} remaining{' '}
              {group.id === 'US'
                ? 'US locations'
                : group.id === 'CA'
                  ? 'Canadian locations'
                  : 'UK nations'}
            </button>
          )}
          {!customSearch && (
            <button
              className="local-rate"
              onClick={() => {
                if (group) setCustom(true)
                else {
                  setCustomSearch(true)
                  search.current?.focus()
                }
              }}
            >
              Enter a local rate
            </button>
          )}
          <div className="choices" key={group?.id}>
            {list('Cities with resident tax', cityOptions)}
            {list('Matching regions', direct)}
            {list(group ? regionLabels[group.id] : 'Countries and territories', shown)}
            {!shown.length && !direct.length && !cityOptions.length && (
              <p className="no-results">
                No matching locations. Try another name
                {adding ? ' or check your existing selections' : ''}.
              </p>
            )}
          </div>
        </>
      )}
    </Modal>
  )
}

export function Share({ url, summary, close }: { url: string; summary: string; close: () => void }) {
  const offline = location.protocol === 'file:' || location.protocol === 'about:'
  const content = offline ? summary : url
  const field = useRef<HTMLTextAreaElement>(null)
  const [status, setStatus] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(content)
      setStatus('Copied')
    } catch {
      field.current?.select()
      setStatus('Select and copy the text above.')
    }
  }
  return (
    <Modal title="Share comparison" close={close}>
      <p>
        {offline
          ? 'Copy a text summary to share. It includes all entered salaries, locations and tax settings.'
          : 'Anyone with this link can see all entered salaries, locations and tax settings. Exchange rates may change when they open it.'}{' '}
        Budgets and exploration views stay private.
      </p>
      <textarea
        className="field url"
        rows={offline ? 8 : 2}
        aria-label={offline ? 'Comparison summary' : 'Comparison link'}
        ref={field}
        readOnly
        value={content}
        onFocus={(e) => e.target.select()}
      />
      <button className="primary wide" onClick={copy}>
        {status === 'Copied' ? (
          <>
            <Check />
            Copied
          </>
        ) : (
          <>
            <Copy />
            {offline ? 'Copy summary' : 'Copy link'}
          </>
        )}
      </button>
      {status && status !== 'Copied' && <p role="status">{status}</p>}
    </Modal>
  )
}

const sources: Partial<Record<Country['model'], string>> = {
  USA: 'https://www.irs.gov/newsroom/working-families-tax-cuts-individuals-and-workers',
  CAN: 'https://www.canada.ca/en/revenue-agency/services/tax/individuals/tax-rates-brackets/current-year.html',
  GBR: 'https://www.gov.uk/guidance/rates-and-thresholds-for-employers-2026-to-2027',
  SGP: 'https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-residency-and-tax-rates/individual-income-tax-rates',
  EGY: 'https://www.alamiria.com/Sec/TashTxt?id=ZCysHHpa8gI%3D',
  HKG: 'https://www.ird.gov.hk/eng/pdf/pam61e.pdf',
  ARE: 'https://u.ae/en/information-and-services/finance-and-investment/taxation/other-taxes',
}
function taxSource(country: Country) {
  if (country.model === 'world') {
    const source = worldRules[country.id].source
    return source === 'actc' ? actc : source
  }
  return (
    sources[country.model] ??
    'https://data-explorer.oecd.org/vis?df[ag]=OECD.CTP.TPS&df[id]=DSD_TAX_WAGES_DECOMP%40DF_TW_DECOMP&df[ds]=dsDisseminateFinalDMZ'
  )
}
function Source({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer">
      {children}
      <ExternalLink size={12} />
    </a>
  )
}
export function Method({ close }: { close: () => void }) {
  return (
    <Modal title="How it works" close={close}>
      <MethodContent />
    </Modal>
  )
}
export function MethodContent() {
  return (
    <div className="method">
      <h3>1. Estimate what you keep</h3>
      <p>
        We can suggest a starting place from your device’s time zone. With your permission, your browser
        also matches your coordinates locally. Check your tax residence, especially near borders or while
        travelling.
      </p>
      <p>
        By default, we use annual gross pay for a single resident employee with no children. Monthly pay
        is annual pay divided by 12. The deduction rate includes employee contributions and any personal
        deductions you enter. Use Tax settings to subtract a fixed monthly amount after taxes from every
        salary in a location. We cap that deduction at the available pay.
      </p>
      <h3>2. Convert your take-home pay</h3>
      <p>
        We use <Source href="https://frankfurter.dev/">Frankfurter reference rates</Source> via the euro.
        The aim is equal cash after tax. Rent, living costs, bank fees and exchange spreads are excluded.
      </p>
      <h3>3. Find the matching gross salary</h3>
      <p>
        We find the lowest gross pay that reaches the converted amount. The percentage difference
        compares gross salaries in your starting currency. A negative value means you would need to earn
        less.
      </p>
      <h3>Comparing offers and converting pay</h3>
      <p>
        Add up to four other salaries. Each salary uses its own location’s taxes. We compare take-home
        pay in your current currency, using the same pay period. Select “Make current” to use another
        salary for the equivalent salaries below.
      </p>
      <p>
        Convert currency shows your current gross and net pay at reference exchange rates. It keeps the
        same tax calculation.
      </p>
      <h3>Data and limitations</h3>
      <p>
        For 35 countries we interpolate the {oecdYears}{' '}
        <Source href="https://data-explorer.oecd.org/vis?df[ag]=OECD.CTP.TPS&df[id]=DSD_TAX_WAGES_DECOMP%40DF_TW_DECOMP&df[ds]=dsDisseminateFinalDMZ">
          OECD Taxing Wages data
        </Source>{' '}
        from{' '}
        <Source href="https://db.nomics.world/OECD/DSD_TAX_WAGES_DECOMP@DF_TW_DECOMP">DBnomics</Source>.
        Regional assumptions follow each OECD example. For one earner we use the matching single or
        married household with zero or two children. For one child we use the same marital status without
        children and flag it. We subtract reported cash benefits and cap take-home at gross pay.
      </p>
      <p>
        Below 50% of the national average wage we hold the first effective rate constant. Above 250% we
        extend the last 10 percentage points’ trend. These projections are less reliable and marked with
        an asterisk.
      </p>
      <h3>Simplified estimates</h3>
      <p>
        For 155 additional countries and territories we use annualised salary brackets and available
        employee contribution rates. Open a location for its source and assumptions. Local taxes, income
        limits, credits and payroll deductions may be incomplete. These estimates use a single employee
        unless a household adjustment is listed.
      </p>
      <p>
        We adapted tax data from <Source href={actc}>AllCountryTaxCalculator</Source> and{' '}
        <Source href={atlas}>TaxAtlas.io</Source> under{' '}
        <Source href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Source>. We converted
        monthly thresholds to annual amounts, adjusted local rules and added household relief where
        available.
      </p>
      <h3>Other tax calculations</h3>
      <p>Separate calculations apply to seven countries and territories for 2026 or 2026/27.</p>
      <ul>
        <li>
          <Source href={sources.USA!}>United States</Source> uses one earner aged 35. We combine federal
          tax with the standard deduction, Social Security, Medicare and{' '}
          <Source href="https://github.com/PolicyEngine/policyengine-us">
            PolicyEngine {stateModel['policyengine-us']}
          </Source>{' '}
          state income and payroll estimates. State entries exclude local taxes unless you enter an extra
          rate on gross pay. These city entries include resident tax for people living and working there
          all year with equal monthly pay.{' '}
          {Object.values(cities).map((c) => (
            <span key={c.name}>
              <Source href={c.source}>{c.name}</Source>{' '}
            </span>
          ))}{' '}
          Refundable credits and itemized deductions are excluded. State estimates interpolate between
          wage samples and extend the last slope above $30 million.
        </li>
        <li>
          US tax settings support single, joint and head of household returns. Joint profiles assume a
          spouse aged 34 with no income. Qualifying children (ages 8 and 10) can reduce federal income
          tax through the nonrefundable portion of the{' '}
          <Source href="https://www.irs.gov/credits-deductions/individuals/child-tax-credit-and-credit-for-other-dependents">
            child tax credit
          </Source>
          . We estimate annual liability, so actual withholding can differ. Canada, the UK, Egypt and the
          UAE use the same estimates for all households.
        </li>
        <li>
          A traditional{' '}
          <Source href="https://www.irs.gov/retirement-plans/plan-participant-employee/401k-resource-guide-plan-participants-401k-plan-overview">
            401(k)
          </Source>{' '}
          contribution reduces federal taxable wages, with a $24,500 annual limit. We estimate state and
          city income tax on reduced wages except in Pennsylvania and Philadelphia. Payroll taxes use
          full wages.
        </li>
        <li>
          <Source href={sources.CAN!}>Canada</Source> includes federal and provincial or territorial
          brackets, basic credits, pension and employment insurance deductions. Québec has separate
          rules. Some lower-income and personal credits are excluded.
        </li>
        <li>
          <Source href={sources.GBR!}>United Kingdom</Source> uses 2026/27 income tax and employee
          National Insurance, with separate{' '}
          <Source href="https://www.gov.uk/scottish-income-tax/2026-to-2027-tax-year">
            Scottish bands
          </Source>{' '}
          for Scotland.
        </li>
        <li>
          <Source href={sources.SGP!}>Singapore</Source> assumes a foreign tax resident under 55 with
          S$1,000 earned income relief and no CPF. Where eligible, we include{' '}
          <Source href="https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-reliefs-rebates-and-deductions/tax-reliefs/spouse-relief-spouse-relief-%28disability%29">
            S$2,000 spouse relief
          </Source>{' '}
          and the full{' '}
          <Source href="https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-reliefs-rebates-and-deductions/tax-reliefs/qualifying-child-relief-%28qcr%29-child-relief-%28disability%29">
            S$4,000 per qualifying child
          </Source>
          .
        </li>
        <li>
          <Source href={sources.EGY!}>Egypt</Source> uses progressive income tax, including the
          withdrawal of lower bands, and an EGP 20,000 annual exemption. The estimate assumes even
          monthly wages, a fully insured employee and standard{' '}
          <Source href="https://taxsummaries.pwc.com/egypt/individual/other-taxes">
            payroll contributions
          </Source>
          . It excludes additional governorate health insurance and special reliefs.
        </li>
        <li>
          <Source href={sources.HKG!}>Hong Kong</Source> includes applicable personal and child
          allowances and regular{' '}
          <Source href="https://www.mpfa.org.hk/en/mpf-system/mandatory-contributions/employees">
            MPF contributions
          </Source>{' '}
          for 2026/27. We assume a non-earning spouse or, for single parents, sole or predominant care
          throughout the year. We include the basic{' '}
          <Source href="https://www.ird.gov.hk/eng/tax/drd.htm">domestic rent deduction</Source> only
          when entered. We exclude newborn supplements. The location lookup uses simplified{' '}
          <Source href="https://data.gov.hk/en-data/dataset/hk-had-json1-hong-kong-administrative-boundaries">
            district boundaries
          </Source>{' '}
          from DATA.GOV.HK, © Government of the Hong Kong SAR, Home Affairs Department.
        </li>
        <li>
          <Source href={sources.ARE!}>United Arab Emirates</Source> assumes a non-GCC expatriate with no
          salary tax or pension deductions.
        </li>
      </ul>
      <p>
        Some places use a reference city, standard rate or regional average. Choose “Enter a local rate”
        to replace the entire estimate with your own effective rate. North Korea requires your own
        effective rate. We apply this fixed percentage to gross pay. These are planning estimates. Your
        actual pay may vary with regional taxes, residency, insurance, pensions and personal deductions.
        Your salary is calculated in this browser.
      </p>
    </div>
  )
}

export function Detail({
  row,
  home,
  gross,
  period,
  remove,
  changeRate,
  edit,
  close,
}: {
  row: Result
  home: Country
  gross: number
  period: number
  remove?: () => void
  changeRate: (country: Country) => void
  edit: () => void
  close: () => void
}) {
  const { dest, required, converted, take, rate, fx } = row
  const [custom, setCustom] = useState(false)
  const original = byId.get(dest.id)
  if (custom)
    return <RateForm country={{ ...dest, model: 'manual' }} choose={changeRate} close={close} />
  const term = period === 1 ? 'year' : 'month'
  const local = (v: number) => money(dest, v / period)
  const diff = converted - gross
  const rule = dest.model === 'world' ? worldRules[dest.id] : undefined
  const egypt = dest.model === 'EGY' ? egyptTaxes(required) : null
  const { parts } = row
  const us = parts && 'fica' in parts ? parts : null
  const jurisdiction = dest.id === 'US-DC' ? 'DC' : 'State'
  const city = dest.model === 'USA' ? cities[dest.id.slice(3)] : undefined
  return (
    <Modal
      title={
        <>
          <Flag country={dest} />
          {fullName(dest)}
        </>
      }
      close={close}
    >
      <p>
        {remove ? (
          <>To match your take-home pay in {fullName(home)}, you’d need to earn</>
        ) : (
          'Your gross salary'
        )}
      </p>
      <div className="big">
        {local(required)}{' '}
        <span>
          {dest.currency} / {term}
        </span>
      </div>
      {period === 12 && (
        <p>
          {money(dest, required)} {dest.currency} gross per year
        </p>
      )}
      {us && row.incomeRate !== undefined && (
        <p className="tax-split">
          {row.payrollOnly
            ? 'Federal and ' +
              (dest.id === 'US-DC' ? 'DC' : 'state') +
              ' income tax are both zero at this salary. Only payroll deductions apply.'
            : 'Income tax ' +
              percent(row.incomeRate) +
              ' · Payroll ' +
              percent((100 * (us.fica + us.payroll)) / required)}
        </p>
      )}
      <dl>
        {remove && (
          <>
            <div>
              <dt>Gross in {home.currency}</dt>
              <dd>{money(home, converted / period)}</dd>
            </div>
            <div>
              <dt>Gross difference</dt>
              <dd>
                {diff < -0.005 ? '−' : diff > 0.005 ? '+' : ''}
                {money(home, Math.abs(diff) / period)}
              </dd>
            </div>
          </>
        )}
        <div>
          <dt>Total deductions ({percent(rate)})</dt>
          <dd>{local(required - take)}</dd>
        </div>
        {parts && (
          <>
            <div>
              <dt>Federal income tax</dt>
              <dd>{local(parts.income)}</dd>
            </div>
            <div>
              <dt>
                {dest.model === 'USA' ? jurisdiction + ' income tax' : 'Provincial or territorial tax'}
              </dt>
              <dd>{local(parts.regional)}</dd>
            </div>
            {city && us && (
              <div>
                <dt>Resident city tax</dt>
                <dd>{local(us.city)}</dd>
              </div>
            )}
            {us && us.local > 0 && (
              <div>
                <dt>Extra local tax</dt>
                <dd>{local(us.local)}</dd>
              </div>
            )}
            {us && us.contribution > 0 && (
              <div>
                <dt>Traditional 401(k)</dt>
                <dd>{local(us.contribution)}</dd>
              </div>
            )}
            {us && (
              <div>
                <dt>Social Security &amp; Medicare</dt>
                <dd>{local(us.fica)}</dd>
              </div>
            )}
            <div>
              <dt>
                {dest.id === 'US-CA'
                  ? 'California disability insurance'
                  : dest.model === 'USA'
                    ? jurisdiction + ' payroll deductions'
                    : 'Payroll deductions'}
              </dt>
              <dd>{local(parts.payroll)}</dd>
            </div>
          </>
        )}
        {egypt && (
          <>
            <div>
              <dt>Income tax</dt>
              <dd>{local(egypt.income)}</dd>
            </div>
            <div>
              <dt>Social insurance</dt>
              <dd>{local(egypt.insurance)}</dd>
            </div>
            <div>
              <dt>Martyrs Fund</dt>
              <dd>{local(egypt.fund)}</dd>
            </div>
          </>
        )}
        {row.hk && (
          <>
            <div>
              <dt>Salaries tax</dt>
              <dd>{local(row.hk.liability)}</dd>
            </div>
            <div>
              <dt>Employee MPF</dt>
              <dd>{local(row.hk.mpf)}</dd>
            </div>
          </>
        )}
        {row.world && (
          <>
            <div>
              <dt>Income tax and levies</dt>
              <dd>{local(row.world.income)}</dd>
            </div>
            {rule?.payroll.length ? (
              <div>
                <dt>Employee contributions</dt>
                <dd>{local(row.world.payroll)}</dd>
              </div>
            ) : null}
          </>
        )}
        {!parts && !egypt && !row.hk && !row.world && row.monthly > 0 && (
          <div>
            <dt>Taxes and contributions</dt>
            <dd>{local(Math.max(0, required - take - row.extra))}</dd>
          </div>
        )}
        {row.monthly > 0 && (
          <div>
            <dt>After-tax deductions</dt>
            <dd>{local(row.extra)}</dd>
          </div>
        )}
        <div>
          <dt>Take-home per {term}</dt>
          <dd>{local(take)}</dd>
        </div>
        {dest.currency !== home.currency && (
          <div>
            <dt>Take-home in {home.currency}</dt>
            <dd>{money(home, take / fx / period)}</dd>
          </div>
        )}
      </dl>
      {us && (
        <p>
          {households[row.household]} · One earner · {money(dest, us.deduction)} annual standard
          deduction.
          {us.credit > 0 &&
            ' Federal tax already includes a ' + money(dest, us.credit) + ' annual child tax credit.'}
        </p>
      )}
      {rule && row.world && (
        <>
          <p>
            {rule.note} {rule.payroll.length === 0 && 'No employee contributions are included. '}Local
            taxes, caps and individual reliefs may differ.
          </p>
          {row.world.family > 0 && (
            <p>Estimated annual household allowance of {money(dest, row.world.family)}.</p>
          )}
          <details>
            <summary>Annual tax brackets · {dest.currency}</summary>
            <p>
              Estimated taxable pay of {money(dest, row.world.taxable)} before credits. Each rate applies
              only to the amount in its band.
            </p>
            <dl>
              {rule.income.map(([start, rate]) => (
                <div key={start}>
                  <dt>Over {money(dest, start)}</dt>
                  <dd>{rate}%</dd>
                </div>
              ))}
            </dl>
          </details>
        </>
      )}
      {row.familyNote && <p>{row.familyNote}</p>}
      {row.hk && (
        <p>
          {row.hk.standard
            ? 'The standard rate gives a lower tax bill. Personal allowances do not apply to that calculation.'
            : 'Progressive rates with ' + money(dest, row.hk.allowance) + ' in annual allowances.'}
          {row.hk.rent > 0 &&
            ' Qualifying rent reduces annual taxable income by up to ' +
              money(dest, row.hk.rent) +
              '. Take-home is before rent.'}
        </p>
      )}
      {row.sgRelief > 0 && <p>Annual tax relief of up to {money(dest, row.sgRelief)}.</p>}
      {row.extra < row.monthly * 12 - 0.001 && <p>After-tax deductions are capped at available pay.</p>}
      {dest.currency !== home.currency && (
        <p>
          1 {home.currency} = {Number(fx.toPrecision(6))} {dest.currency}
        </p>
      )}
      {row.projected && (
        <p>* This salary is outside the OECD wage range. The projected figure is less reliable.</p>
      )}
      <p>
        {dest.model !== 'manual' && 'Tax year '}
        {taxYear(dest)}
        {dest.model !== 'manual' && (
          <>
            {' '}
            ·{' '}
            <Source href={taxSource(dest)}>
              {rule?.source === 'actc' ? 'AllCountryTaxCalculator' : 'Tax source'}
            </Source>
            {rule?.supplement && (
              <>
                {' '}
                · <Source href={rule.supplement}>Contributions</Source>
              </>
            )}
            {rule?.atlas && (
              <>
                {' '}
                · <Source href={'https://taxatlas.io/country/' + rule.atlas}>TaxAtlas.io</Source>
              </>
            )}
            {rule?.family && rule.family.source !== rule.source && (
              <>
                {' '}
                · <Source href={rule.family.source}>Household relief</Source>
              </>
            )}
          </>
        )}
        {city && (
          <>
            {' '}
            · <Source href={city.source}>Resident tax rules</Source> · Before city credits and refunds
          </>
        )}
      </p>
      {egypt && (
        <p>
          Assumes standard insured employment with even monthly pay. Excludes additional governorate
          health contributions and special reliefs.
        </p>
      )}
      {us && !city && !us.local && (
        <p>Excludes additional city and county taxes and refundable credits.</p>
      )}
      {dest.model !== 'manual' && regions[countryCode(dest)] && (
        <button className="primary wide" onClick={edit}>
          Change {dest.model === 'USA' ? 'state or city' : regionLabels[countryCode(dest)].toLowerCase()}
        </button>
      )}
      {rule && (
        <button className="outline wide" onClick={() => setCustom(true)}>
          Use my own tax rate
        </button>
      )}
      {dest.model === 'manual' && original?.model === 'world' && (
        <button className="outline wide" onClick={() => changeRate(original)}>
          Restore automatic estimate
        </button>
      )}
      {dest.model === 'manual' && (
        <button
          className="primary wide"
          onClick={original?.model === 'world' ? () => setCustom(true) : edit}
        >
          Edit your {percent(rate)} tax rate
        </button>
      )}
      {remove && (
        <button className="outline wide" onClick={remove}>
          <X />
          Remove from comparison
        </button>
      )}
    </Modal>
  )
}

export function Note({ children }: { children: ReactNode }) {
  return (
    <span className="note">
      <Info size={15} />
      {children}
    </span>
  )
}
