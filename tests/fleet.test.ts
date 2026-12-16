import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { appearance, catalog, finishes } from '../src/render/fleet/catalog.ts'
import { buildMesh } from '../src/render/fleet/body.ts'
import { material, stride } from '../src/render/fleet/mesh.ts'
import { cameraTraffic } from '../src/render/cameras.ts'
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
    for (let i = 0; i < count; i++) {
      for (let k = 0; k < 3; k++) coords[i*3+k] = vertices[i*stride+k]
      ground = Math.min(ground,coords[i*3+2])
      materials.add(vertices[i*stride+6])
    }
    assert.equal(ground,0,model.name)
    for (const mat of [material.paint,material.screen,material.rim,material.headlight,material.blinker,material.brake]) {
      assert.ok(materials.has(mat),model.name)
    }
    shapes.add(createHash('sha256').update(coords).digest('hex'))
  }
  assert.equal(shapes.size,catalog.length)
})

test('all catalog models and finishes occur in seeded traffic', () => {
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
  assert.deepEqual(seen,new Set(catalog.map(d => d.name)))
  assert.deepEqual(colors,new Set(finishes))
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
