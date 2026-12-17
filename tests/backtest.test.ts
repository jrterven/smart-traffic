import assert from 'node:assert/strict'
import { test } from 'node:test'
import { advanceTrial, compare, comparableRuns, comparisonRows, planKey, controllers, durationTicks, result, sameDemand } from '../src/sim/backtest.ts'
import { arrivalGap, demandMultiplier, trafficModels } from '../src/sim/demand.ts'
import { comparisonCSV, csvRow } from '../src/sim/export.ts'
import { HZ } from '../src/sim/signals.ts'
import { defaults, TrafficSimulation } from '../src/sim/simulation.ts'
import type { ScenarioId } from '../src/sim/network.ts'

function batch(site: ScenarioId, seconds: number) {
  const task = compare(site, defaults, seconds)
  let chunk = task.next()
  while (!chunk.done) chunk = task.next()
  return chunk.value
}

test('rates reproduce regular headways, Poisson gaps, bursts, peaks and events', () => {
  const main = {axis: 'avenue', dir: 1} as const
  const side = {axis: 'cross', dir: 1} as const
  assert.equal(arrivalGap('regular', 0.82), 1)
  assert.equal(arrivalGap('poisson', 0.5), Math.log(2))
  assert.equal(demandMultiplier('rush', main, 0), 0.5)
  assert.equal(demandMultiplier('rush', main, 150), 1.5)
  assert.equal(demandMultiplier('rush', side, 150), 1)
  assert.equal(demandMultiplier('event', side, 29.95), 1)
  assert.equal(demandMultiplier('event', side, 30), 3)
  assert.equal(demandMultiplier('event', side, 90), 1)
  assert.equal(demandMultiplier('platoons', main, 0), 3.4)
  assert.equal(demandMultiplier('platoons', side, 0), 0.2)
  assert.equal(demandMultiplier('platoons', main, -1), 0.2)
})

for (const model of trafficModels) {
  test(model + ' reproduces the offered sequence across plans and replay speeds', () => {
    const a = new TrafficSimulation('constituyentes-pasteur', {model, seed: 0})
    const b = new TrafficSimulation('constituyentes-pasteur', {model, seed: 0, avenueGreen: 6, crossGreen: 10, yellow: 2}, controllers.wait)
    assert.deepEqual(a.metrics(), b.metrics())
    assert.equal(a.metrics().passed, 0)
    const limit = durationTicks(125.35)
    for (let i = 0; i < limit; i++) {
      a.step()
      b.step()
      if (i % HZ === 0) {
        assert.equal(a.metrics().offered, b.metrics().offered)
        assert.equal(a.metrics().demandId, b.metrics().demandId)
      }
    }
    const first = result(a, 'fixed')
    assert.ok(sameDemand(first, result(b,'wait')))
    assert.ok(first.metrics.passed > 0)
    a.reset()
    while (!advanceTrial(a, limit, 103)) assert.ok(a.time < 125.35)
    assert.deepEqual(first, result(a, 'fixed'))
    a.reset(1)
    advanceTrial(a, limit, limit)
    assert.notEqual(first.metrics.demandId, a.metrics().demandId)
  })
}

for (const id of ['central', 'zaragoza-pasteur', 'ejercito-acordada', 'market'] as const) {
  test(id + ' meters each crossing on its incoming road and deduplicates vehicles', () => {
    const sim = new TrafficSimulation(id, {turns: 100, density: 70})
    const entries = new Set<string>(), unique = new Set<number>()
    const perRoad = sim.metrics().byRoad.map(() => new Set<number>())
    const perJunction = sim.metrics().byJunction
    let before = new Set(sim.vehicles.filter(v => v.passing).map(v => v.id))
    for (let n = 0; n < HZ * 140; n++) {
      sim.step()
      const inside = new Set<number>()
      for (const v of sim.vehicles) {
        if (!v.passing) continue
        inside.add(v.id)
        if (before.has(v.id)) continue
        const j = v.passing.id
        unique.add(v.id)
        entries.add(v.id + '/' + j)
        perJunction[j][v.lane.axis]++
        perRoad[v.lane.axis === 'avenue' ? 0 : j + 1].add(v.id)
      }
      before = inside
    }
    const m = sim.metrics()
    assert.equal(m.passed, unique.size)
    assert.equal(m.crossings, entries.size)
    assert.deepEqual(m.byRoad.map(r => r.vehicles), perRoad.map(set => set.size))
    assert.deepEqual(m.byJunction, perJunction)
    assert.equal(m.byRoad.reduce((sum, r) => sum + r.crossings, 0), m.crossings)
    if (perJunction.length > 1) assert.ok(m.crossings > m.passed)
    else assert.equal(m.passed, m.crossings)
    m.byJunction[0].avenue = -1
    assert.ok(sim.metrics().byJunction[0].avenue >= 0)
  })
}

test('manual stop at a fractional time matches the replay and CSV export', () => {
  const sim = new TrafficSimulation('central')
  advanceTrial(sim, Infinity, 723)
  const manual = result(sim, 'fixed', true)
  const results = batch('central', manual.metrics.time)
  assert.deepEqual(manual.metrics, results[0].metrics)
  assert.equal(manual.metrics.time, 36.15)
  assert.deepEqual(results.map(r => r.policy), ['fixed','camera','actuated','wait','wave','custom'])
  assert.equal(comparableRuns(manual, [...results, ...batch('central', 36)]).length, 6)
  assert.equal(comparableRuns(manual, batch('market', 36.15)).length, 1)
  const csv = comparisonCSV(results).split('\r\n')
  assert.equal(csv.length, 7)
  assert.ok(csv[0].includes('road5_vehicles'))
  assert.ok(csv[0].includes('j4_avenue'))
  assert.ok(csv.every(row => row.split(',').length === csv[0].split(',').length))
  assert.ok(csvRow(manual, sim.observe()).header.includes('j4_queue'))
  assert.deepEqual(batch('zaragoza-pasteur', 5).map(r => r.policy), ['fixed','camera','actuated','wait','custom'])
  for (const invalid of [0, -1, NaN, 0.013, Infinity]) assert.throws(() => durationTicks(invalid))
})

test('custom controllers can reset private state and use a zero-demand comparison', () => {
  let n = 9
  const task = compare('garden', {...defaults, density: 0}, 3, {
    name: 'Test', reset: () => { n = 0 }, fn: () => { n++; return 'cross' },
  })
  let part = task.next()
  while (!part.done) part = task.next()
  assert.equal(n, 3 * HZ * 4)
  assert.equal(part.value.at(-1)?.customName, 'Test')
  assert.ok(part.value.every(run => run.metrics.passed === 0 && run.metrics.offered === 0))
})

test('replay links preserve traffic, policy and manually stopped times', async () => {
  const {presetURL, readPreset} = await import('../src/preset.ts')
  const settings = {...defaults, model: 'event' as const, density: 0, headway: 2.2, seed: 2147483647, heavy: 62}
  const base = new URL('https://example.org/traffic/?lang=es')
  const url = presetURL(base, 'market', settings, 'wave', 783.15)
  assert.deepEqual(readPreset(url.searchParams, 'market'), {settings, policy: 'wave', seconds: 783.15})
  assert.equal(url.searchParams.get('lang'), 'es')
  const bad = readPreset(new URLSearchParams('model=other&seed=-1&density=101&seconds=NaN&controller=wave'), 'constituyentes-pasteur')
  assert.deepEqual(bad, {settings: {...defaults,flashingGreen:2}, policy: 'fixed', seconds: 300})
})

test('fixed baselines stay paired after another timing plan is saved or selected', () => {
  function trial(seconds: number) {
    const job = compare('cerro-blanco-fray-luis',
      {...defaults, speedLimit:40, seed:42, density:20, avenueGreen:seconds, crossGreen:seconds},
      50,undefined,['fixed','camera'])
    let step = job.next()
    while (!step.done) step = job.next()
    return step.value
  }
  const [fixed17,camera17] = trial(17)
  const [fixed8,camera8] = trial(8)
  const history = [fixed8,camera8,fixed17,camera17]
  const rows = comparableRuns(camera17,history)
  assert.deepEqual(rows,[fixed17,camera17,fixed8,camera8])
  assert.deepEqual(rows.map(r=>r.metrics.passed),[18,22,25,25])
  assert.deepEqual(comparisonRows(rows).map(r=>r.delta),[0,4,0,0])
  assert.equal(comparisonRows(rows,planKey(fixed8))[1].delta,-3)
  assert.equal(comparisonRows([camera17,fixed8])[0].delta,undefined)
  for (const overrides of [{yellow:4},{schedule:'2-17_1-17_3-17_4-17'}]) {
    const other = {...fixed17,settings:{...fixed17.settings,...overrides}}
    assert.equal(comparisonRows([camera17,other])[0].baseline,undefined)
  }
})

test('saving unchanged phases keeps the fixed reference and deduplicates matching runs', () => {
  const site = 'cerro-blanco-fray-luis'
  const settings = {density:20,seed:42,flashingGreen:0}
  function trial(policy: 'fixed' | 'camera', schedule?: string) {
    const sim = new TrafficSimulation(site,{...settings,schedule},controllers[policy])
    advanceTrial(sim,50 * HZ,50 * HZ)
    return result(sim,policy)
  }
  const saved = trial('fixed','1-17_2-17_3-17_4-17')
  const fixed = trial('fixed')
  const camera = trial('camera')
  assert.deepEqual(saved.metrics,fixed.metrics)
  assert.ok(sameDemand(saved,camera))
  const rows = comparableRuns(camera,[saved,fixed])
  assert.deepEqual(rows,[saved,camera])
  assert.equal(comparisonRows(rows)[1].delta,4)
  assert.equal(comparisonRows([camera,saved],planKey(fixed))[0].baseline,saved)
  assert.notEqual(planKey(saved),planKey(trial('fixed','1-17_2-17_3-18_4-17')))
})

test('timing keys use the active green duration of each protected turn', () => {
  const fixed = result(new TrafficSimulation('constituyentes-pasteur',{
    avenueGreen:30, crossGreen:20, turnGreen:9,
  }),'fixed')
  const saved = {...fixed,settings:{...fixed.settings,turnGreen:16,schedule:'1-30_2-9_3-9_4-20'}}
  assert.equal(planKey(saved),planKey(fixed))
  assert.notEqual(planKey(saved),planKey({...fixed,settings:{...fixed.settings,turnGreen:10}}))
})
