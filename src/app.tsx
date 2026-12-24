import site from '../site.json'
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
  CircleHelp,
  Globe2,
  Info,
  Plus,
  Share2,
  Wallet,
} from 'lucide-react'
import {
  byId,
  compare,
  countryCode,
  fullName,
  regionalTaxes,
  encodeCountry,
  decodeCountry,
  fallback,
  net,
  outside,
  type Country,
  type Result,
} from './finance.ts'
import { Detail, Flag, Method, Note, Picker, RateForm, Ring, Share, World } from './components.tsx'
import { coverage } from './regions.ts'
import { useRates } from './rates.ts'
import { money, normalize, percent, salaryText } from './format.ts'

type Order = 'country' | 'gross' | 'tax' | 'difference'
type Panel = 'home' | 'add' | 'help' | 'share' | Result | null

function DisplayCurrency({
  home,
  local,
  setLocal,
}: {
  home: Country
  local: boolean
  setLocal: (v: boolean) => void
}) {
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
        {local ? 'Local currency' : home.currency}
        <ChevronDown />
      </button>
      {open && (
        <div className="menu">
          {[true, false].map((v) => (
            <button
              key={String(v)}
              onClick={() => {
                setLocal(v)
                setOpen(false)
              }}
            >
              {v ? 'Local currency' : 'All in ' + home.currency}
              {local === v && <Check size={16} />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function Place({ country }: { country: Country }) {
  const reference = coverage[country.id]
  return (
    <span className="place">
      {reference ? country.name : (country.region ?? country.name)}
      {country.region && <small>{reference ?? country.name}</small>}
    </span>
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
  const [selected, setSelected] = useState(initialDestinations)
  const [annual, setAnnual] = useState(initialGross)
  const [period, setPeriod] = useState(initialPeriod)
  const [amount, setAmount] = useState(salaryText(annual / period))
  const [local, setLocal] = useState(params.get('display') !== 'home')
  const [edit, setEdit] = useState<Country | null>(null)
  const [panel, setPanel] = useState<Panel>(null)
  const [order, setOrder] = useState<{ key: Order; dir: number } | null>(null)
  const rates = useRates()
  const close = () => setPanel(null)
  const take = net(home, annual)
  const projected = outside(home, annual)
  const valid = annual > 0
  const unit = period === 1 ? 'year' : 'month'
  const rows = selected.map((dest) => compare(home, annual, dest, rates))
  const dated = [
    ...new Set(
      [home, ...selected]
        .map((c) => (c.currency === 'EUR' ? null : rates[c.currency].date))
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
  link.hash = new URLSearchParams({
    from: encodeCountry(home),
    gross: String(annual),
    period: unit,
    to: selected.map(encodeCountry).join(','),
    display: local ? 'local' : 'home',
  }).toString()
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
  function choose(c: Country) {
    if (panel === 'home') {
      setSelected(selected.map((dest) => (dest.id === c.id ? home : dest)))
      setHome(c)
    } else {
      setSelected([c, ...selected])
      setOrder(null)
    }
    close()
  }
  const add = () => setPanel('add')
  const shortName = home.id[2] === '-' ? home.id.slice(3) : countryCode(home)
  const parts = regionalTaxes(home, annual)
  const custom = [home, ...selected].filter((c) => c.model === 'manual')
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
        (r.projected ? '*' : ''),
    ),
    '2025 estimates, single with no children. Excludes cost of living.',
    ...custom.map((c) => fullName(c) + ' uses a custom ' + c.customRate + '% effective tax rate.'),
    dates && 'Exchange rates ' + dates,
    (projected || rows.some((r) => r.projected)) &&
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
            <button className="help" aria-label="How it works" onClick={() => setPanel('help')}>
              <CircleHelp />
              <span>How it works</span>
            </button>
            <button
              aria-label="Share comparison"
              className="outline share"
              disabled={!valid}
              onClick={() => setPanel('share')}
            >
              <Share2 />
              <span>
                Share<span className="share-extra"> comparison</span>
              </span>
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
              <h2>
                <Wallet className="wallet" size={22} />
                Your salary
              </h2>
              <div className="toggle" role="group" aria-label="Pay period">
                {[1, 12].map((p) => (
                  <button
                    key={p}
                    aria-pressed={period === p}
                    onClick={() => {
                      setPeriod(p)
                      setAmount(annual ? salaryText(annual / p) : '')
                    }}
                  >
                    {p === 1 ? 'Yearly' : 'Monthly'}
                  </button>
                ))}
              </div>
            </div>
            <div className="fields">
              <div>
                <span className="label">Country or region</span>
                <button
                  className="field country-field"
                  aria-label={'Your country, ' + fullName(home)}
                  onClick={() => setPanel('home')}
                >
                  <Flag country={home} />
                  <Place country={home} />
                  <ChevronDown size={18} />
                </button>
              </div>
              <label>
                <span className="label">Gross salary</span>
                <span className="field pay">
                  <span>{home.symbol}</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label="Gross salary"
                    placeholder="0"
                    value={amount}
                    aria-invalid={!valid}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      const el = e.currentTarget
                      const next = normalize(el.value)
                      if (next === null) return
                      const end = el.selectionStart ?? el.value.length
                      const rest = el.value.slice(end).replace(/,/g, '').length
                      let pos = next.length
                      for (let i = 0; i < rest && pos > 0;) if (next[--pos] !== ',') i++
                      setAmount(next)
                      setAnnual(Number(next.replaceAll(',', '')) * period)
                      queueMicrotask(() => el.setSelectionRange(pos, pos))
                    }}
                    onBlur={() => setAmount(annual ? salaryText(annual / period) : '')}
                  />
                  {home.symbol !== home.currency && <small>{home.currency}</small>}
                </span>
              </label>
            </div>
          </div>
          <div className="summary">
            <div>
              <button className="net-label" onClick={() => setPanel('help')}>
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
                    <b>{money(home, (annual - take) / period)}</b> in taxes &amp; contributions
                  </>
                ) : (
                  'Enter a gross salary above zero.'
                )}
              </div>
              {valid && parts && (
                <div className="region-cost">
                  {home.model === 'USA' ? 'State or DC' : 'Provincial or territorial'} income tax ·{' '}
                  {money(home, parts.regional / period)}
                </div>
              )}
            </div>
            <Ring value={valid ? (100 * take) / annual : 0} />
          </div>
        </section>
        <section aria-label="Salary comparison">
          <div className="line toolbar">
            <h2>
              Equivalent salaries <span className="count">{selected.length}</span>
            </h2>
            <div className="actions">
              <DisplayCurrency {...{ home, local, setLocal }} />
              <button className="primary" onClick={add}>
                <Plus />
                Add location
              </button>
            </div>
          </div>
          <div className="card results">
            {valid && rows.length ? (
              <>
                <div className="row head">
                  <div>{sortButton('country', 'Location')}</div>
                  <div>{sortButton('gross', 'Gross salary needed')}</div>
                  <div>Take-home pay</div>
                  <div>{sortButton('tax', 'Tax rate')}</div>
                  <div>{sortButton('difference', 'vs. ' + shortName + ' salary')}</div>
                  <div />
                </div>
                {rows.map((row) => {
                  const { dest, required, take, rate, difference, fx } = row
                  const shown = local ? dest : home,
                    divisor = period * (local ? 1 : fx)
                  return (
                    <button key={dest.id} className="row result" onClick={() => setPanel(row)}>
                      <span className="name">
                        <Flag country={dest} />
                        <Place country={dest} />
                      </span>
                      <span className="required">
                        <strong>
                          {money(shown, required / divisor)}
                          {row.projected ? '*' : ''}
                        </strong>
                        <small>{shown.currency}</small>
                      </span>
                      <span className="take">{money(shown, take / divisor)}</span>
                      <span className="tax">
                        <span className="bar">
                          <span style={{ width: rate + '%' }} />
                        </span>
                        {percent(rate)}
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
                ) : (
                  <button className="help" onClick={add}>
                    <Plus />
                    Add a location to start comparing
                  </button>
                )}
              </div>
            )}
          </div>
          {(projected || rows.some((row) => row.projected)) && (
            <p className="warning">
              * Projected beyond the OECD salary range. These estimates are less reliable.
            </p>
          )}
          {custom.length > 0 && (
            <p className="warning">
              Custom tax rates apply to {custom.map(fullName).join(', ')}. They stay fixed as pay
              changes.
            </p>
          )}
          <footer>
            <Note>2025 tax estimates · Single, no children</Note>
            {dates && (
              <span>
                {rates === fallback ? 'Saved exchange rates' : 'Exchange rates'} · {dates}
              </span>
            )}
          </footer>
        </section>
        {!offline && <Guide page={page} base={base} />}
      </main>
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
