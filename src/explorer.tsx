import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ArrowRight,
  ChartNoAxesColumn,
  Dices,
  Earth,
  Landmark,
  Plus,
  Scale,
  Trophy,
  Wallet,
  X,
} from 'lucide-react'
import { Flag, matchesLocation, RateForm } from './components.tsx'
import {
  byId,
  manualCountries,
  countryCode,
  fullName,
  needsReview,
  taxYear,
  type Country,
  type Rates,
} from './finance.ts'
import { money, percent } from './format.ts'
import type { TaxSettings } from './tax-settings.ts'
import { boundaries } from './use-location.ts'
import {
  budget,
  cityLocations,
  expenses,
  incomes,
  incomeStanding,
  mapPaths,
  scenarios,
  type Scene,
} from './explore.ts'

const views = [
  ['Compare', Scale],
  ['World map', Earth],
  ['Where am I rich?', ChartNoAxesColumn],
  ['Leaderboard', Trophy],
  ['Disposable income', Wallet],
  ['City showdown', Landmark],
] as const
type View = (typeof views)[number][0]
type Props = {
  home: Country
  annual: number
  take: number
  period: number
  rates: Rates
  settings: TaxSettings
  selected: Country[]
  today: string
  add: (c: Country) => void
  children: ReactNode
}
type Budgets = Record<string, string[]>
type Rows = ReturnType<typeof incomes>
const empty = expenses.map(() => '')
const cash = (c: Country, value: number) =>
  c.currency + ' ' + money(c, value).replace(c.symbol, '').trim()
const delta = (d: number) => (d > 0.005 ? '+' : '') + percent(Math.abs(d) < 0.005 ? 0 : d)
function Amount({ scene, home, value }: { scene: Scene; home: Country; value: number }) {
  return (
    <span className="xp-money">
      {cash(scene.dest, value)}
      {scene.dest.currency !== home.currency && <small>≈ {cash(home, value / scene.same.fx)}</small>}
    </span>
  )
}
const manualById = new Map(manualCountries.map((c) => [c.id, c]))
function missingRates(rows: Scene[]) {
  const ready = new Set(rows.map((r) => r.dest.id))
  return manualCountries.filter((c) => !ready.has(c.id))
}
function locationOptions(rows: Scene[]) {
  return [...rows.map((r) => r.dest), ...missingRates(rows)]
    .sort((a, b) => fullName(a).localeCompare(fullName(b), 'en'))
    .map((dest) => (
      <option value={dest.id} key={dest.id}>
        {fullName(dest)}
        {dest.model === 'manual' && dest.customRate === undefined ? ' · Enter rate' : ''}
      </option>
    ))
}

const areas: Record<string, string> = {
  World: '-180 -84 360 144',
  'US states': '-127 -51 62 28',
  Canada: '-142 -85 92 45',
  Europe: '-13 -72 52 38',
  Africa: '-20 -39 76 77',
  Asia: '59 -57 95 62',
  Oceania: '109 8 72 42',
  'Latin America': '-121 -33 91 91',
}
const scale = ['#198876', '#60b6a2', '#89aaf4', '#d6a052', '#cc6449']
const shade = (d: number) => scale[d < -10 ? 0 : d < -2 ? 1 : d <= 2 ? 2 : d <= 10 ? 3 : 4]
const pins: Record<string, number[]> = {
  HK: [114.16, -22.32],
  SG: [103.82, -1.35],
  LU: [6.12, -49.78],
  'US-NY-NYC': [-74, -40.7],
  'US-PA-PHL': [-75.16, -39.95],
  'US-MO-KC': [-94.58, -39.1],
  'US-MO-STL': [-90.2, -38.63],
  'US-MI-DET': [-83.05, -42.33],
}
let cachedMap: ReturnType<typeof mapPaths> | undefined
function WorldMap({
  rows,
  active,
  pick,
}: {
  rows: Scene[]
  active: string
  pick: (id: string) => void
}) {
  const [area, setArea] = useState('World')
  const [paths, setPaths] = useState(cachedMap)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (cachedMap) return
    const request = new AbortController()
    boundaries(request.signal)
      .then((data) => {
        if (!request.signal.aborted) {
          cachedMap = mapPaths(data)
          setPaths(cachedMap)
        }
      })
      .catch(() => {
        if (!request.signal.aborted) setFailed(true)
      })
    return () => request.abort()
  }, [])
  const lookup = new Map(rows.map((row) => [row.dest.id, row]))
  function props(id: string) {
    const row = lookup.get(id)
    return row
      ? {
          fill: shade(row.match.difference),
          className: id === active ? 'chosen' : 'available',
          onClick: () => pick(id),
        }
      : { fill: 'var(--border)', className: 'available', onClick: () => pick(id) }
  }
  function title(id: string) {
    const row = lookup.get(id)
    return row ? (
      <title>
        {fullName(row.dest)} · {delta(row.match.difference)} gross
        {row.match.projected ? ' (projected)' : ''}
      </title>
    ) : (
      <title>{manualById.get(id)?.name} · Enter a tax rate</title>
    )
  }
  return (
    <div className="xp-geo">
      <div className="line">
        <b>Gross pay to match your take-home</b>
        <select aria-label="Map region" value={area} onChange={(e) => setArea(e.target.value)}>
          {Object.keys(areas).map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
      </div>
      {paths ? (
        <svg
          role="img"
          aria-label="Gross salary difference by location. Use Map location to select a place."
          viewBox={areas[area]}
          preserveAspectRatio="xMidYMid meet"
        >
          {paths.map(({ id, d }) => (
            <path key={id} data-place={id} d={d} fillRule="evenodd" {...props(id)}>
              {title(id)}
            </path>
          ))}
          {Object.entries(pins)
            .filter(([id]) => area !== 'World' || !id.startsWith('US'))
            .map(([id, [x, y]]) => (
              <circle key={id} cx={x} cy={y} r={area === 'World' ? 1.65 : 0.55} {...props(id)}>
                {title(id)}
              </circle>
            ))}
        </svg>
      ) : (
        <div className="xp-map-message">
          {failed ? 'Map unavailable. Use the location list to explore.' : 'Loading boundaries…'}
        </div>
      )}
      <div className="xp-key">
        {['Below −10%', '−10 to −2%', 'Within 2%', '+2 to +10%', 'Above +10%', 'Enter tax rate'].map(
          (label, i) => (
            <span key={label}>
              <i style={{ background: scale[i] ?? 'var(--border)' }} />
              {label}
            </span>
          ),
        )}
      </div>
    </div>
  )
}
function IncomeAmount({
  home,
  row,
  cutoff,
  period,
  caption,
}: {
  home: Country
  row: Rows[number]
  cutoff?: number
  period: number
  caption: string
}) {
  const { dest, fx } = row
  const homeValue = cutoff === undefined ? row.annual : cutoff / fx
  const localValue = cutoff ?? row.gross
  return (
    <span className="xp-money" data-caption={caption}>
      {cash(home, homeValue / period)}
      {dest.currency !== home.currency && <small>≈ {cash(dest, localValue / period)}</small>}
    </span>
  )
}

function Income({
  rows,
  home,
  period,
  benchmark,
  open,
}: {
  rows: Rows
  home: Country
  period: number
  benchmark?: Country
  open: (id: string) => void
}) {
  const [threshold, setThreshold] = useState(90)
  const [onlyMatches, setOnlyMatches] = useState(false)
  const [query, setQuery] = useState('')
  const searching = !!query.trim()
  const local = rows.find((r) => r.dest.id === countryCode(benchmark ?? home))
  const rich = rows.filter((r) => r.rank >= threshold)
  const results = searching
    ? rows.filter((r) => matchesLocation(r.dest, query))
    : onlyMatches
      ? rich
      : rows
  const target = 'Top ' + (100 - threshold) + '%'
  const payLabel = period === 12 ? 'Your monthly gross' : 'Your yearly gross'
  const cutoffLabel = target + ' starts at'
  return (
    <>
      <div className="line xp-heading">
        <h2>Where am I rich?</h2>
        <label className="line xp-target">
          Compare with
          <select
            aria-label="Income target"
            value={threshold}
            onChange={(e) => setThreshold(+e.target.value)}
          >
            {[50, 75, 90, 95, 99].map((p) => (
              <option key={p} value={p}>
                Top {100 - p}%
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="xp-highlights" aria-live="polite">
        <div>
          <small>In the top {100 - threshold}% by income</small>
          <strong>
            {rich.length} of {rows.length} economies
          </strong>
        </div>
        {local ? (
          <div>
            <small>Your estimated rank in {local.dest.name}</small>
            <strong>{incomeStanding(local.rank)}</strong>
            <small>
              {local.rank === 0
                ? 'Below the first percentile'
                : 'Higher than about ' + local.rank + '% of adults'}
            </small>
          </div>
        ) : (
          <div>
            <small>Your selected currency</small>
            <strong>{home.currency}</strong>
            <small>No national income data for {home.name}</small>
          </div>
        )}
      </div>
      <div className="line xp-heading">
        <h3>Income rankings</h3>
        <input
          type="search"
          aria-label="Search income rankings"
          placeholder="Search all economies"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {!searching && (onlyMatches || rich.length < rows.length) && (
          <button className="outline" onClick={() => setOnlyMatches(!onlyMatches)}>
            {onlyMatches
              ? 'See all ' + rows.length + ' rankings'
              : 'Only top ' + (100 - threshold) + '% matches'}
          </button>
        )}
      </div>
      <p>
        {period === 12 ? 'Monthly' : 'Yearly'} amounts appear in {home.currency} first, then local
        currency. Each bar shows your income percentile. The middle mark is the median. Wealth also
        depends on assets and debts.
      </p>
      <div className="xp-list xp-income">
        <div className="xp-rank xp-labels">
          <span>Economy</span>
          <span>Your income rank</span>
          <span>{payLabel}</span>
          <span>{cutoffLabel}</span>
        </div>
        {results.map((row) => {
          const { dest, rank, multiple, cuts, year } = row
          return (
            <button className="xp-rank" key={dest.id} onClick={() => open(dest.id)}>
              <span>
                <Flag country={dest} />
                {dest.name}
                <small>{year}</small>
              </span>
              <span className="xp-standing">
                <b>{incomeStanding(rank)}</b>
                <span className="xp-percentile" aria-hidden="true">
                  <span style={{ width: rank + '%' }} />
                </span>
                <small>{multiple < 0.01 ? '<0.01' : multiple.toFixed(2)}× median</small>
              </span>
              <IncomeAmount home={home} row={row} period={period} caption={payLabel} />
              <IncomeAmount
                home={home}
                row={row}
                cutoff={cuts[threshold - 1]}
                period={period}
                caption={cutoffLabel}
              />
            </button>
          )
        })}
        {!results.length && (
          <p>
            {searching
              ? 'No income thresholds available for this search. Try the world map for a salary estimate.'
              : 'No matches at this threshold. Try a wider income group or see all rankings.'}
          </p>
        )}
      </div>
      <p>
        Estimated ranks compare annual gross pay at market exchange rates with national pre-tax income
        for adults aged 20 and over. This includes capital income and splits couples’ income equally.
        Figures are not adjusted for inflation or living costs. Ties are sorted by salary relative to the
        median. Select an economy for its map estimate.
      </p>
      <p>
        Source ·{' '}
        <a href="https://wid.world/codes-dictionary/" target="_blank" rel="noreferrer">
          World Inequality Database
        </a>{' '}
        · tptinc992j · latest complete year shown per economy.
      </p>
    </>
  )
}
function Leaderboard({
  rows,
  home,
  period,
  open,
  selected,
}: {
  rows: Scene[]
  home: Country
  period: number
  open: (id: string) => void
  selected: Country[]
}) {
  const [metric, setMetric] = useState('net')
  const [scope, setScope] = useState('all')
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(10)
  const net = metric === 'net'
  const [projections, setProjections] = useState(false)
  const scoped = rows.filter(
    ({ dest }) =>
      scope === 'all' ||
      (scope === 'mine'
        ? [home, ...selected].some((c) => c.id === dest.id)
        : countryCode(dest) === scope),
  )
  const projected = (s: Scene) => (net ? s.same : s.match).projected
  const count = scoped.filter(projected).length
  const sorted = scoped
    .filter((s) => projections || !projected(s))
    .sort((a, b) => (net ? b.netHome - a.netHome : a.match.converted - b.match.converted))
  const score = (s: Scene) => Math.round((net ? s.netHome : s.match.converted) * 100)
  const homeNet = rows.find((s) => s.dest.id === home.id)!.netHome
  const results = sorted
    .map((scene) => ({ scene, rank: 1 + sorted.findIndex((r) => score(r) === score(scene)) }))
    .filter(({ scene }) => matchesLocation(scene.dest, query))
  const unrated =
    scope === 'all' && query.trim() ? missingRates(rows).filter((c) => matchesLocation(c, query)) : []
  const hidden = !projections && scoped.some((s) => projected(s) && matchesLocation(s.dest, query))
  return (
    <>
      <h2>Salary leaderboard</h2>
      <div className="xp-filters">
        <select value={metric} aria-label="Rank by" onChange={(e) => setMetric(e.target.value)}>
          <option value="net">Highest take-home</option>
          <option value="match">Lowest matching gross</option>
        </select>
        <select
          value={scope}
          aria-label="Leaderboard locations"
          onChange={(e) => {
            setScope(e.target.value)
            setLimit(10)
          }}
        >
          <option value="all">All locations</option>
          <option value="mine">My comparison</option>
          <option value="US">United States</option>
          <option value="CA">Canada</option>
          <option value="GB">United Kingdom</option>
        </select>
        <input
          type="search"
          placeholder="Find a location"
          aria-label="Find a ranked location"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {count > 0 && (
        <label className="xp-check">
          <input
            type="checkbox"
            checked={projections}
            onChange={(e) => setProjections(e.target.checked)}
          />{' '}
          Include {count} less reliable OECD projections
        </label>
      )}
      <p>
        {net
          ? 'Keep the same gross salary and see where you take home more.'
          : 'Find the lowest gross salary that matches your take-home.'}{' '}
        Ranked in {home.currency} per {period === 12 ? 'month' : 'year'}, before living expenses. Select
        a row to explore.
      </p>
      <div className="xp-list">
        <div className="xp-rank xp-labels">
          <span>Location</span>
          <span>Deducted</span>
          <span>{net ? 'Take-home' : 'Gross needed'}</span>
          <span>vs. home</span>
        </div>
        {results.slice(0, limit).map(({ scene, rank }) => {
          const r = net ? scene.same : scene.match
          const diff = net ? scene.netHome - homeNet : r.difference
          return (
            <button className="xp-rank" key={r.dest.id} onClick={() => open(r.dest.id)}>
              <span>
                #{rank} <Flag country={r.dest} />
                {fullName(r.dest)}
                {r.projected ? ' *' : ''}
                <small>{taxYear(r.dest)}</small>
              </span>
              <span>{percent(r.rate)} deducted</span>
              <span data-caption={net ? 'Take-home' : 'Matching gross'}>
                <Amount scene={scene} home={home} value={(net ? r.take : r.required) / period} />
              </span>
              <span data-caption="vs. home">
                {net ? (diff > 0.005 ? '+' : '') + cash(home, diff / period) : delta(diff)}
              </span>
            </button>
          )
        })}
        {unrated.map((c) => (
          <button key={c.id} className="choice" onClick={() => open(c.id)}>
            <Flag country={c} />
            <span>{c.name}</span>
            <small>Enter tax rate</small>
          </button>
        ))}
        {!results.length && !unrated.length && (
          <p>
            {hidden ? 'Include OECD projections above to see this location.' : 'No matching locations.'}
          </p>
        )}
      </div>
      {results.length > 10 && (
        <button className="outline" onClick={() => setLimit(limit === 10 ? Infinity : 10)}>
          {limit === 10 ? 'Show all ' + results.length : 'Show top 10'}
        </button>
      )}
    </>
  )
}
function Budget({
  home,
  scene,
  rows,
  values,
  update,
  select,
  back,
}: {
  home: Country
  scene: Scene
  rows: Scene[]
  values: string[]
  update: (v: string[]) => void
  select: (id: string) => void
  back: () => void
}) {
  const { same, dest } = scene
  const net = same.take / 12
  const { spent, left } = budget(net, values)
  const colors = ['#537bda', '#119887', '#d69a42', '#9672d3', '#c5677f']
  return (
    <>
      <div className="line xp-heading">
        <h2>Disposable income</h2>
        <select aria-label="Budget location" value={dest.id} onChange={(e) => select(e.target.value)}>
          {locationOptions(rows)}
        </select>
      </div>
      <p>
        Monthly amounts in {dest.currency} at your current gross salary. Enter costs after payroll
        deductions. The example splits take-home by percentage and does not estimate local prices.
      </p>
      <div className="xp-budget">
        <div>
          <div className="line">
            <h3>Monthly costs</h3>
            <button
              className="xp-action"
              onClick={() =>
                update([0.3, 0.12, 0.07, 0.06, 0.1].map((p) => String(Math.round(p * net))))
              }
            >
              Try example
            </button>
            <button className="xp-action" onClick={() => update(empty)}>
              Clear
            </button>
          </div>
          {expenses.map((label, i) => (
            <label key={label} className="line">
              <span>
                <i style={{ background: colors[i] }} />
                {label}
              </span>
              <input
                aria-label={label}
                type="text"
                inputMode="decimal"
                placeholder="0"
                value={values[i]}
                onChange={(e) => {
                  const s = e.target.value.replace(/,/g, '')
                  if (s !== '.' && /^\d{0,14}(\.\d{0,2})?$/.test(s))
                    update(values.map((v, j) => (i === j ? s : v)))
                }}
              />
            </label>
          ))}
        </div>
        <div className="xp-summary">
          <div className="line">
            Gross pay <b>{cash(dest, same.required / 12)}</b>
          </div>
          <div className="line">
            Tax & deductions <b>{cash(dest, (same.required - same.take) / 12)}</b>
          </div>
          <div className="line">
            Take-home{' '}
            <b>
              {cash(dest, net)}
              {same.projected ? ' *' : ''}
            </b>
          </div>
          <div className="xp-bar" aria-hidden="true">
            {values.map((v, i) => (
              <span
                key={i}
                style={{
                  background: colors[i],
                  width: (100 * Number(v)) / Math.max(1, spent, net) + '%',
                }}
              />
            ))}
          </div>
          <div className="line">
            Monthly costs <b>{cash(dest, spent)}</b>
          </div>
          <div className="xp-total" aria-live="polite">
            <small>{left < 0 ? 'Monthly shortfall' : 'Left each month'}</small>
            <strong className={left < 0 ? 'xp-loss' : ''}>
              <Amount home={home} scene={scene} value={Math.abs(left)} />
            </strong>
            <small>
              {cash(dest, left * 12)} per year
              {net > 0 ? ' · ' + percent(left / net) + ' of take-home' : ''}
            </small>
          </div>
        </div>
      </div>
      <div className="line xp-heading">
        <p>{taxYear(dest)} · Budgets stay in this tab and are excluded from shared links.</p>
        <button className="xp-action" onClick={back}>
          View city showdown <ArrowRight size={15} />
        </button>
      </div>
    </>
  )
}

const cityIds = Object.keys(cityLocations)
function Showdown({
  home,
  rows,
  ids,
  change,
  period,
  budgets,
  edit,
}: {
  home: Country
  rows: Scene[]
  ids: string[]
  change: (next: string[]) => void
  period: number
  budgets: Budgets
  edit: (id: string) => void
}) {
  const scenes = ids.map((id) => rows.find((r) => r.dest.id === id)!)
  const costFor = (id: string) =>
    budgets[id]?.some((v) => v !== '') ? budget(0, budgets[id]).spent * 12 : undefined
  const costs = ids.map(costFor)
  const withCosts = costs.every((cost) => cost !== undefined)
  const results = scenes.map(({ netHome, same }, index) =>
    Math.round((netHome - (withCosts ? costs[index] / same.fx : 0)) * 100),
  )
  const best = Math.max(...results)
  return (
    <>
      <div className="line xp-heading">
        <h2>City showdown</h2>
        <button
          className="outline"
          disabled={ids.length >= 5}
          onClick={() => change([...ids, cityIds.find((id) => !ids.includes(id))!])}
        >
          <Plus />
          Add city
        </button>
      </div>
      <p>
        Same gross pay per {period === 1 ? 'year' : 'month'}, converted at market rates. Each city uses
        the tax area shown. Separate city taxes apply only to the five modeled US cities. Enter a budget
        for every city to compare what’s left.
      </p>
      <div className="xp-cities">
        {scenes.map((scene, index) => {
          const { same, dest, match } = scene,
            id = dest.id
          const cost = costs[index]
          return (
            <article key={id} className={results[index] === best ? 'winner' : ''}>
              <div className="line">
                <Flag country={dest} />
                <select
                  value={id}
                  aria-label={'City ' + (index + 1)}
                  onChange={(e) => change(ids.map((old) => (old === id ? e.target.value : old)))}
                >
                  {cityIds.map((key) => (
                    <option key={key} value={key} disabled={key !== id && ids.includes(key)}>
                      {cityLocations[key]}
                    </option>
                  ))}
                </select>
                {ids.length > 2 && (
                  <button
                    className="icon-button"
                    aria-label={'Remove ' + cityLocations[id]}
                    onClick={() => change(ids.filter((v) => v !== id))}
                  >
                    <X size={16} />
                  </button>
                )}
              </div>
              <small>
                {fullName(dest)} · {taxYear(dest)}
              </small>
              <div className="xp-badge">
                {results[index] === best ? (
                  <>
                    <Trophy size={14} />
                    {withCosts ? 'Most left after costs' : 'Highest take-home'}
                  </>
                ) : (
                  <>
                    #{1 + results.filter((r) => r > results[index]).length} by{' '}
                    {withCosts ? 'balance' : 'take-home'}
                  </>
                )}
              </div>
              <small>Take-home{same.projected ? ' *' : ''}</small>
              <strong>
                <Amount scene={scene} home={home} value={same.take / period} />
              </strong>
              <small>Gross pay</small>
              <Amount scene={scene} home={home} value={same.required / period} />
              <small>Tax & deductions · {percent(same.rate)}</small>
              <Amount scene={scene} home={home} value={(same.required - same.take) / period} />
              <small>Gross to match home net{match.projected ? ' *' : ''}</small>
              <Amount scene={scene} home={home} value={match.required / period} />
              {cost !== undefined && (
                <>
                  <small>After budget</small>
                  <Amount scene={scene} home={home} value={(same.take - cost) / period} />
                </>
              )}
              <button className="xp-action" onClick={() => edit(id)}>
                {cost === undefined ? 'Set' : 'Edit'} monthly budget <ArrowRight size={15} />
              </button>
            </article>
          )
        })}
      </div>
      <p>
        Budgets belong to each tax location and stay in this tab. Shared links include the main
        comparison only.
      </p>
    </>
  )
}
export function Explore({
  home,
  annual,
  take,
  period,
  rates,
  settings,
  selected,
  children,
  add,
  today,
}: Props) {
  const [view, setView] = useState<View>('Compare')
  const navigation = useRef<HTMLDivElement>(null)
  const [benchmark, setBenchmark] = useState<Country>()
  useEffect(() => {
    const element = navigation.current
    if (element && element.getBoundingClientRect().bottom < 0) element.scrollIntoView({ block: 'start' })
  }, [view])
  const [place, setPlace] = useState('')
  const [roll, setRoll] = useState(0)
  const [mapReset, resetMap] = useState(0)
  const [budgetPlace, setBudgetPlace] = useState('')
  const [budgets, setBudgets] = useState<Budgets>({})
  const [chosenCities, setCities] = useState<string[]>()
  const cities =
    chosenCities ??
    [
      ...new Set(
        [home.id, ...selected.map((c) => c.id), 'HK', 'SG', 'US-NY-NYC'].filter((id) =>
          Object.hasOwn(cityLocations, id),
        ),
      ),
    ].slice(0, 3)
  const showIncome = view === 'Where am I rich?'
  const active = view !== 'Compare' && !showIncome && annual > 0 && take > 0
  const needsRanks = annual > 0 && (showIncome || view === 'World map')
  const rows = useMemo(
    () => (active ? scenarios(home, annual, rates, settings, selected) : []),
    [active, home, annual, rates, settings, selected],
  )
  const ranks = useMemo(
    () => (needsRanks ? incomes(home, annual, rates) : []),
    [needsRanks, home, annual, rates],
  )
  const here = rows.find((r) => r.dest.id === home.id)
  const focus =
    rows.find(
      (r) => r.dest.id === (view === 'Disposable income' ? budgetPlace : place || selected[0]?.id),
    ) ?? here
  const [needsRate, setNeedsRate] = useState<Country>()
  function select(id: string) {
    const manual = manualById.get(id)
    if (manual && !rows.some((r) => r.dest.id === id)) return setNeedsRate(manual)
    if (view === 'Disposable income') setBudgetPlace(id)
    else if (view === 'World map') {
      setPlace(id)
      setRoll(0)
    } else open(id)
  }
  function open(id: string) {
    const caller = [home, ...selected].find((c) => countryCode(c) === id && c.model !== 'manual')
    resetMap((n) => n + 1)
    setPlace(caller?.id ?? byId.get(id)?.id ?? id)
    setView('World map')
    setRoll(0)
  }
  function edit(id: string) {
    setBudgetPlace(id)
    setView('Disposable income')
  }
  function surprise() {
    const choices = rows.length ? rows : scenarios(home, annual, rates, settings, selected)
    const eligible = choices.filter(
      (r) =>
        r.dest.id !== home.id &&
        r.dest.id !== (focus?.dest.id ?? place) &&
        r.dest.model !== 'manual' &&
        !r.match.projected &&
        !r.same.projected,
    )
    const codes = [...new Set(eligible.map((r) => countryCode(r.dest)))]
    const random = <T,>(items: T[]) => items[Math.floor(Math.random() * items.length)]
    const code = random(codes)
    setPlace(random(eligible.filter((r) => countryCode(r.dest) === code)).dest.id)
    setView('World map')
    setRoll(roll + 1)
  }
  const marked = focus && [home, ...selected].some((c) => c.id === focus.dest.id)
  const rank = ranks.find((r) => r.dest.id === countryCode(focus?.dest ?? home))
  const unit = period === 12 ? 'month' : 'year'
  return (
    <>
      {needsRate && (
        <RateForm
          adding
          country={needsRate}
          close={() => setNeedsRate(undefined)}
          choose={(c) => {
            setNeedsRate(undefined)
            add(c)
            if (view === 'Disposable income') setBudgetPlace(c.id)
            if (view === 'World map') {
              setPlace(c.id)
              setRoll(0)
            }
          }}
        />
      )}
      <div className="xp-nav" ref={navigation} role="group" aria-label="Explore salary">
        {views.map(([label, Icon]) => (
          <button
            key={label}
            aria-pressed={view === label}
            onClick={() => {
              setBenchmark(undefined)
              setView(label)
              setRoll(0)
            }}
          >
            <Icon size={16} />
            {label}
          </button>
        ))}
        <button disabled={take <= 0} onClick={surprise}>
          <Dices size={17} />
          Surprise me
        </button>
      </div>
      {view === 'Compare' ? (
        children
      ) : (
        <section className="card xp" aria-label={view}>
          {showIncome ? (
            annual > 0 ? (
              <Income rows={ranks} home={home} period={period} benchmark={benchmark} open={open} />
            ) : (
              <p>Enter a positive gross salary to see your income rank.</p>
            )
          ) : !focus ? (
            <p>Enter a salary with positive take-home pay to explore.</p>
          ) : (
            <>
              {view === 'World map' && (
                <>
                  <div className="line xp-heading">
                    <h2>{roll ? 'Surprise pick · ' + fullName(focus.dest) : 'Salary world map'}</h2>
                    <select
                      aria-label="Map location"
                      value={focus.dest.id}
                      onChange={(e) => {
                        resetMap((n) => n + 1)
                        select(e.target.value)
                      }}
                    >
                      {locationOptions(rows)}
                    </select>
                  </div>
                  <div className="xp-map">
                    <WorldMap
                      key={mapReset + '-' + roll}
                      rows={rows}
                      active={focus.dest.id}
                      pick={select}
                    />
                    <div className="xp-summary" aria-live="polite">
                      <h3>
                        <Flag country={focus.dest} />
                        {fullName(focus.dest)}
                      </h3>
                      <small>
                        Matching gross per {unit}
                        {focus.match.projected ? ' *' : ''}
                      </small>
                      <strong>
                        <Amount scene={focus} home={home} value={focus.match.required / period} />
                      </strong>
                      <b>{delta(focus.match.difference)} vs. your gross</b>
                      <small>
                        Take-home at your gross per {unit}
                        {focus.same.projected ? ' *' : ''}
                      </small>
                      <Amount scene={focus} home={home} value={focus.same.take / period} />
                      <small>
                        {percent(focus.same.rate)} deducted · {taxYear(focus.dest)}
                      </small>
                      {rank && (
                        <button
                          className="xp-action"
                          onClick={() => {
                            setBenchmark(focus.dest)
                            setView('Where am I rich?')
                          }}
                        >
                          {incomeStanding(rank.rank)} · {rank.year} national income{' '}
                          <ArrowRight size={14} />
                        </button>
                      )}
                      <button
                        className="primary"
                        onClick={() => {
                          if (!marked) add(focus.dest)
                          setView('Compare')
                        }}
                      >
                        {marked ? 'View comparison' : 'Add to comparison'}
                        <ArrowRight />
                      </button>
                    </div>
                  </div>
                  <p>
                    Select a location on the map or in the list. For gray areas, enter your own effective
                    tax rate. Boundaries are approximate. Map data © Natural Earth, US Census Bureau and
                    Hong Kong Home Affairs Department.
                  </p>
                </>
              )}
              {view === 'Leaderboard' && (
                <Leaderboard {...{ rows, home, period, selected }} open={select} />
              )}
              {view === 'Disposable income' && (
                <Budget
                  scene={focus}
                  rows={rows}
                  home={home}
                  select={select}
                  values={budgets[focus.dest.id] ?? empty}
                  update={(v) => setBudgets({ ...budgets, [focus.dest.id]: v })}
                  back={() => setView('City showdown')}
                />
              )}
              {view === 'City showdown' && (
                <Showdown {...{ rows, home, period, budgets, edit }} ids={cities} change={setCities} />
              )}
              <p className="xp-fine">
                * Projection outside the OECD salary range. Estimates use your tax settings.{' '}
                {rows.some((r) => needsReview(r.dest, today)) && 'Some tax models use earlier years. '}
                Add a location to Compare for its assumptions and sources.
              </p>
            </>
          )}
        </section>
      )}
    </>
  )
}
