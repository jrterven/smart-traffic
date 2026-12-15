import assert from 'node:assert/strict'
import { test } from 'node:test'
import { coordinates, network, scenarios } from '../src/sim/network.ts'
import type { ScenarioId } from '../src/sim/network.ts'
import { advance, ALL_RED, actuated, fixed, HZ, light, MIN_GREEN, wave } from '../src/sim/signals.ts'
import type { Controller, Signal } from '../src/sim/signals.ts'
import { custom } from '../src/sim/custom.ts'
import { defaults, TrafficSimulation } from '../src/sim/simulation.ts'
import type { Settings, Vehicle } from '../src/sim/simulation.ts'

const roads = Object.keys(scenarios) as ScenarioId[]

test('clearance never opens a conflicting approach, even if requests change', () => {
  const signal: Signal = { axis: 'avenue', stage: 'green', ticks: 0 }
  for (let i = 1; i < MIN_GREEN * HZ; i++) {
    advance(signal, 'cross', defaults, false)
    assert.equal(light(signal, 'avenue'), 'green')
    assert.equal(light(signal, 'cross'), 'red')
  }
  advance(signal, 'cross', defaults, true)
  for (let i = 0; i < defaults.yellow * HZ; i++) {
    assert.equal(light(signal, 'avenue'), 'yellow')
    assert.equal(light(signal, 'cross'), 'red')
    advance(signal, 'avenue', defaults, false)
  }
  for (let i = 1; i < ALL_RED * HZ; i++) {
    advance(signal, 'cross', defaults, false)
    assert.equal(light(signal, 'avenue'), 'red')
    assert.equal(light(signal, 'cross'), 'red')
  }
  for (let i = 0; i < 3 * HZ; i++) advance(signal, 'cross', defaults, true)
  assert.equal(signal.stage, 'clearance')
  advance(signal, 'cross', defaults, false)
  assert.equal(light(signal, 'cross'), 'green')
  assert.equal(light(signal, 'avenue'), 'red')
})

test('the fixed plan observes the configured durations on an empty road', () => {
  const sim = new TrafficSimulation('central', { density: 0 })
  sim.signals[0] = { axis: 'avenue', stage: 'green', ticks: 0 }
  for (let i = 0; i < 26 * HZ; i++) sim.step()
  assert.equal(light(sim.signals[0], 'avenue'), 'yellow')
  for (let i = 0; i < 4 * HZ; i++) sim.step()
  assert.equal(light(sim.signals[0], 'cross'), 'green')
  for (let i = 0; i < 18 * HZ; i++) sim.step()
  assert.equal(light(sim.signals[0], 'cross'), 'yellow')
  assert.equal(sim.vehicles.length, 0)
})

test('same seed and inputs replay the same run after reset', () => {
  const sim = new TrafficSimulation('park', { seed: 119 }, actuated)
  const run = () => {
    for (let i = 0; i < HZ * 90; i++) sim.step()
    return { metrics: sim.metrics(), detectors: sim.observe(),
      positions: sim.vehicles.map(v => [v.id, v.position, v.lane.id, v.speed]) }
  }
  const first = run()
  sim.reset()
  assert.equal(sim.time, 0)
  assert.equal(sim.metrics().meanWait, 0)
  assert.deepEqual(run(), first)
  sim.reset(120)
  assert.notDeepEqual(run(), first)
})

test('traffic settings affect new arrivals', () => {
  const sim = new TrafficSimulation('central', { heavy: 100, sideDemand: 0, turns: 0 })
  assert.ok(sim.vehicles.length > 0)
  assert.ok(sim.vehicles.every(v => v.kind === 'truck' || v.kind === 'bus'))
  assert.ok(sim.vehicles.every(v => v.lane.axis === 'avenue'))
  const lightTraffic = new TrafficSimulation('central', { density: 5 })
  assert.ok(lightTraffic.vehicles.length < sim.vehicles.length)
  sim.settings.density = 0
  for (let i = 0; i < HZ * 300; i++) sim.step()
  assert.equal(sim.vehicles.length, 0)
  assert.ok(sim.completed > 0)
})

test('callbacks and explicit actions receive consistent, independent snapshots', () => {
  let calls = 0
  const sim = new TrafficSimulation('central', {}, state => {
    calls++
    state.timing.yellow = 90
    return 'cross'
  })
  assert.equal(calls, 0)
  const baseline = new TrafficSimulation()
  assert.deepEqual(sim.observe(), baseline.observe())
  sim.step()
  assert.equal(calls, 4)
  assert.equal(sim.settings.yellow, 3)
  for (let i = 0; i < HZ * 45; i++) sim.step(['cross', 'avenue', 'avenue', 'cross'])
  assert.equal(calls, 4)
  assert.deepEqual(sim.observe().map(j => j.axis), ['cross', 'avenue', 'avenue', 'cross'])
})

test('turn paths connect to the correct receiving lanes without jumps', () => {
  for (const id of roads) {
    const net = network(id)
    assert.equal(net.junctions.length, 4)
    for (const lane of net.lanes) for (const stop of lane.stops) {
      if (stop.mustTurn) assert.ok(stop.turn)
      const t = stop.turn
      if (!t) continue
      const end = coordinates(lane, t.start + t.radius * Math.PI / 2, t)
      const next = coordinates(t.lane, t.end)
      assert.ok(Math.hypot(end.x - next.x, end.y - next.y) < 1e-8)
      assert.ok(Math.cos(end.angle - next.angle) > 0.9999)
    }
  }
})

const trials: [string, Partial<Settings>, Controller][] = [
  ['fixed time', {}, fixed],
  ['saturated turning lanes', {density: 100, turns: 100, heavy: 50, headway: 0.8, sideDemand: 150}, fixed],
  ['green wave', {speedLimit: 80, headway: 0.8}, wave],
  ['vehicle actuated', {density: 80, turns: 70}, actuated],
  ['custom policy', {density: 90, sideDemand: 125}, custom],
]

for (const id of roads) for (const [name, settings, controller] of trials) {
  test(id + ' / ' + name + ' maintains lane separation and signal compliance', () => {
    const sim = new TrafficSimulation(id, settings, controller)
    const initial = sim.vehicles.length
    const groups: Vehicle[][] = sim.network.lanes.map(() => [])
    const inBox = new Set<number>()
    for (let tick = 0; tick < HZ * 400; tick++) {
      inBox.clear()
      for (const v of sim.vehicles) if (v.passing) inBox.add(v.id)
      sim.step()
      for (const group of groups) group.length = 0
      for (const v of sim.vehicles) {
        groups[v.lane.id].push(v)
        if (v.passing && !inBox.has(v.id)) {
          assert.notEqual(light(sim.signals[v.passing.id], v.lane.axis), 'red')
        }
      }
      for (const group of groups) {
        group.sort((a, b) => a.position - b.position)
        for (let i = 1; i < group.length; i++) {
          const a = group[i-1], b = group[i]
          const gap = b.position - a.position - (a.length + b.length) / 2
          if (!(gap >= 0)) assert.fail('Gap ' + gap + ' m in lane ' + a.lane.id + ' at ' + sim.time)
        }
      }
      for (const s of sim.signals) {
        if (s.stage === 'clearance') assert.ok(s.ticks < HZ * 20, 'Blocked intersection')
      }
    }
    assert.ok(sim.completed > 0)
    const m = sim.metrics()
    assert.equal(m.active + m.completed, initial + m.admitted)
  })
}
