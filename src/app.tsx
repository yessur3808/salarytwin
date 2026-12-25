import { Explore } from './explorer.tsx'
import site from '../site.json'
import { SettingsForm } from './settings-form.tsx'
import { families, households, readSettings, writeSettings } from './tax-settings.ts'
import { Guide } from './guide.tsx'
import { pages } from './pages.ts'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowDownRight,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronRight,
  ArrowLeftRight,
  CircleHelp,
  Globe2,
  Info,
  Plus,
  Share2,
  SlidersHorizontal,
  Sun,
  Moon,
  Monitor,
} from 'lucide-react'
import {
  byId,
  compare,
  countryCode,
  familyLimits,
  fullName,
  taxYear,
  needsReview,
  encodeCountry,
  decodeCountry,
  fallback,
  currencyCodes,
  currencyRate,
  evaluateSalary,
  maxSalaries,
  readOffers,
  type Salary,
  type Country,
  type Result,
} from './finance.ts'
import { Detail, Flag, Method, Note, Picker, RateForm, Share, World } from './components.tsx'
import { Place, SalaryFields, Offer, Converter, Deductions } from './salaries.tsx'
import { useCurrentLocation } from './use-location.ts'
import { useRates } from './rates.ts'
import { money, percent, salaryText } from './format.ts'

type Order = 'country' | 'gross' | 'tax' | 'difference'
type Panel = 'home' | 'add' | 'breakdown' | 'help' | 'share' | 'settings' | Result | null

const themes = { system: Monitor, light: Sun, dark: Moon }
const usTaxNote = 'US estimates include federal and state income taxes plus employee payroll deductions.'
type Theme = keyof typeof themes
function ThemePicker() {
  const [theme, setTheme] = useState<Theme>('system')
  const apply = (next: Theme) => {
    document.documentElement.dataset.theme = next
    setTheme(next)
  }
  useEffect(() => {
    const parse = (v?: string | null) => (v === 'light' || v === 'dark' ? v : 'system')
    apply(parse(document.documentElement.dataset.theme))
    const sync = (event: StorageEvent) => {
      if (event.key === 'salarytwin.theme' || event.key === null) apply(parse(event.newValue))
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  return (
    <div className="toggle themes" role="group" aria-label="Appearance">
      {(Object.keys(themes) as Theme[]).map((key) => {
        const Icon = themes[key]
        const label = key === 'system' ? 'System default' : key === 'light' ? 'Light mode' : 'Dark mode'
        return (
          <button
            key={key}
            aria-label={label}
            title={label}
            aria-pressed={theme === key}
            onClick={() => {
              apply(key)
              try {
                localStorage.setItem('salarytwin.theme', key)
              } catch {
                /* Storage can be blocked. */
              }
            }}
          >
            <Icon size={17} />
          </button>
        )
      })}
    </div>
  )
}

type CurrencyDisplay = 'both' | 'local' | 'home'

function DisplayCurrency({
  home,
  display,
  setDisplay,
}: {
  home: Country
  display: CurrencyDisplay
  setDisplay: (v: CurrencyDisplay) => void
}) {
  const labels = { both: 'Both currencies', local: 'Local currency', home: 'All in ' + home.currency }
  const [open, setOpen] = useState(false)
  const container = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: PointerEvent) => {
      if (!container.current?.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('pointerdown', close)
    return () => window.removeEventListener('pointerdown', close)
  }, [open])
  return (
    <div
      className="currency"
      ref={container}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false)
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false)
      }}
    >
      <button className="outline" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Globe2 />
        {labels[display]}
        <ChevronDown />
      </button>
      {open && (
        <div className="menu">
          {(['both', 'local', 'home'] as const).map((v) => (
            <button
              key={v}
              aria-pressed={display === v}
              onClick={() => {
                setDisplay(v)
                setOpen(false)
              }}
            >
              {labels[v]}
              {display === v && <Check size={16} />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function Difference({ n }: { n: number }) {
  const same = Math.abs(n) < 0.05
  return (
    <span className={'difference ' + (same ? 'even' : n < 0 ? 'less' : 'more')}>
      {!same && (n < 0 ? <ArrowDownRight /> : <ArrowUpRight />)}
      {same ? '' : n < 0 ? '−' : '+'}
      {percent(same ? 0 : Math.abs(n))}
    </span>
  )
}

export function App({ url }: { url: URL }) {
  const offline = url.protocol === 'file:'
  const base = import.meta.env.BASE_URL
  const page = pages.find((p) => url.pathname === base + p.slug) ?? pages[0]
  const params = new URLSearchParams(url.hash.slice(1))
  const initialHome = decodeCountry(params.get('from') || '') || byId.get(page.from)!
  const initialDestinations = [...new Set((params.get('to') ?? page.to.join(',')).split(','))]
    .map(decodeCountry)
    .filter(
      (c, i, list): c is Country =>
        !!c && c.id !== initialHome.id && list.findIndex((o) => o?.id === c.id) === i,
    )
  const legacyRegions = [params.get('from'), ...(params.get('to') ?? '').split(',')].filter(
    (id) => id === 'US' || id === 'CA' || id === 'GB',
  )
  const input = Number(params.get('gross'))
  const initialGross = input > 0 && input < 12e12 ? input : page.gross
  const initialPeriod = params.get('period') === 'month' ? 12 : 1

  const [home, setHome] = useState(initialHome)
  const [detectedRate, setDetectedRate] = useState<Country | null>(null)
  const location = useCurrentLocation(
    !url.hash,
    page.slug ? countryCode(initialHome) : undefined,
    (country) => {
      if (country.model === 'manual') {
        setDetectedRate(country)
        return
      }
      changeHome(country, true)
    },
  )
  const [selected, setSelected] = useState(initialDestinations)
  // Localize only the untouched example. Edited pay and shared links always
  // keep the annual amount, even if the user changes countries afterwards.
  const [pay, setPay] = useState(
    page.slug || params.has('gross') || params.has('period') || params.has('offer')
      ? { annual: initialGross, period: initialPeriod }
      : null,
  )
  const period = pay?.period ?? (home.id === 'HK' ? 12 : 1)
  const annual = pay?.annual ?? page.gross * period
  const setAnnual = (amount: number) => setPay({ annual: amount, period })
  const [offers, setOffers] = useState(() =>
    readOffers(params).map((offer, id) => ({ ...offer, id, added: false })),
  )
  const [settings, setSettings] = useState(() =>
    readSettings(params, [initialHome, ...initialDestinations, ...offers.map((o) => o.country)]),
  )
  const nextId = useRef(offers.length)
  const [conversion, setTarget] = useState(() =>
    currencyCodes.find((code) => code === params.get('convert') && code !== home.currency),
  )
  const defaultCurrency = home.currency === 'USD' ? 'EUR' : 'USD'
  const [display, setDisplay] = useState<CurrencyDisplay>(() => {
    const mode = params.get('display')
    return mode === 'home' || mode === 'local' ? mode : 'both'
  })
  const [edit, setEdit] = useState<Country | null>(null)
  const [panel, setPanel] = useState<Panel>(null)
  const [sorting, setSorting] = useState(false)
  const [order, setOrder] = useState<{ key: Order; dir: number } | null>(null)
  const rates = useRates()
  const close = () => setPanel(null)
  const current = evaluateSalary(home, annual, { country: home, annual }, rates, settings)
  const { take, projected } = current
  const valid = annual > 0
  const unit = period === 1 ? 'year' : 'month'
  const rows = take > 0 ? selected.map((dest) => compare(home, annual, dest, rates, settings)) : []
  const comparisons = offers.map((offer) => evaluateSalary(home, annual, offer, rates, settings))
  const places = [
    ...new Map(
      [home, ...offers.map((o) => o.country), ...selected].map((c) => [encodeCountry(c), c]),
    ).values(),
  ]
  const hasUS = places.some((c) => c.model === 'USA')
  // Offers with different manual rates can still share one location's deductions.
  const settingsPlaces = [...new Map(places.map((c) => [c.id, c])).values()]
  const adjusted = settingsPlaces.filter(
    (c) =>
      settings.byPlace[c.id]?.monthly || settings.byPlace[c.id]?.local || settings.byPlace[c.id]?.rent,
  )
  const usProfile = hasUS && (settings.household !== 'single' || settings.retirement > 0)
  const family = settings.family ?? 'single'
  const personal = adjusted.length > 0 || usProfile || family !== 'single'
  const assumptions = [
    (!hasUS || settings.household === family || settingsPlaces.some((c) => c.model !== 'USA')) &&
      families[family],
    hasUS && settings.household !== family && 'US · ' + households[settings.household],
    hasUS && settings.retirement > 0 && settings.retirement + '% 401(k)',
  ]
    .filter(Boolean)
    .join(' · ')
  const limits = familyLimits(settingsPlaces, settings)
  const allCurrencies = places.map((c) => c.currency)
  if (conversion) allCurrencies.push(conversion)
  const usesFx = allCurrencies.some((code) => code !== home.currency)
  const dated = !usesFx
    ? []
    : [
        ...new Set(
          allCurrencies
            .map((code) => (code === 'EUR' ? null : rates[code].date))
            .filter((s): s is string => !!s),
        ),
      ].sort()
  const date = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
  const dates = dated.length ? date.formatRange(new Date(dated[0]), new Date(dated.at(-1)!)) : ''
  const link = new URL(url.href)
  const shared = new URLSearchParams({
    from: encodeCountry(home),
    gross: String(annual),
    period: unit,
    to: selected.map(encodeCountry).join(','),
    display,
  })
  for (const offer of offers) shared.append('offer', offer.annual + ',' + encodeCountry(offer.country))
  if (conversion) shared.set('convert', conversion)
  writeSettings(shared, settings, settingsPlaces)
  link.hash = shared.toString()
  if (order) {
    const { key, dir } = order
    rows.sort(
      (a, b) =>
        dir *
        (key === 'country'
          ? fullName(a.dest).localeCompare(fullName(b.dest))
          : key === 'tax'
            ? a.rate - b.rate
            : key === 'gross'
              ? a.converted - b.converted
              : a.difference - b.difference),
    )
  }
  function sortButton(key: Order, label: string) {
    const dir = order?.key === key ? order.dir : 0
    const Icon = dir === 1 ? ArrowUp : dir === -1 ? ArrowDown : ArrowUpDown
    return (
      <button
        onClick={() => setOrder(dir === -1 ? null : { key, dir: dir === 1 ? -1 : 1 })}
        title={'Sort by ' + label + (key === 'gross' ? ' in ' + home.currency : '')}
        aria-label={label + (dir === 1 ? ', ascending' : dir === -1 ? ', descending' : '')}
      >
        {label}
        <Icon size={14} />
      </button>
    )
  }
  function changeHome(c: Country, detected = false) {
    if (!detected) location.reset()
    // Both the time-zone suggestion and a later position start from the page preset.
    setSelected(selected.map((dest) => (dest.id === c.id ? home : dest)))
    if (c.currency === conversion) setTarget(home.currency)
    setHome(c)
  }
  function choose(c: Country) {
    if (panel === 'home') {
      changeHome(c)
    } else {
      setSelected([c, ...selected])
      setOrder(null)
    }
    close()
  }
  const add = () => setPanel('add')
  const shortName = home.id[2] === '-' ? home.id.split('-').at(-1) : countryCode(home)
  const [today, setToday] = useState('')
  useEffect(() => {
    const tick = () => setToday(new Date().toISOString().slice(0, 10))
    tick()
    const timer = setInterval(tick, 3600000)
    return () => clearInterval(timer)
  }, [])
  const staleTax = places.filter((c) => needsReview(c, today))
  const staleFx = today && dated.length > 0 && Date.parse(today) - Date.parse(dated[0]) > 7 * 86400000
  const simplified = places.some((c) => c.model === 'world')
  const custom = places.filter((c) => c.model === 'manual')
  const conversionRate = conversion ? currencyRate(home.currency, conversion, rates) : 1
  const summary = [
    site.name +
      ' · ' +
      fullName(home) +
      ' · ' +
      money(home, annual / period) +
      ' ' +
      home.currency +
      ' gross per ' +
      unit,
    conversion &&
      'Current salary in ' +
        conversion +
        ' · ' +
        salaryText((annual * conversionRate) / period) +
        ' gross · ' +
        salaryText((take * conversionRate) / period) +
        ' take-home',
    ...comparisons.map(
      (offer, i) =>
        'Salary ' +
        (i + 2) +
        ' · ' +
        fullName(offer.dest) +
        ' · ' +
        money(offer.dest, offer.required / period) +
        ' ' +
        offer.dest.currency +
        ' gross · ' +
        money(offer.dest, offer.take / period) +
        ' ' +
        offer.dest.currency +
        ' take-home (' +
        money(home, offer.take / offer.fx / period) +
        ' ' +
        home.currency +
        ')' +
        (offer.projected ? '*' : ''),
    ),
    'Gross salaries matching ' +
      money(home, take / period) +
      ' ' +
      home.currency +
      ' take-home per ' +
      unit,
    ...rows.map(
      (r) =>
        fullName(r.dest) +
        ' — ' +
        money(r.dest, r.required / period) +
        ' ' +
        r.dest.currency +
        (r.projected ? '*' : '') +
        (r.dest.currency !== home.currency
          ? ' (≈ ' + money(home, r.converted / period) + ' ' + home.currency + ')'
          : ''),
    ),
    assumptions + ' · One earner' + (limits ? '. ' + limits : ''),
    ...adjusted.map((c) => {
      const { local, monthly, rent } = settings.byPlace[c.id]
      return [
        fullName(c),
        local && local + '% additional local tax',
        rent && rent + ' HKD qualifying monthly rent',
        monthly && monthly + ' ' + c.currency + ' monthly after-tax deductions',
      ]
        .filter(Boolean)
        .join(' · ')
    }),
    'Excludes cost of living. Tax basis: ' +
      places.map((c) => fullName(c) + ' (' + taxYear(c) + ')').join(', '),
    ...custom.map((c) => fullName(c) + ' uses a custom ' + c.customRate + '% effective tax rate.'),
    hasUS && usTaxNote,
    dates && 'Exchange rates ' + dates,
    (projected || comparisons.some((o) => o.projected) || rows.some((r) => r.projected)) &&
      'Includes projections outside the OECD salary range.',
  ]
    .filter(Boolean)
    .join('\n')
  return (
    <>
      <header>
        <div className="wrap line">
          <a className="brand" href={offline ? '#' : base} aria-label={site.name + ' home'}>
            <img
              src={
                offline
                  ? document.querySelector<HTMLLinkElement>('link[rel=icon]')!.href
                  : base + 'globe.svg'
              }
              width="38"
              height="38"
              alt=""
            />
            {site.name}
          </a>
          <nav>
            <ThemePicker />
            <button className="help" aria-label="How it works" onClick={() => setPanel('help')}>
              <CircleHelp />
              <span>How it works</span>
            </button>
            <button
              aria-label="Share comparison"
              className="outline share"
              disabled={!take || offers.some((o) => !o.annual)}
              onClick={() => setPanel('share')}
            >
              <Share2 />
              <span>Share</span>
            </button>
          </nav>
        </div>
      </header>
      <main className="wrap">
        {legacyRegions.length > 0 && (
          <p className="warning">
            This link predates regional estimates. Check the example regions before using the results.
          </p>
        )}
        <section className="intro">
          <World />
          <div>
            <h1>{page.heading}</h1>
            <p>{page.intro}</p>
          </div>
        </section>
        <section className="card calculator">
          <div className="entry">
            <div className="line">
              <h2>{offers.length ? 'Current salary' : 'Your salary'}</h2>
              <div className="toggle" role="group" aria-label="Pay period">
                {[1, 12].map((p) => (
                  <button
                    key={p}
                    aria-pressed={period === p}
                    onClick={() => setPay({ annual, period: p })}
                  >
                    {p === 1 ? 'Yearly' : 'Monthly'}
                  </button>
                ))}
              </div>
            </div>
            <SalaryFields
              {...{ home, annual, period, setAnnual, location }}
              pick={() => setPanel('home')}
            />
            <div className="pay-context">
              <button className="settings-open" onClick={() => setPanel('settings')}>
                <SlidersHorizontal size={15} /> Tax settings{personal && ' · Adjusted'}
              </button>
              {valid && (
                <span>
                  {home.currency} {salaryText(period === 12 ? annual : annual / 12)} /{' '}
                  {period === 12 ? 'year' : 'month'}
                </span>
              )}
            </div>
            {period === 1 && valid && annual < 1e12 && rows.some((row) => row.payrollOnly) && (
              <p className="location-note">
                Entered monthly pay?{' '}
                <button onClick={() => setPay({ annual: annual * 12, period: 12 })}>
                  Use {home.currency} {salaryText(annual)} per month
                </button>
              </p>
            )}
            {(usProfile || family !== 'single') && (
              <p className="profile-note">
                {assumptions}
                {limits && <span>{limits}</span>}
              </p>
            )}
            {location.alternative && (
              <p className="location-note">
                Your time zone suggests {location.alternative.name}.{' '}
                <button type="button" onClick={() => changeHome(location.alternative!)}>
                  Use {location.alternative.name}
                </button>
              </p>
            )}
            {location.message && (
              <p role="status" className="location-note">
                {location.message}
              </p>
            )}
          </div>
          <div className="summary">
            <div>
              <button
                className="net-label"
                disabled={!valid}
                title="View your tax breakdown"
                onClick={() => setPanel('breakdown')}
              >
                {home.model === 'manual'
                  ? 'Custom tax · ' + home.customRate + '%'
                  : 'Estimated take-home'}{' '}
                <Info size={16} />
              </button>
              <div className={'big' + (take / period >= 1e8 ? ' long' : '')} aria-live="polite">
                {valid ? money(home, take / period) : '—'}
                {projected && '*'} <span>/ {unit}</span>
              </div>
              <div className="deductions">
                {valid ? (
                  <>
                    {money(home, (annual - take) / period)} deducted · {percent(current.rate)} of gross
                  </>
                ) : (
                  'Enter a gross salary above zero.'
                )}
              </div>
              <div className="basis">
                <Deductions row={current} period={period} />
                {home.model !== 'manual' && 'Tax year '}
                {taxYear(home)}
                {current.hk && current.hk.rent > 0 && ' · Includes rent tax relief'}
                {home.model === 'USA' &&
                  (settings.byPlace[home.id]?.local
                    ? ' · Includes added local tax'
                    : home.id.split('-').length === 3
                      ? ' · Includes city tax'
                      : ' · Excludes city and county taxes')}
              </div>
            </div>
          </div>

          {offers.map((offer, i) => {
            const update = (value: Salary) =>
              setOffers(offers.map((item) => (item === offer ? { ...item, ...value } : item)))
            return (
              <Offer
                key={offer.id}
                number={i + 2}
                salary={offer}
                row={comparisons[i]}
                {...{ home, take, period, annual, update }}
                focus={offer.added}
                remove={() => setOffers(offers.filter((item) => item !== offer))}
                swap={() => {
                  update({ country: home, annual })
                  changeHome(offer.country)
                  setAnnual(offer.annual)
                }}
              />
            )
          })}
          <div className="salary-actions">
            <button
              disabled={offers.length >= maxSalaries - 1}
              onClick={() => {
                const id = nextId.current++
                setPay({ annual, period })
                setOffers([...offers, { id, country: home, annual: 0, added: true }])
              }}
            >
              <Plus size={17} />
              Add salary{' '}
              {offers.length > 0 && (
                <small>
                  {offers.length + 1}/{maxSalaries}
                </small>
              )}
            </button>
            <button
              aria-expanded={!!conversion}
              onClick={() => setTarget(conversion ? undefined : defaultCurrency)}
            >
              <ArrowLeftRight size={16} />
              {conversion ? 'Hide conversion' : 'Convert currency'}
            </button>
          </div>
          {conversion && (
            <Converter
              {...{ home, annual, take, period, rates }}
              fx={conversionRate}
              target={conversion}
              setTarget={setTarget}
            />
          )}
        </section>
        <Explore
          {...{ home, annual, period, rates, settings, selected, today }}
          take={take}
          add={choose}
        >
          <section aria-label="Salary comparison">
            <div className="line toolbar">
              <h2>
                Equivalent salaries{' '}
                {valid && !!rows.length && (
                  <button
                    aria-label="Sort results"
                    className="sort-mobile"
                    aria-expanded={sorting}
                    onClick={() => setSorting(!sorting)}
                  >
                    <ArrowUpDown size={15} />
                    Sort
                  </button>
                )}
              </h2>
              <div className="actions">
                {rows.some(({ dest }) => dest.currency !== home.currency) && (
                  <DisplayCurrency {...{ home, display, setDisplay }} />
                )}
                <button className="primary" onClick={add}>
                  <Plus />
                  Add location
                </button>
              </div>
            </div>
            {valid && rows.some(({ dest }) => dest.model === 'USA') && (
              <p className="tax-note">{usTaxNote} Select a location for the breakdown.</p>
            )}
            <div className="card results">
              {valid && rows.length ? (
                <>
                  <div className={'row head' + (sorting ? ' open' : '')}>
                    <div>{sortButton('country', 'Location')}</div>
                    <div>{sortButton('gross', 'Gross salary needed')}</div>

                    <div>{sortButton('tax', 'Deductions')}</div>
                    <div>{sortButton('difference', 'vs. ' + shortName)}</div>
                    <div />
                  </div>
                  {rows.map((row) => {
                    const { dest, required, converted, rate, difference } = row
                    const shown = display === 'home' ? home : dest
                    const gross = display === 'home' ? converted : required
                    const term = period === 12 ? 'mo' : 'yr'
                    return (
                      <button key={dest.id} className="row result" onClick={() => setPanel(row)}>
                        <span className="name">
                          <Flag country={dest} />
                          <Place country={dest} />
                        </span>
                        <span className="required">
                          <strong>
                            {money(shown, gross / period)}
                            {row.projected ? '*' : dest.model === 'world' ? '†' : ''}
                          </strong>
                          <small>
                            {shown.currency} / {term}
                          </small>
                          {display === 'both' && dest.currency !== home.currency && (
                            <span className="home-equivalent">
                              ≈ {money(home, converted / period)} {home.currency} / {term}
                            </span>
                          )}
                        </span>
                        <span className="tax">
                          <span className="mobile-label">Deducted </span>
                          {percent(rate)}
                          {row.incomeRate !== undefined && (
                            <small>
                              {row.payrollOnly
                                ? 'Payroll only'
                                : percent(row.incomeRate) + ' income tax'}
                            </small>
                          )}
                        </span>
                        <span className="delta">
                          <span className="vs">vs. {shortName}</span>
                          <Difference n={difference} />
                        </span>
                        <ChevronRight className="chevron" size={18} />
                      </button>
                    )
                  })}
                </>
              ) : (
                <div className="empty">
                  {!valid ? (
                    'Enter a positive gross salary to compare take-home pay.'
                  ) : !take ? (
                    'Your deductions use all available pay. Reduce them in Tax settings to compare salaries.'
                  ) : (
                    <button className="help" onClick={add}>
                      <Plus />
                      Add a location to start comparing
                    </button>
                  )}
                </div>
              )}
            </div>
            {(projected ||
              comparisons.some((o) => o.projected) ||
              rows.some((row) => row.projected)) && (
              <p className="warning">
                * Projected beyond the OECD salary range. These estimates are less reliable.
              </p>
            )}
            {simplified && (
              <p className="warning">
                † Simplified estimates may omit local taxes, contribution limits or personal reliefs.
                Select a location to check its rules.
              </p>
            )}
            {custom.length > 0 && (
              <p className="warning">
                Custom tax rates apply to {custom.map(fullName).join(', ')}. They stay fixed as pay
                changes.
              </p>
            )}
            {staleTax.length > 0 && (
              <p className="warning">
                Earlier tax year for {staleTax.map(fullName).join(', ')}. Check current rules before
                relying on these estimates.
              </p>
            )}
          </section>
        </Explore>
        {staleFx && <p className="warning">Some exchange rates are more than a week old.</p>}
        <footer>
          <button onClick={() => setPanel('help')}>
            <Note>{personal ? 'Assumptions and tax sources' : 'Single, no children · Tax sources'}</Note>
          </button>
          {dates && (
            <span>
              {rates === fallback ? 'Saved exchange rates' : 'Exchange rates'} · {dates}
            </span>
          )}
        </footer>
        {!offline && <Guide page={page} base={base} />}
      </main>
      {detectedRate && (
        <RateForm
          country={detectedRate}
          close={() => {
            setDetectedRate(null)
            location.reset()
          }}
          choose={(c) => {
            changeHome(c, true)
            setDetectedRate(null)
          }}
        />
      )}
      {(panel === 'home' || panel === 'add') && (
        <Picker
          {...{ home, selected, choose, close }}
          adding={panel === 'add'}
          addAll={
            panel === 'add'
              ? (more) => {
                  setSelected([...more, ...selected])
                  setOrder(null)
                  close()
                }
              : undefined
          }
        />
      )}
      {panel === 'breakdown' && (
        <Detail
          home={home}
          period={period}
          gross={annual}
          close={close}
          row={current}
          changeRate={(c) => {
            setHome(c)
            close()
          }}
          edit={() => setPanel('home')}
        />
      )}
      {panel === 'settings' && (
        <SettingsForm
          settings={settings}
          places={settingsPlaces}
          apply={(value) => {
            setSettings(value)
            close()
          }}
          close={close}
        />
      )}
      {panel === 'help' && <Method close={close} />}
      {panel === 'share' && <Share summary={summary} url={link.href} close={close} />}
      {edit && edit.model !== 'manual' && (
        <Picker
          initial={edit}
          home={home}
          selected={selected.filter((s) => s.id !== edit.id)}
          adding={true}
          close={() => setEdit(null)}
          choose={(c) => {
            setSelected(selected.map((s) => (s.id === edit.id ? c : s)))
            setEdit(null)
          }}
        />
      )}
      {edit && edit.model === 'manual' && (
        <RateForm
          country={edit}
          close={() => setEdit(null)}
          choose={(c) => {
            setSelected(selected.map((s) => (s.id === c.id ? c : s)))
            setEdit(null)
          }}
        />
      )}
      {panel && typeof panel === 'object' && (
        <Detail
          row={panel}
          changeRate={(c) => {
            setSelected(selected.map((item) => (item.id === c.id ? c : item)))
            close()
          }}
          {...{ home, period, close }}
          gross={annual}
          edit={() => {
            setEdit(panel.dest)
            close()
          }}
          remove={() => {
            setSelected(selected.filter((c) => c !== panel.dest))
            close()
          }}
        />
      )}
    </>
  )
}
