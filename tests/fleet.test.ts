import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { appearance, catalog, finishes, qrobus, transitBlue } from '../src/render/fleet/catalog.ts'
import { buildMesh } from '../src/render/fleet/body.ts'
import { material, stride } from '../src/render/fleet/mesh.ts'
import { cameraTraffic } from '../src/render/cameras.ts'
import { fleetPose } from '../src/render/fleet/traffic.ts'
import { coordinates, scenarios } from '../src/sim/network.ts'
import type { ScenarioId } from '../src/sim/network.ts'
import { DT, HZ } from '../src/sim/signals.ts'
import { models, TrafficSimulation } from '../src/sim/simulation.ts'

const site = 'cerro-blanco-fray-luis'

test('each fleet entry has unique 3D geometry before paint is applied', () => {
  assert.ok(catalog.filter(d => d.kind === 'car' || d.kind === 'suv').length >= 100)
  assert.equal(new Set(catalog.map(d => d.name)).size, catalog.length)
  const shapes = new Set<string>()
  for (const model of catalog) {
    assert.ok(model.length <= models[model.kind].length + 1e-8)
    assert.ok(model.width <= models[model.kind].width + 1e-8)
    assert.ok(model.back < model.roofBack && model.roofBack < model.roofFront && model.roofFront < model.front)
    const { vertices, indices } = buildMesh(model)
    const count = vertices.length / stride
    assert.ok(Number.isInteger(count) && count < 65536, model.name)
    assert.ok(indices.length % 3 === 0 && indices.every(i => i >= 0 && i < count))
    assert.ok(vertices.every(Number.isFinite), model.name)
    const coords = new Float32Array(count*3)
    const materials = new Set<number>()
    let ground = Infinity
    let nose = -Infinity
    for (let i = 0; i < count; i++) {
      for (let k = 0; k < 3; k++) coords[i*3+k] = vertices[i*stride+k]
      ground = Math.min(ground,coords[i*3+2])
      nose = Math.max(nose,coords[i*3])
      materials.add(vertices[i*stride+6])
    }
    assert.equal(ground,0,model.name)
    assert.ok(Math.abs(nose - model.length / 2) < 0.0001, model.name)
    for (const mat of [material.paint,material.screen,material.rim,material.headlight,material.blinker,material.brake]) {
      assert.ok(materials.has(mat),model.name)
    }
    shapes.add(createHash('sha256').update(coords).digest('hex'))
  }
  assert.equal(shapes.size,catalog.length)
})

test('QroBus roof meets both end panels across the full width', () => {
  const {vertices} = buildMesh(qrobus)
  // Separate patches keep their own normals. Each roof end must have a
  // second copy of every vertex at the same location on the vertical face.
  for (const end of [-1,1]) {
    const rim = new Map<string,number>()
    for (let i=0;i<vertices.length;i+=stride) {
      const x = vertices[i], y = vertices[i+1], z = vertices[i+2], v = vertices[i+8]
      if (v!==0 && v!==1) continue
      if (vertices[i+6] !== material.paint || x*end < qrobus.length/2-0.7 || z < qrobus.height-1e-8) continue
      const key = [x,y,z].map(n=>Math.round(n*1e6)).join(',')
      rim.set(key,(rim.get(key) ?? 0)+1)
    }
    assert.equal(rim.size,33)
    // Corner vertices also meet the side wall.
    for (const [point,count] of rim) assert.ok(count>=2,'unpaired roof vertex '+point)
  }
})

test('the visible bumper and road counters cross together, including partial frames', () => {
  const sim = new TrafficSimulation(site, {seed:42})
  const seen = new Set<string>()
  for (let tick = 0; tick < 90 * HZ; tick++) {
    const before = sim.visibleCounts(1)
    sim.step()
    const {byRoad} = sim.metrics()
    assert.deepEqual(sim.visibleCounts(0), before)
    assert.deepEqual(sim.visibleCounts(1), {avenue:byRoad[0].vehicles, cross:byRoad[1].vehicles})
    for (const f of [0.25, 0.5, 0.75, 1]) {
      const expected = {...before}
      for (const v of sim.vehicles) {
        const stop = v.passing
        if (!stop || v.previous + v.length / 2 >= stop.at) continue
        const {model, x, y, angle} = fleetPose(v, f)
        const bar = coordinates(v.lane, stop.at)
        const dx = x + Math.cos(angle)*model.length/2 - bar.x
        const dy = y + Math.sin(angle)*model.length/2 - bar.y
        if (dx*Math.cos(bar.angle) + dy*Math.sin(bar.angle) >= -1e-9) {
          expected[v.lane.axis]++
          seen.add(model.name)
        }
      }
      assert.deepEqual(sim.visibleCounts(f), expected, 'tick ' + tick + ' at ' + f)
    }
  }
  assert.ok(seen.has('Chevrolet Spark') && seen.has('Isuzu ELF'))
  sim.reset()
  assert.deepEqual(sim.visibleCounts(0), {avenue:0, cross:0})
})

test('each scenario displays the same unique avenue count and cross-street totals as a replay', () => {
  for (const id of Object.keys(scenarios) as ScenarioId[]) {
    const sim = new TrafficSimulation(id, {seed:42})
    for (let i=0; i<60*HZ; i++) {
      const before = sim.visibleCounts(1)
      sim.step()
      const [avenue,...cross] = sim.throughput().byRoad
      assert.deepEqual(sim.visibleCounts(0),before,id)
      assert.deepEqual(sim.visibleCounts(1), {
        avenue:avenue.vehicles, cross:cross.reduce((n,row) => n+row.vehicles,0)
      },id)
    }
  }
})

test('seeded traffic uses the QroBus livery and all standard non-bus models and finishes', () => {
  const seen = new Set<string>(), colors = new Set<number>()
  const sim = new TrafficSimulation(site)
  for (let seed = 1; seed <= 65; seed++) {
    sim.reset(seed)
    for (const v of sim.vehicles) {
      const {model,color} = appearance(v)
      assert.equal(model.kind, v.kind)
      assert.equal(appearance({kind:v.kind, paint:v.paint}).model, model)
      seen.add(model.name)
      colors.add(color)
    }
  }
  const traffic = catalog.filter(d=>d.kind!=='bus' || d===qrobus)
  assert.deepEqual(seen,new Set(traffic.map(d => d.name)))
  assert.deepEqual(colors,new Set([...finishes,transitBlue]))
  assert.equal(catalog.filter(d=>d.kind==='bus' && d!==qrobus).length,4)
})

function recordBusEntries(sim: TrafficSimulation, pending: Set<number>) {
  // New vehicles start at -lane.end and move during the same step. A turn
  // can land upstream of zero, but never at the receiving lane's origin.
  for (const vehicle of sim.vehicles) {
    if (vehicle.kind!=='bus' || vehicle.previous!==-vehicle.lane.end) continue
    const {model,color} = fleetPose(vehicle,0)
    assert.equal(model,qrobus)
    assert.equal(color,transitBlue)
    pending.delete(vehicle.lane.id)
  }
}

test('a bus turning into the avenue cannot stand in for a new arrival in park', () => {
  const sim = new TrafficSimulation('park',{seed:42,heavy:50,sideDemand:100})
  const bus = sim.vehicles.find(v=>v.id===8)!
  assert.equal(bus.kind,'bus')
  assert.equal(bus.lane.id,3)
  assert.ok(bus.position<0 && bus.distance>bus.position+bus.lane.end)
  const pending = new Set([3])
  recordBusEntries(sim,pending)
  assert.ok(pending.has(3))
})

test('every entry lane admits a QroBus at its source', () => {
  for (const id of Object.keys(scenarios) as ScenarioId[]) {
    const sim = new TrafficSimulation(id, {seed:42})
    assert.ok(sim.vehicles.some(v=>v.kind==='bus'),id)
    // Exercise the less busy approaches with a higher heavy-vehicle share.
    sim.settings.heavy = 50
    sim.settings.sideDemand = 100
    sim.reset(42,0)
    const pending = new Set(sim.network.lanes.filter(l=>l.source).map(l=>l.id))
    for (let tick=0; tick<300*HZ && pending.size; tick++) {
      sim.step()
      recordBusEntries(sim,pending)
    }
    assert.deepEqual([...pending],[],id)
    sim.settings.heavy = 0
    sim.reset()
    assert.ok(sim.vehicles.every(v=>v.kind!=='bus'),id)
  }
})

test('wheel travel stays continuous through turns and the reference traffic counts stay unchanged', () => {
  const sim = new TrafficSimulation(site, {seed:42})
  const initial = sim.vehicles.map(appearance)
  let transfers = 0
  for (let i=0; i<90*HZ; i++) {
    const before = new Map(sim.vehicles.map(v => [v.id,{distance:v.distance, lane:v.lane, ...appearance(v)}]))
    sim.step()
    for (const {vehicle:v} of cameraTraffic(sim,0.5)) {
      const last = before.get(v.id)
      if (!last) continue
      assert.ok(Math.abs(v.distance-last.distance-v.speed*DT) < 1e-8)
      const {model,color} = appearance(v)
      assert.equal(model,last.model)
      assert.equal(color,last.color)
      if (v.lane !== last.lane) transfers++
    }
  }
  assert.ok(transfers>0)
  // 90 s, before the 3D fleet was introduced (8a3341a).
  const {demandId,passed,byRoad} = sim.metrics()
  assert.deepEqual([demandId,passed,...byRoad.map(row=>row.vehicles)],['248d1265',59,24,35])
  sim.reset()
  assert.deepEqual(sim.vehicles.map(appearance),initial)
})
