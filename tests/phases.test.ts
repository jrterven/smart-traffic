import assert from 'node:assert/strict'
import { test } from 'node:test'
import { network } from '../src/sim/network.ts'
import { siteIds } from '../src/sim/queretaro.ts'
import { serves } from '../src/sim/phases.ts'
import { HZ, light } from '../src/sim/signals.ts'
import { models, TrafficSimulation, vehiclePose } from '../src/sim/simulation.ts'
import { controllers, planKey, result, sameDemand } from '../src/sim/backtest.ts'
import { comparisonCSV, csvRow } from '../src/sim/export.ts'
import { presetURL, readPreset, switchPreset } from '../src/preset.ts'

const centroSur = 'cerro-blanco-fray-luis'

test('Cerro Blanco uses 17 s green and 3 s yellow on all four approaches', () => {
  const sim = new TrafficSimulation(centroSur, {density: 0})
  // Warmup starts 9 s into the first green and advances 48 s on the site plan.
  const [warm] = sim.observe()
  assert.deepEqual([warm.phaseIndex, warm.stage, warm.elapsed], [2, 'green', 15])
  sim.reset(42, 0)
  for (const from of ['SW', 'N', 'NE', 'S']) {
    for (const [stage, seconds] of [['green', 17], ['yellow', 3], ['clearance', 1]] as const) {
      const [state] = sim.observe()
      assert.equal(state.stage, stage)
      assert.equal(state.elapsed, 0)
      const open = state.approaches.filter(a => a.lamp !== 'red')
      assert.deepEqual(open.map(a => [a.from, a.leftLamp]), stage === 'clearance' ? [] : [[from, stage]])
      for (let tick = 0; tick < seconds * HZ; tick++) sim.step()
    }
  }
  assert.equal(sim.time, 84)
  assert.equal(sim.observe()[0].phaseIndex, 0)
})

test('Cerro Blanco timings are local defaults and explicit presets still take precedence', () => {
  const other = 'centro-sur-fray-luis'
  const original = readPreset(new URLSearchParams('seed=71&density=45'), other).settings
  const local = switchPreset(other, centroSur, original)
  assert.deepEqual(local, {...original, speedLimit: 40, avenueGreen: 17, crossGreen: 17, yellow: 3, schedule: undefined})
  assert.deepEqual(switchPreset(centroSur, other, local), {...original, schedule: undefined})
  const empty = readPreset(new URLSearchParams(), centroSur).settings
  assert.deepEqual(empty, new TrafficSimulation(centroSur).settings)
  const params = new URLSearchParams('avenueGreen=26&crossGreen=18&yellow=4')
  const {settings} = readPreset(params, centroSur)
  assert.deepEqual(new TrafficSimulation(centroSur, settings).settings,
    {...empty, avenueGreen: 26, crossGreen: 18, yellow: 4})
})

test('a city-wide CSV aligns different compass bearings and leaves missing approaches blank', () => {
  const runs = siteIds.map(id => result(new TrafficSimulation(id), 'fixed'))
  const [keys, ...rows] = comparisonCSV(runs).split('\r\n').map(row => row.split(','))
  assert.equal(rows.length, siteIds.length)
  assert.ok(rows.every(row => row.length === keys.length))
  const sw = keys.indexOf('avenue_from_sw_left')
  const west = keys.indexOf('avenue_from_w_left')
  assert.equal(rows[siteIds.indexOf(centroSur)][sw], '0')
  assert.equal(rows[siteIds.indexOf(centroSur)][west], '')
  assert.equal(rows[siteIds.indexOf('constituyentes-pasteur')][sw], '')
  assert.equal(rows[siteIds.indexOf('constituyentes-pasteur')][west], '0')
})

test('editing a schedule preserves the warmup and arrival stream and changes the phase order', () => {
  const schedule = '4-11_2-9_1-15_3-7'
  const sim = new TrafficSimulation(centroSur, {schedule})
  const standard = new TrafficSimulation(centroSur)
  assert.deepEqual(sim.metrics(), standard.metrics())
  assert.deepEqual(sim.observe()[0].approaches, standard.observe()[0].approaches)
  const url = presetURL(new URL('https://example.org'), centroSur, sim.settings, 'fixed', 200)
  const restored = readPreset(url.searchParams, centroSur)
  assert.deepEqual(restored.settings, sim.settings)
  const replay = new TrafficSimulation(centroSur, restored.settings)
  for (let i = 0; i < HZ * 200; i++) {
    sim.step()
    standard.step()
    replay.step()
  }
  const run = result(sim, 'fixed'), baseline = result(standard, 'fixed')
  assert.ok(sameDemand(run, baseline))
  assert.notEqual(planKey(run), planKey(baseline))
  assert.deepEqual(run.metrics, replay.metrics())
  assert.ok(csvRow(run).line.includes(schedule))

  sim.settings.density = 0
  sim.reset(42, 0)
  const order = [], ticks = [0, 0, 0, 0]
  for (let i = 0; i < HZ * (11 + 9 + 15 + 7 + 4 * 4); i++) {
    const state = sim.observe()[0]
    if (state.stage === 'green') {
      if (!ticks[state.phaseIndex]++) order.push(state.approaches.find(a => a.lamp === 'green')!.from)
    }
    sim.step()
  }
  assert.deepEqual(order, ['S', 'N', 'SW', 'NE'])
  assert.deepEqual(ticks, [11, 9, 15, 7].map(t => t * HZ))
})

test('invalid schedules cannot remove a movement or duplicate an approach', () => {
  for (const schedule of ['1-20_1-20_3-15_4-15', '1-20_2-20', '1-4_2-25_3-32_4-40',
    '1-26_2-18_3-181_4-18', '1-18_2-12_3-14_5-22', 'not-a-plan']) {
    assert.throws(() => new TrafficSimulation(centroSur, {schedule}), RangeError)
    assert.equal(readPreset(new URLSearchParams({schedule}), centroSur).settings.schedule, undefined)
  }
})

test('every protected turn has a single green approach, a connecting lane and a service phase', () => {
  for (const id of siteIds) {
    const {plan, approaches, lanes} = network(id)
    for (const p of plan) {
      const green = approaches.filter(a => serves(p, a.axis, a.dir))
      assert.ok(green.length > 0)
      if (p.left) {
        assert.equal(green.length, 1)
        assert.ok(green[0].left)
      }
    }
    for (const a of approaches) {
      const incoming = lanes.filter(l => l.axis === a.axis && l.dir === a.dir)
      assert.ok(plan.some(p => serves(p, a.axis, a.dir)))
      assert.equal(a.left, incoming.some(l => !!l.stops[0].left))
      if (a.left) {
        const left = incoming[0].stops[0].left!
        assert.equal(left.lane.index, 0)
        assert.notEqual(left.lane.axis, a.axis)
        assert.ok(plan.some(p => serves(p, a.axis, a.dir, true)))
      }
    }
  }
})

for (const policy of ['fixed', 'camera', 'actuated', 'wait', 'custom'] as const) {
  test('Cerro Blanco / ' + policy + ' serves one approach and clears long turns before switching', () => {
    const sim = new TrafficSimulation(centroSur, {
      seed: 17, density: 95, heavy: 90, turns: 90, leftTurns: 100, avenueGreen: 8, crossGreen: 8,
    }, controllers[policy])
    const seen = new Set<string>()
    let tailTicks = 0, entries = 0, lefts = 0
    for (let i = 0; i < 200 * HZ; i++) {
      const wasInside = new Set(sim.vehicles.filter(v => v.passing).map(v => v.id))
      const before = sim.signals[0].index
      const occupied = sim.vehicles.some(v => v.passing || v.clearing !== undefined)
      sim.step()
      const signal = sim.signals[0]
      const [state] = sim.observe()
      if (signal.index !== before) assert.equal(occupied, false)
      const lit = state.approaches.filter(a => a.lamp !== 'red')
      assert.equal(lit.length, signal.stage === 'clearance' ? 0 : 1)
      for (const a of state.approaches) assert.equal(a.leftLamp, a.lamp)
      if (signal.stage === 'green') seen.add(lit[0].from)
      for (const v of sim.vehicles) {
        if (v.clearing !== undefined) {
          tailTicks++
          assert.equal(state.occupied, true)
        }
        if (!v.passing) continue
        const current = state.phases[state.phaseIndex]
        assert.equal(current.axis, v.lane.axis)
        assert.equal(current.dir, v.lane.dir)
        if (!wasInside.has(v.id)) {
          assert.notEqual(light(signal, v.lane.axis, v.lane.dir, v.turn?.side === 'left'), 'red')
          entries++
          if (v.turn?.side === 'left') lefts++
        }
      }
      assert.equal(state.served.queued + state.waiting.queued, state.avenue.queued + state.cross.queued)
    }
    assert.deepEqual(seen, new Set(['SW','NE','N','S']))
    assert.ok(tailTicks > 0 && lefts > 0)
    const m = sim.metrics()
    assert.equal(m.passed, entries)
    assert.equal(m.byApproach.reduce((n, a) => n + a.left, 0), lefts)
    for (const a of m.byApproach) assert.ok(a.left > 0)
    for (const [i, axis] of ['avenue','cross'].entries()) {
      const total = m.byApproach.filter(a => a.axis === axis).reduce((n, a) => n + a.left + a.through + a.right, 0)
      assert.equal(total, m.byRoad[i].vehicles)
    }
  })
}

test('Pasteur through green keeps left turns stopped until their own arrow', () => {
  const sim = new TrafficSimulation('constituyentes-pasteur', {leftTurns: 100, density: 100, turnGreen: 7})
  sim.reset(42, 0)
  let greenTicks = 0, throughEntries = 0, turnEntries = 0
  for (let i = 0; i < 60 * HZ; i++) {
    const s = sim.signals[0]
    if (s.index === 0 && s.stage === 'green') {
      for (const dir of [1, -1] as const) {
        assert.equal(light(s, 'avenue', dir), 'green')
        assert.equal(light(s, 'avenue', dir, true), 'red')
      }
    }
    if (s.index === 1 && s.stage === 'green') greenTicks++
    const old = sim.metrics().passed
    sim.step()
    const delta = sim.metrics().passed - old
    if (s.index === 0) {
      throughEntries += delta
      assert.ok(sim.metrics().byApproach.every(a => !a.left))
    } else if (s.index === 1) {
      turnEntries = sim.metrics().byApproach.find(a => a.from === 'E')!.left
      assert.equal(sim.metrics().byApproach.find(a => a.from === 'W')!.left, 0)
    }
  }
  assert.equal(greenTicks, 7 * HZ)
  assert.ok(throughEntries > 0 && turnEntries > 0)
})

test('mapped restrictions prevent unsupported turns and wrong-way approaches', () => {
  for (const id of ['constituyentes-20-noviembre', 'constituyentes-plateros', 'zaragoza-corregidora'] as const) {
    assert.ok(network(id).approaches.filter(a => a.axis === 'avenue').every(a => !a.left))
  }
  const zc = network('zaragoza-corregidora').approaches
  assert.deepEqual(zc.filter(a => a.axis === 'cross').map(a => a.dir), [-1])
  const zp = network('zaragoza-pasteur').approaches.filter(a => a.axis === 'cross')
  assert.ok(zp[0].through && !zp[0].left && !zp[0].right)
  assert.ok(!zp[1].through && zp[1].left && zp[1].right)
  for (const leftTurns of [0, 100]) {
    const sim = new TrafficSimulation('zaragoza-pasteur', {leftTurns, density: 95, turns: 100})
    for (let i = 0; i < 125 * HZ; i++) sim.step()
    const south = sim.metrics().byApproach.find(a => a.from === 'S')!
    assert.equal(south.through, 0)
    assert.ok(leftTurns ? south.left > 0 && !south.right : south.right > 0 && !south.left)
  }
})

test('backtests hash turn choices and export approach counts and lamps', () => {
  const runs = [0, 100, 100].map((leftTurns, i) => {
    const sim = new TrafficSimulation(centroSur, {leftTurns, model: 'poisson'}, i === 2 ? controllers.wait : controllers.fixed)
    for (let i = 0; i < 100 * HZ; i++) sim.step()
    const run = result(sim, i === 2 ? 'wait' : 'fixed')
    const {header, line} = csvRow(run, sim.observe())
    assert.ok(header.includes('avenue_from_sw_left') && header.includes('cross_from_n_left_lamp'))
    assert.equal(header.split(',').length, line.split(',').length)
    return run
  })
  assert.equal(runs[0].metrics.offered, runs[1].metrics.offered)
  assert.notEqual(runs[0].metrics.demandId, runs[1].metrics.demandId)
  assert.ok(!sameDemand(runs[0], runs[1]))
  assert.ok(sameDemand(runs[1], runs[2]))
})

test('the long vehicle body clears adjacent lanes while turning at Cerro Blanco', () => {
  const sim = new TrafficSimulation(centroSur, {
    density: 95, heavy: 65, headway: 1.1, turns: 65, leftTurns: 75, sideDemand: 135,
  })
  let buses = 0
  for (let i = 0; i < 90 * HZ; i++) {
    sim.step()
    const boxes = sim.vehicles.filter(v => Math.abs(v.position) < 34).map(v => {
      const {x, y, angle} = vehiclePose(v)
      const c = Math.cos(angle), s = Math.sin(angle)
      const axes = [[c, s, v.length / 2], [-s, c, models[v.kind].width / 2]]
      return {x, y, axes, v}
    })
    for (const a of boxes) {
      if (a.v.kind !== 'bus' || (!a.v.turn && !a.v.clearing)) continue
      buses++
      for (const b of boxes) {
        const dx = b.x - a.x, dy = b.y - a.y
        if (a === b || dx*dx + dy*dy > 128) continue
        // Two rectangles are disjoint if their projections separate on any body axis.
        const gap = [...a.axes, ...b.axes].some(([x, y]) => {
          const extent = (box: typeof a) => box.axes.reduce((n,[u,v,r]) => n + Math.abs(x*u + y*v)*r, 0)
          return Math.abs(x*dx + y*dy) >= extent(a) + extent(b) - 0.025
        })
        assert.ok(gap, 'Overlapping bodies at ' + sim.time)
      }
    }
  }
  assert.ok(buses > 0)
})
