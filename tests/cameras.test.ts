import assert from 'node:assert/strict'
import { test } from 'node:test'
import { camerasAt, cameraTraffic, groundAt, H, project, W } from '../src/render/cameras.ts'
import { coordinates, network, scenarios } from '../src/sim/network.ts'
import type { ScenarioId } from '../src/sim/network.ts'
import { HZ, light } from '../src/sim/signals.ts'
import { TrafficSimulation, vehiclePose } from '../src/sim/simulation.ts'

const centroSur = 'cerro-blanco-fray-luis'
const ids = Object.keys(scenarios) as ScenarioId[]

test('cameras cover each incoming signal once, excluding missing arms and outbound-only lanes', () => {
  for (const id of ids) {
    const net = network(id)
    for (const j of net.junctions) {
      const cams = camerasAt(net, j.id)
      const expected = ['avenue:1', 'avenue:-1']
      if (j.north && j.oneWay !== -1) expected.push('cross:1')
      if (j.south && j.oneWay !== 1) expected.push('cross:-1')
      assert.deepEqual(cams.map(c => c.axis + ':' + c.dir), expected, id + ' J' + (j.id + 1))
      assert.deepEqual(cams.map(c => c.number), expected.map((_, i) => i + 1))
      for (const cam of cams) {
        const {axis, dir, through, left, right, from} = cam
        if (net.paths) assert.deepEqual({axis, dir, through, left, right, from},
          net.approaches.find(a => a.axis === axis && a.dir === dir))
        assert.ok(through || left || right)
      }
    }
  }
})

test('every stop line and its upstream lanes are in frame, including diagonal approaches', () => {
  for (const id of ids) {
    const net = network(id)
    for (const j of net.junctions) {
      for (const cam of camerasAt(net, j.id)) {
        assert.ok(Math.abs(Math.hypot(cam.dx, cam.dy) - 1) < 1e-10)
        for (const lane of net.lanes) {
          const stop = lane.stops.find(s => s.id === j.id)
          if (!stop || lane.axis !== cam.axis || lane.dir !== cam.dir) continue
          let lastY = H, lastHeight = H
          for (const distance of [0, 12, 45]) {
            const {x, y} = coordinates(lane, stop.at - distance)
            const [u, v] = project(cam, x, y)
            const height = v - project(cam, x, y, 1.5)[1]
            assert.ok(u > 0 && u < W && v > 0 && v < lastY, id)
            assert.ok(height > 0 && height < lastHeight)
            const world = groundAt(cam, u, v)
            assert.ok(Math.hypot(world.x - x, world.y - y) < 1e-8)
            lastY = v
            lastHeight = height
          }
        }
      }
    }
  }
})

test('Cerro Blanco camera labels and signal directions follow the protected movements', () => {
  const sim = new TrafficSimulation(centroSur, {density: 0})
  const cams = camerasAt(sim.network, 0)
  assert.deepEqual(cams.map(c => c.from), ['SW', 'NE', 'N', 'S'])
  const seen = new Set<number>()
  for (let i = 0; i < 100 * HZ; i++) {
    const signal = sim.signals[0]
    const active = cams.filter(c => light(signal, c.axis, c.dir) !== 'red')
    assert.equal(active.length, signal.stage === 'clearance' ? 0 : 1)
    for (const c of active) {
      assert.ok(c.left)
      assert.equal(light(signal, c.axis, c.dir, true), signal.stage)
      seen.add(c.number)
    }
    sim.step()
  }
  assert.equal(seen.size, 4)
})

test('sampling interpolated camera poses preserves turns, seeded traffic and backtest results', () => {
  const sim = new TrafficSimulation(centroSur, {seed: 42})
  const reference = new TrafficSimulation(centroSur, {seed: 42})
  let turning = false
  for (let tick = 0; tick < 30 * HZ; tick++) {
    if (tick % 7 === 0) {
      for (const fraction of [0, 0.38, 1]) {
        const feed = cameraTraffic(sim, fraction)
        assert.equal(feed.length, reference.vehicles.length)
        for (const [index, {vehicle, ...pose}] of feed.entries()) {
          const expected = reference.vehicles[index]
          assert.equal(vehicle.id, expected.id)
          assert.equal(vehicle.paint, expected.paint)
          assert.equal(vehicle.kind, expected.kind)
          assert.deepEqual(pose, vehiclePose(expected, fraction))
          if (vehicle.turn || vehicle.clearing) turning = true
        }
      }
    }
    sim.step()
    reference.step()
  }
  assert.ok(turning)
  assert.deepEqual(sim.metrics(), reference.metrics())
  assert.deepEqual(sim.observe(), reference.observe())
})
