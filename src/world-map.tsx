import {
  memo,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type PointerEvent,
  type KeyboardEvent,
} from 'react'
import { Crosshair, Globe, Maximize2, Minimize2, Minus, Plus } from 'lucide-react'
import { fullName, manualCountries, locations, type Country } from './finance.ts'
import { mapPaths, type Scene } from './explore.ts'
import { boundaries } from './use-location.ts'
import { fit, frame, maxZoom, move, regions, type Camera, type Point, type Size } from './map-view.ts'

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
type Paths = ReturnType<typeof mapPaths>
type View = string | Camera
const names = new Map(
  [...manualCountries, ...locations].map((c) => [
    c.id,
    c.id.includes('-') ? (c.region ?? c.name) : c.name,
  ]),
)
const color = (row?: Scene) => (row ? shade(row.match.difference) : 'var(--border)')

// Keep the large path strings out of the render loop during pinch and drag.
const Land = memo(function Land({
  paths,
  rows,
  active,
}: {
  paths: Paths
  rows: Scene[]
  active: string
}) {
  const lookup = new Map(rows.map((r) => [r.dest.id, r]))
  return paths.map(({ id, d }) => {
    const row = lookup.get(id)
    const difference = row?.match.difference ?? 0
    return (
      <path
        key={id}
        data-place={id}
        d={d}
        fillRule="evenodd"
        className={active === id ? 'chosen' : ''}
        fill={color(row)}
      >
        <title>
          {row
            ? fullName(row.dest) +
              ' · ' +
              (difference > 0 ? '+' : '') +
              difference.toFixed(1) +
              '% gross' +
              (row.match.projected ? ' (projected)' : '')
            : names.get(id) + ' · Enter a tax rate'}
        </title>
      </path>
    )
  })
})

function Labels({
  paths,
  box,
  active,
}: {
  paths: Paths
  box: ReturnType<typeof frame>
  active: string
}) {
  const unit = box.unit
  const drawn: (Point & { width: number })[] = []
  const labels = []
  // Give the selected place priority over nearby names.
  for (const path of [paths.find((p) => p.id === active), ...paths]) {
    if (!path?.label || !path.bounds) continue
    const { id, label, bounds } = path
    let name = names.get(id)
    if (!name) continue
    const selected = id === active
    if (!selected && box.width >= 355) continue
    if (!selected && /^(US|CA)-[A-Z]{2}$/.test(id) && label.width < (6.6 * name.length + 8) * unit)
      name = id.slice(3)
    const width = 6.6 * name.length + 8
    if (!selected && (label.width < width * unit || bounds.height < 24 * unit)) continue
    const x = label.x
    const y = label.y - (pins[id] || label.width < width * unit ? 15 * unit : 0)
    const margin = (width * unit) / 2
    if (
      x < box.x + margin ||
      x > box.x + box.width - margin ||
      y < box.y + 9 * unit ||
      y > box.y + box.height - 9 * unit
    )
      continue
    if (
      drawn.some(
        (p) => Math.abs(p.y - y) < 17 * unit && Math.abs(p.x - x) < ((width + p.width) * unit) / 2,
      )
    )
      continue
    drawn.push({ x, y, width })
    labels.push(
      <text key={id} x={x} y={y}>
        {name}
      </text>,
    )
  }
  return (
    <g className="map-labels" aria-hidden="true" fontSize={11 * unit} strokeWidth={3 * unit}>
      {labels}
    </g>
  )
}

function resolve(view: View, size: Size, paths?: Paths) {
  if (typeof view !== 'string') return view
  if (regions[view]) return fit(regions[view], size)
  const bounds = paths?.find((p) => p.id === view)?.bounds
  return bounds ? fit(bounds, size, 1.65) : fit(regions.World, size)
}
function gesture(points: Map<number, Point>) {
  const [a, b] = points.values()
  if (!b) return { center: a, distance: 0 }
  return {
    center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    distance: Math.hypot(b.x - a.x, b.y - a.y),
  }
}

export function WorldMap({
  rows,
  active,
  pick,
  options,
  initialFocus,
  surprise,
  result,
}: {
  rows: Scene[]
  active: Country
  pick: (id: string) => void
  options: ReactNode
  initialFocus: boolean
  surprise: number
  result: ReactNode
}) {
  const [view, setView] = useState<View>(initialFocus ? active.id : 'World')
  const [expanded, setExpanded] = useState(false)
  const [paths, setPaths] = useState(cachedMap)
  const [failed, setFailed] = useState(false)
  const [size, setSize] = useState<Size>({ width: 360, height: 200 })
  const dialog = useRef<HTMLDialogElement>(null)
  const surface = useRef<HTMLDivElement>(null)
  const expandButton = useRef<HTMLButtonElement>(null)
  const pointers = useRef(new Map<number, Point>())
  const tap = useRef<{ id?: string; start: Point } | null>(null)
  const lastRoll = useRef(surprise)
  useEffect(() => {
    if (surprise && surprise !== lastRoll.current) setView(active.id)
    lastRoll.current = surprise
  }, [active.id, surprise])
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

  useLayoutEffect(() => {
    const modal = dialog.current
    modal?.showModal()
    return () => modal?.close()
  }, [expanded])
  useLayoutEffect(() => {
    const el = surface.current!
    const measure = () =>
      setSize({ width: Math.max(1, el.clientWidth), height: Math.max(1, el.clientHeight) })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    function wheel(e: WheelEvent) {
      if (!e.deltaY || !paths) return
      const rect = el.getBoundingClientRect()
      const from = { x: e.clientX - rect.left, y: e.clientY - rect.top }
      const amount = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? rect.height : 1)
      const factor = Math.exp(-Math.max(-0.7, Math.min(0.7, amount * (e.ctrlKey ? 0.012 : 0.003))))
      if (
        !expanded &&
        !e.ctrlKey &&
        ((factor < 1 && el.dataset.zoom === '1') || (factor > 1 && el.dataset.zoom === String(maxZoom)))
      )
        return
      e.preventDefault()
      setView((old) => move(resolve(old, rect, paths), rect, factor, from))
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => {
      observer.disconnect()
      el.removeEventListener('wheel', wheel)
      pointers.current.clear()
      tap.current = null
    }
  }, [expanded, paths])

  const camera = resolve(view, size, paths)
  const box = frame(camera, size)
  const region = typeof view === 'string' && regions[view] ? view : camera.zoom === 1 ? 'World' : ''
  const center = { x: size.width / 2, y: size.height / 2 }
  function zoom(factor: number) {
    setView(move(camera, size, factor, center))
  }
  function keys(e: KeyboardEvent) {
    const offsets: Record<string, Point> = {
      ArrowUp: { x: 0, y: size.height / 4 },
      ArrowDown: { x: 0, y: -size.height / 4 },
      ArrowLeft: { x: size.width / 4, y: 0 },
      ArrowRight: { x: -size.width / 4, y: 0 },
    }
    const offset = offsets[e.key]
    if (offset) setView(move(camera, size, 1, { x: 0, y: 0 }, offset))
    else if (e.key === '+' || e.key === '=') zoom(1.6)
    else if (e.key === '-') zoom(1 / 1.6)
    else if (e.key === 'Home' || e.key === '0') setView('World')
    else return
    e.preventDefault()
  }
  function point(e: PointerEvent) {
    const rect = e.currentTarget.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }
  function start(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return
    const here = point(e)
    const id = (e.target as Element).closest('[data-place]')?.getAttribute('data-place') ?? undefined
    tap.current = pointers.current.size ? null : { id, start: here }
    pointers.current.set(e.pointerId, here)
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function drag(e: PointerEvent<HTMLDivElement>) {
    const points = pointers.current
    if (!points.has(e.pointerId)) return
    const here = point(e)
    if (tap.current && Math.hypot(here.x - tap.current.start.x, here.y - tap.current.start.y) < 6) return
    tap.current = null
    const before = gesture(points)
    points.set(e.pointerId, here)
    const after = gesture(points)
    const factor = before.distance && after.distance ? after.distance / before.distance : 1
    setView((old) => move(resolve(old, size, paths), size, factor, before.center, after.center))
  }
  function finish(e: PointerEvent<HTMLDivElement>) {
    if (!pointers.current.delete(e.pointerId)) return
    const target = tap.current
    tap.current = null
    if (e.type !== 'pointerup' || !target?.id) return
    const here = point(e)
    if (Math.hypot(here.x - target.start.x, here.y - target.start.y) < 6) pick(target.id)
  }
  function toggle() {
    if (!expanded && camera.zoom === 1 && window.innerHeight > window.innerWidth && paths) {
      // A full world view leaves most of a tall phone screen empty.
      const focus = resolve(active.id, size, paths)
      setView({ ...focus, zoom: Math.min(4, focus.zoom) })
    }
    if (expanded) requestAnimationFrame(() => expandButton.current?.focus({ preventScroll: true }))
    setExpanded(!expanded)
  }
  const canDrag = camera.zoom > 1 || expanded
  const map = (
    <div className="xp-geo">
      <div className="map-controls">
        <div className="map-place">
          <select
            aria-label="Map location"
            value={active.id}
            onChange={(e) => {
              setView(e.target.value)
              pick(e.target.value)
            }}
          >
            {options}
          </select>
          <button
            title="Zoom to selected location"
            aria-label="Zoom to selected location"
            disabled={!paths?.some((p) => p.id === active.id)}
            onClick={() => setView(active.id)}
          >
            <Crosshair />
          </button>
          <button
            ref={expandButton}
            aria-label={expanded ? 'Exit full screen' : 'Expand map'}
            title={expanded ? 'Exit full screen' : 'Expand map'}
            onClick={toggle}
          >
            {expanded ? <Minimize2 /> : <Maximize2 />}
          </button>
        </div>
        <div className="map-tools">
          <select aria-label="Map region" value={region} onChange={(e) => setView(e.target.value)}>
            <option value="" disabled>
              Region
            </option>
            {Object.keys(regions).map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
          <button
            aria-label="Zoom out"
            title="Zoom out"
            disabled={camera.zoom <= 1}
            onClick={() => zoom(1 / 1.6)}
          >
            <Minus />
          </button>
          <button
            aria-label="Zoom in"
            title="Zoom in"
            disabled={camera.zoom >= maxZoom}
            onClick={() => zoom(1.6)}
          >
            <Plus />
          </button>
          <button
            aria-label="Reset world view"
            title="Reset world view"
            onClick={() => setView('World')}
          >
            <Globe />
          </button>
        </div>
      </div>
      <div
        className="map-surface"
        ref={surface}
        tabIndex={0}
        role="group"
        aria-label="Salary map. Use arrow keys to pan, plus or minus to zoom, and Home to reset."
        data-zoom={camera.zoom}
        style={{ touchAction: canDrag ? 'none' : 'pan-y' }}
        onKeyDown={keys}
        onPointerDown={start}
        onPointerMove={drag}
        onPointerUp={finish}
        onPointerCancel={finish}
        onLostPointerCapture={finish}
      >
        {paths ? (
          <svg
            role="img"
            aria-label="Gross salary difference by location"
            viewBox={[box.x, box.y, box.width, box.height].join(' ')}
          >
            <Land paths={paths} rows={rows} active={active.id} />
            {Object.entries(pins)
              .filter(([id]) => !id.startsWith('US') || camera.zoom >= 4 || id === active.id)
              .map(([id, [x, y]]) => (
                <circle
                  key={id}
                  data-place={id}
                  cx={x}
                  cy={y}
                  r={
                    id === 'HK' || id === 'SG'
                      ? 6 * box.unit
                      : Math.min(6 * box.unit, id.startsWith('US') ? 0.54 : 1.9)
                  }
                  className={id === active.id ? 'chosen' : ''}
                  fill={color(rows.find((r) => r.dest.id === id))}
                >
                  <title>{names.get(id)}</title>
                </circle>
              ))}
            <Labels paths={paths} box={box} active={active.id} />
          </svg>
        ) : (
          <div className="xp-map-message">
            {failed ? 'Map unavailable. Use the location list to explore.' : 'Loading boundaries…'}
          </div>
        )}
      </div>
      <div className="map-hint">
        <span>{camera.zoom.toFixed(1)}×</span>{' '}
        {canDrag ? 'Drag to move · Pinch or scroll to zoom' : 'Pinch or scroll to zoom · Tap a location'}
      </div>
      {expanded && (
        <button className="map-result" onClick={toggle}>
          {result}
        </button>
      )}
      <div className="xp-key">
        <b>Gross pay change for the same take-home</b>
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
  return expanded ? (
    <dialog ref={dialog} className="map-dialog" aria-label="Full screen salary map" onCancel={toggle}>
      {map}
    </dialog>
  ) : (
    map
  )
}
