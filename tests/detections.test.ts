import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cameraDetections, detectVehicles, hasDetection } from '../src/render/detections.ts'
import { camerasAt, cameraTraffic, H, project, W } from '../src/render/cameras.ts'
import { buildMesh } from '../src/render/fleet/body.ts'
import { stride } from '../src/render/fleet/mesh.ts'
import { models, TrafficSimulation, type Kind, type Vehicle } from '../src/sim/simulation.ts'
import { type Lane, type ScenarioId, scenarios } from '../src/sim/network.ts'

const centro = 'cerro-blanco-fray-luis'

function car(id: number, lane: Lane, gap = 1, kind: Kind = 'car'): Vehicle {
  const {length} = models[kind]
  const position = lane.stops[0].at - gap - length/2
  return {id,lane,length,position,previous:position,kind,paint:0,speed:0,distance:0,
    factor:1,braking:true,wait:0,next:0,turnAt:-1}
}

test('a stopped queue and an intended turn count only on their incoming signal', () => {
  const sim = new TrafficSimulation(centro)
  const [sw,ne,north,south] = camerasAt(sim.network,0)
  const lanes = sim.network.lanes
  const arriving = lanes.filter(l => l.axis === south.axis && l.dir === south.dir)
  const turning = car(1,arriving.find(l => l.stops[0].turn)!)
  turning.intent = turning.lane.stops[0].turn
  turning.turnAt = 0
  const moving = car(2,arriving[0],14)
  moving.speed = 8
  sim.vehicles = [turning,moving,
    ...[sw,ne,north].map((cam,i) => car(i+3,lanes.find(l => l.axis===cam.axis && l.dir===cam.dir)!)),
    car(6,arriving[1],130)]
  const views = cameraDetections(sim)
  assert.deepEqual(views.map(c=>c.count),[1,1,1,2])
  assert.deepEqual(views[3].detections.map(d=>[d.vehicleId,d.speed]),[[1,0],[2,8]])
  assert.equal(views[3].street,'Fray Luis de León')
  assert.equal(views[3].from,'S')
  const {x,y,model} = cameraTraffic(sim,1)[1]
  const [px,py] = project(south,x,y,model.height/2)
  const box = views[3].detections[1].box
  assert.ok(box.x < px && px < box.x+box.width && box.y < py && py < box.y+box.height)
})

test('the interpolated bumper leaves the count on entry even before a turn', () => {
  const sim = new TrafficSimulation(centro)
  const v = car(11,sim.network.lanes.find(l=>l.stops[0]?.turn)!,0.25)
  v.position += 0.5
  v.next = 1
  v.passing = v.lane.stops[0]
  v.turn = v.passing.turn
  sim.vehicles = [v]
  const count = (f: number) => cameraDetections(sim,0,f).reduce((n,c)=>n+c.count,0)
  assert.equal(count(0.49),1)
  assert.equal(count(0.51),0)
  assert.equal(count(1),0)
  sim.vehicles = []
  assert.deepEqual(cameraDetections(sim).map(c=>c.count),[0,0,0,0])
})

test('foreground traffic can hide an arriving car without being detected itself', () => {
  const sim = new TrafficSimulation('central')
  const cam = camerasAt(sim.network,0)[0]
  const lane = sim.network.lanes.find(l=>l.axis==='avenue' && l.dir===1 && l.index===1)!
  const cross = sim.network.lanes.find(l=>l.axis==='cross')!
  sim.vehicles = [car(1,lane,32),car(2,cross,1,'bus')]
  const [target,bus] = cameraTraffic(sim,1)
  const read = (traffic: typeof target[]) => detectVehicles(cam,traffic,1).map(d=>d.vehicleId)
  assert.deepEqual(read([target]),[1])
  // Put the bus on the same sight line, between the stop bar and the target.
  bus.x = cam.x + (target.x-cam.x)*0.78
  bus.y = cam.y + (target.y-cam.y)*0.78
  assert.equal(hasDetection(cam,[target,bus],false),false)
  assert.equal(hasDetection(cam,[bus,target],false),false)
  assert.deepEqual(read([target,bus]),[])
  assert.deepEqual(read([bus,target]),[])
  bus.y += 16
  assert.equal(hasDetection(cam,[bus,target],false),true)
  assert.deepEqual(read([bus,target]),[1])
  target.y += 200
  assert.deepEqual(read([target]),[])
})

test('successive corridor cameras never claim the same car or one still crossing upstream', () => {
  const sim = new TrafficSimulation('central')
  const v = car(1,sim.network.lanes[1])
  sim.vehicles = [v]
  const seen = () => cameraDetections(sim).filter(c=>c.count).map(c=>c.junction)
  assert.deepEqual(seen(),[0])
  v.passing = v.lane.stops[0]
  v.next = 1
  v.position = v.passing.at + 6
  assert.deepEqual(seen(),[])
  v.position = v.passing.exit + 8
  v.passing = undefined
  assert.deepEqual(seen(),[1])
})

test('replay returns detached per-camera snapshots within the canonical frame at every site', () => {
  for (const id of Object.keys(scenarios) as ScenarioId[]) {
    const sim = new TrafficSimulation(id)
    const before = sim.metrics()
    const frames = cameraDetections(sim)
    const ids = new Set<number>()
    for (const j of sim.network.junctions) {
      const views = cameraDetections(sim,j.id)
      assert.deepEqual(views,frames.filter(c=>c.junction===j.id))
      assert.equal(views.length,camerasAt(sim.network,j.id).length)
      for (const frame of views) {
        assert.equal(frame.count,frame.detections.length)
        for (const {vehicleId,box:{x,y,width,height}} of frame.detections) {
          assert.ok(!ids.has(vehicleId),id)
          ids.add(vehicleId)
          assert.ok(x>=0 && y>=0 && width>0 && height>0 && x+width<=W && y+height<=H)
        }
      }
    }
    const copy = structuredClone(frames)
    frames[0].detections.length = 0
    assert.deepEqual(cameraDetections(sim),copy)
    assert.deepEqual(sim.metrics(),before)
  }
})

test('Centro Sur camera 04 drops the hidden Baleno and keeps the partially visible Forte', () => {
  const sim = new TrafficSimulation(centro,{seed:42})
  const cam = camerasAt(sim.network,0)[3]
  const at = (seconds: number, id: number) => {
    while (sim.time < seconds) sim.step()
    const poses = cameraTraffic(sim,1)
    const target = poses.find(p => p.vehicle.id === id)!
    assert.ok(target)
    assert.equal(detectVehicles(cam,[target],1).length,1)
    return detectVehicles(cam,poses,1).some(d => d.vehicleId === id)
  }
  assert.equal(at(21,87),false)
  assert.equal(at(22,87),false)
  assert.equal(at(24,75),true)
})

test('corridor handoff follows the rendered rear including the spare, independently of physics clearance', () => {
  const sim = new TrafficSimulation('central',{seed:42})
  const cam = camerasAt(sim.network,1)[0]
  const ids = (f: number) => detectVehicles(cam,cameraTraffic(sim,f),f).map(d => d.vehicleId)
  while (sim.ticks < 23) sim.step()
  const before = ids(1)
  const {vehicle:v,model} = cameraTraffic(sim,1).find(p => p.vehicle.id === 58)!
  assert.equal(model.name,'Suzuki Jimny')
  const {vertices} = buildMesh(model)
  const rear = Math.min(...vertices.filter((_,i) => i%stride === 0))
  assert.ok(rear < -model.length/2)
  const exit = v.passing!.exit
  assert.ok(!before.includes(v.id))
  const detected = () => hasDetection(cam,cameraTraffic(sim,1).filter(p => p.vehicle===v),false)
  assert.equal(detected(),false)
  sim.step()
  const clearance = (exit + model.length/2 - rear - v.length/2 - v.previous)/(v.position-v.previous)
  assert.ok(clearance > 0 && clearance < 1)
  assert.deepEqual(ids(0),before)
  assert.ok(!ids(clearance-0.001).includes(v.id))
  assert.ok(ids(clearance+0.001).includes(v.id))
  assert.equal(detected(),true)
  sim.step()
  assert.ok(v.passing)
  assert.ok(ids(1).includes(v.id))
  sim.step()
  assert.equal(v.passing,undefined)
  assert.ok(ids(0).includes(v.id))
})

test('visibility queries agree with full boxes and speed filters at every junction', () => {
  for (const id of Object.keys(scenarios) as ScenarioId[]) {
    const sim = new TrafficSimulation(id)
    const poses = cameraTraffic(sim,1)
    for (const j of sim.network.junctions) for (const cam of camerasAt(sim.network,j.id)) {
      const detected = detectVehicles(cam,poses,1,true)
      assert.equal(hasDetection(cam,poses,true),detected.length > 0,id)
      assert.equal(hasDetection(cam,poses,true,(_,speed) => speed < 0.5),
        detected.some(d => d.speed < 0.5),id)
    }
  }
})
