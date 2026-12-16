import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { test } from 'node:test'
import { coordinates, corridors, network, scenarios } from '../src/sim/network.ts'
import type { ScenarioId } from '../src/sim/network.ts'
import { satellite, siteIds, sites } from '../src/sim/queretaro.ts'
import { advance, ALL_RED, actuated, fixed, HZ, light, MIN_GREEN, waitPriority, wave } from '../src/sim/signals.ts'
import type { Controller, Signal } from '../src/sim/signals.ts'
import { custom } from '../src/sim/custom.ts'
import { defaults, TrafficSimulation } from '../src/sim/simulation.ts'
import type { Settings, Vehicle } from '../src/sim/simulation.ts'

const roads = Object.keys(scenarios) as ScenarioId[]

test('the ten mapped sites have unique imagery, a map location and centered approaches', () => {
  assert.equal(Object.keys(corridors).length, 4)
  assert.equal(siteIds.length, 10)
  const locations = new Set<string>()
  for (const id of siteIds) {
    const site = sites[id]
    const url = new URL(satellite(site))
    assert.equal(url.searchParams.get('center'), site.center.join(','))
    assert.equal(url.searchParams.get('basemap'), 'satellite')
    locations.add(url.href)
    for (const folder of ['', 'thumbs/']) {
      assert.ok(existsSync(new URL('../public/queretaro/' + folder + id + '.webp', import.meta.url)))
    }
    const net = network(id)
    for (const axis of ['avenue', 'cross'] as const) {
      const path = net.paths![axis]
      const center = path(0, 0)
      assert.ok(Math.hypot(center.x, center.y) < 1e-6)
      for (const lane of net.lanes.filter(l => l.source && l.axis === axis)) {
        const [stop] = lane.stops
        assert.equal(stop.at, -net.setbacks[axis])
        if (stop.turn) assert.ok(stop.turn.start >= stop.at)
        for (let p = -lane.end; p <= lane.end; p++) {
          const {x, y, angle} = coordinates(lane, p)
          assert.ok([x, y, angle].every(Number.isFinite))
        }
      }
    }
  }
  assert.equal(locations.size, siteIds.length)
})

test('city runs accept one action per tick and replay the same detector history', () => {
  for (const id of siteIds) {
    const sim = new TrafficSimulation(id, { seed: 936 })
    const run = () => {
      const history = []
      for (let t = 0; t < 60; t++) {
        for (let k = 0; k < HZ; k++) sim.step([t < 30 ? 'cross' : 'avenue'])
        const state = sim.observe()
        assert.equal(state.length, 1)
        history.push(state[0])
      }
      assert.equal(history[29].axis, 'cross')
      assert.equal(history[59].axis, 'avenue')
      return history
    }
    const first = run()
    sim.reset()
    assert.deepEqual(run(), first)
  }
})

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
    assert.equal(net.junctions.length, net.scenario.site ? 1 : 4)
    for (const lane of net.lanes) for (const stop of lane.stops) {
      if (stop.mustTurn) assert.ok(stop.turn)
      for (const t of [stop.turn, stop.left]) {
        if (!t) continue
        const start = coordinates(lane, t.start)
        const end = coordinates(lane, t.start + t.radius * Math.PI / 2, t)
        const next = coordinates(t.lane, t.end)
        assert.ok(Math.hypot(end.x - next.x, end.y - next.y) < 1e-8)
        assert.ok(Math.cos(end.angle - next.angle) > 0.9999)
        const direction = Math.sin(end.angle - start.angle)
        assert.ok(t.side === 'left' ? direction < 0 : direction > 0)
      }
    }
  }
})

const trials: [string, Partial<Settings>, Controller][] = [
  ['fixed time', {}, fixed],
  ['saturated turning lanes', {density: 100, turns: 100, heavy: 50, headway: 0.8, sideDemand: 150}, fixed],
  ['green wave', {speedLimit: 80, headway: 0.8}, wave],
  ['vehicle actuated', {density: 80, turns: 70}, actuated],
  ['wait priority', {model: 'platoons', density: 65, turns: 45}, waitPriority],
  ['custom policy', {density: 90, sideDemand: 125}, custom],
]

for (const id of roads) for (const [name, settings, controller] of trials) {
  if (controller === wave && scenarios[id].site) continue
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
          assert.notEqual(light(sim.signals[v.passing.id], v.lane.axis, v.lane.dir, v.turn?.side === 'left'), 'red')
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
