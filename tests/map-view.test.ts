import assert from 'node:assert/strict'
import test from 'node:test'
import { fit, frame, maxZoom, move, regions } from '../src/map-view.ts'

test('Presets fit tall and wide screens and panning stops at the world edges', () => {
  for (const size of [
    { width: 320, height: 650 },
    { width: 900, height: 350 },
  ]) {
    for (const bounds of Object.values(regions)) {
      const view = frame(fit(bounds, size), size)
      assert.ok(view.x <= bounds.x + 1e-8 && view.y <= bounds.y + 1e-8)
      assert.ok(view.x + view.width >= bounds.x + bounds.width - 1e-8)
      assert.ok(view.y + view.height >= bounds.y + bounds.height - 1e-8)
    }
    const world = fit(regions.World, size)
    const sw = move(world, size, 1000, { x: 0, y: 0 }, { x: 1e5, y: -1e5 })
    assert.equal(sw.zoom, maxZoom)
    const box = frame(sw, size)
    assert.equal(box.x, -180)
    assert.equal(box.y + box.height, 63)
    assert.deepEqual(frame(move(sw, size, 0.001, { x: 2, y: 4 }), size), frame(world, size))
  }
})
test('A pinch keeps the same point under the moving midpoint', () => {
  const size = { width: 400, height: 300 }
  const initial = fit(regions.Europe, size)
  const a = { x: 110, y: 138 },
    b = { x: 148, y: 160 }
  const before = frame(initial, size)
  const after = frame(move(initial, size, 1.8, a, b), size)
  for (const axis of ['x', 'y'] as const)
    assert.ok(Math.abs(before[axis] + a[axis] * before.unit - after[axis] - b[axis] * after.unit) < 1e-9)
})
