import assert from 'node:assert/strict'
import {test} from 'node:test'
import {cameraDetections} from '../src/render/detections.ts'
import {presetURL, readPreset} from '../src/preset.ts'
import {advanceTrial, compare, controllers, durationTicks, result, sameDemand} from '../src/sim/backtest.ts'
import {comparisonCSV} from '../src/sim/export.ts'
import type {Axis, Direction, ScenarioId} from '../src/sim/network.ts'
import {ALL_RED, HZ, MIN_GREEN} from '../src/sim/signals.ts'
import {models, TrafficSimulation} from '../src/sim/simulation.ts'

const centro = 'cerro-blanco-fray-luis'

function empty(site: ScenarioId = centro, schedule?: string) {
  const sim = new TrafficSimulation(site, {density:0, schedule}, controllers.camera)
  sim.reset(42,0)
  return sim
}

function add(sim: TrafficSimulation, axis: Axis, dir: Direction, gap = 1, speed = 0, index = 0) {
  const lane = sim.network.lanes.find(l => l.source && l.axis === axis && l.dir === dir && l.index === index)!
  const length = models.car.length
  const position = lane.stops[0].at - gap - length/2
  sim.vehicles.push({id:sim.vehicles.length, lane, kind:'car', paint:0, length, speed,
    distance:0, factor:1, previous:position, position, braking:false, wait:0, next:0, turnAt:-1})
}

function decision(sim: TrafficSimulation, seconds = MIN_GREEN) {
  sim.signals[0].ticks = seconds*HZ-1
  return sim.controller(sim.observe()[0])
}

test('a stopped car on the opposite red of the same road requests the next phase after the minimum', () => {
  const sim = empty()
  add(sim,'avenue',-1)
  assert.deepEqual(cameraDetections(sim).map(c=>c.count),[0,1,0,0])
  const until = (seconds: number) => advanceTrial(sim,seconds*HZ,seconds*HZ)
  until(MIN_GREEN-1/HZ)
  assert.equal(sim.signals[0].stage,'green')
  until(MIN_GREEN)
  assert.equal(sim.observe()[0].flashingRemaining,2)
  const end = MIN_GREEN + sim.settings.flashingGreen
  until(end-1/HZ)
  assert.equal(sim.signals[0].stage,'green')
  until(end)
  assert.equal(sim.signals[0].stage,'yellow')
  until(end+sim.settings.yellow)
  assert.equal(sim.signals[0].stage,'clearance')
  until(end+sim.settings.yellow+ALL_RED)
  assert.equal(sim.signals[0].stage,'green')
  assert.equal(sim.signals[0].index,1)
})

test('camera control requires a visible queue for early release and holds an empty network', () => {
  const sim = empty()
  assert.equal(decision(sim,32),'avenue')
  add(sim,'cross',1,95)
  assert.equal(decision(sim),'avenue')
  sim.vehicles = []
  add(sim,'cross',1,15,1)
  assert.equal(decision(sim),'avenue')
  sim.vehicles[0].speed = 0
  assert.equal(decision(sim,5.25),'avenue')
  assert.equal(decision(sim,5.5),'next')
})

test('an arrival beyond the 45 m lane detector holds green until the phase limit', () => {
  const sim = empty()
  add(sim,'avenue',1,57,6)
  add(sim,'cross',1)
  assert.equal(sim.observe()[0].served.approaching,0)
  assert.equal(cameraDetections(sim)[0].count,1)
  assert.equal(decision(sim),'avenue')
  assert.equal(decision(sim,17),'next')
})

test('paired greens cover both directions and a stopped queue can request a protected arrow', () => {
  const sim = empty('constituyentes-pasteur')
  add(sim,'avenue',-1)
  add(sim,'cross',1)
  assert.equal(decision(sim),'avenue')
  sim.vehicles.pop()
  assert.equal(decision(sim,sim.settings.avenueGreen),'next')
})

test('custom schedules set the competing demand limit for the active direction', () => {
  const sim = empty(centro,'4-9_2-10_1-11_3-14')
  add(sim,'cross',-1,12,3)
  add(sim,'avenue',1)
  assert.equal(decision(sim,8.5),'cross')
  assert.equal(decision(sim,9),'next')
})

test('headless camera comparison matches seeded playback, reset, replay link and CSV', () => {
  const sim = new TrafficSimulation(centro,{density:20,seed:42},controllers.camera)
  const seconds = 60.15
  const ticks = durationTicks(seconds)
  while (!advanceTrial(sim,ticks,17)) cameraDetections(sim)
  const playback = result(sim,'camera')
  sim.reset()
  advanceTrial(sim,ticks,ticks)
  assert.deepEqual(result(sim,'camera'),playback)
  const job = compare(centro,sim.settings,seconds)
  let step = job.next()
  while (!step.done) step = job.next()
  const [fixed, camera] = step.value
  assert.equal(fixed.policy,'fixed')
  assert.ok(sameDemand(camera,fixed))
  assert.deepEqual(camera,playback)
  assert.notDeepEqual(camera.metrics,fixed.metrics)
  const link = presetURL(new URL('https://example.org'),centro,sim.settings,'camera',seconds)
  assert.deepEqual(readPreset(link.searchParams,centro),{policy:'camera',settings:sim.settings,seconds})
  assert.match(comparisonCSV(step.value),/,camera,/)
})

test('a red arrow only accepts stopped vehicles in lanes connected to that turn', () => {
  for (const site of ['constituyentes-pasteur','constituyentes-corregidora'] as const) {
    const sim = empty(site)
    const limit = sim.settings.avenueGreen
    add(sim,'avenue',1,1,0,1)
    const lane = sim.vehicles[0].lane
    assert.equal(lane.stops[0].left,undefined)
    assert.equal(cameraDetections(sim)[0].detections[0].laneId,lane.id)
    assert.equal(decision(sim,limit),'avenue')
    add(sim,'avenue',1,1,0.5)
    assert.ok(sim.vehicles[1].lane.stops[0].left)
    assert.equal(decision(sim,limit),'avenue')
    sim.vehicles[1].speed = 0
    assert.equal(decision(sim,limit),'next')
  }
})

test('a quiet approach holds past its limit until a visible competitor arrives', () => {
  const sim = empty()
  advanceTrial(sim,60*HZ,60*HZ)
  assert.equal(sim.signals[0].ticks,60*HZ)
  add(sim,'cross',1,22,4)
  advanceTrial(sim,60.5*HZ,HZ)
  assert.equal(sim.observe()[0].flashingRemaining,2)
  advanceTrial(sim,62.5*HZ,2*HZ)
  assert.equal(sim.signals[0].stage,'yellow')
})

test('a corridor shares positions within a tick without carrying decisions across runs', () => {
  const sim = new TrafficSimulation('central',{density:60,seed:42},controllers.camera)
  const end = 15*HZ
  advanceTrial(sim,end,end)
  const first = sim.metrics()
  sim.reset()
  while (!advanceTrial(sim,end,7)) cameraDetections(sim,1)
  assert.deepEqual(sim.metrics(),first)
})
