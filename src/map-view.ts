// Coordinates follow the SVG map (longitude, negative latitude). A view is
// centered in the viewport, with zoom 1 fitting the entire world.
export type Point = { x: number; y: number }
export type Size = { width: number; height: number }
export type Bounds = Point & Size
export type Camera = Point & { zoom: number }
export const maxZoom = 64
export const regions: Record<string, Bounds> = {
  World: { x: -180, y: -85, width: 360, height: 148 },
  'US states': { x: -127, y: -51, width: 62, height: 28 },
  Canada: { x: -142, y: -85, width: 92, height: 45 },
  Europe: { x: -13, y: -72, width: 52, height: 38 },
  Africa: { x: -20, y: -39, width: 76, height: 77 },
  Asia: { x: 59, y: -57, width: 95, height: 62 },
  Oceania: { x: 108, y: -8, width: 72, height: 58 },
  'Latin America': { x: -121, y: -33, width: 91, height: 91 },
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))
const world = regions.World
const scale = (size: Size) => Math.min(size.width / world.width, size.height / world.height)

export function fit(bounds: Bounds, size: Size, padding = 1): Camera {
  const zoom = Math.min(size.width / bounds.width, size.height / bounds.height) / scale(size) / padding
  return {
    x: bounds.x + bounds.width / 2,
    y: bounds.y + bounds.height / 2,
    zoom: clamp(zoom, 1, maxZoom),
  }
}

export function frame(camera: Camera, size: Size) {
  const unit = 1 / (scale(size) * camera.zoom)
  const width = size.width * unit,
    height = size.height * unit
  // On a letterboxed axis, center the land instead of panning into empty space.
  function start(center: number, extent: number, origin: number, span: number) {
    return extent >= span
      ? origin + (span - extent) / 2
      : clamp(center - extent / 2, origin, origin + span - extent)
  }
  const x = start(camera.x, width, world.x, world.width)
  const y = start(camera.y, height, world.y, world.height)
  return { x, y, width, height, unit }
}

// Keep the geographic point under the initial cursor or pinch midpoint under
// the moving one. A drag is the same operation with an unchanged zoom.
export function move(camera: Camera, size: Size, factor: number, from: Point, to = from): Camera {
  const current = frame(camera, size)
  const zoom = clamp(camera.zoom * factor, 1, maxZoom)
  const unit = (current.unit * camera.zoom) / zoom
  const x = current.x + from.x * current.unit - (to.x - size.width / 2) * unit
  const y = current.y + from.y * current.unit - (to.y - size.height / 2) * unit
  const bounded = frame({ x, y, zoom }, size)
  return { x: bounded.x + bounded.width / 2, y: bounded.y + bounded.height / 2, zoom }
}
