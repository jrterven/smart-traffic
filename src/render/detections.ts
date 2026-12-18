import type { TrafficSimulation, Vehicle } from '../sim/simulation.ts'
import { cameraDepth, camerasAt, cameraTraffic, H, W, type Camera } from './cameras.ts'
import { rasterizeOwners, renderedLength } from './fleet/software.ts'
import { cameraInstance, type FleetPose } from './fleet/traffic.ts'

// Match the simulation's entry event, including the frame within a step
// when the bumper crosses. A pending turn still belongs to its source.
function approaching(cam: Camera, {vehicle:v, model}: FleetPose, fraction: number) {
  if (v.lane.axis !== cam.axis || v.lane.dir !== cam.dir || v.clearing) return false
  const center = v.previous + (v.position - v.previous) * fraction
  const front = center + v.length/2
  // Physics can still reserve the crossing after a shorter mesh has left it.
  // Keep the source stop only until entry, or while turning out of this lane.
  const index = v.passing && (v.turn || front < v.passing.at) ? v.next-1 : v.next
  const stop = v.lane.stops[index]
  if (stop?.id !== cam.junction || front >= stop.at) return false
  const previous = v.lane.stops[index-1]
  return !previous || front - renderedLength(model) > previous.exit
}

const w = W / 2, h = H / 2
const minimumSamples = 4

// Signal control only needs to know whether one qualifying vehicle is
// visible. Keep every occluder in the depth pass, but skip box construction
// and stop scanning as soon as one vehicle meets the overlay threshold.
export function hasDetection(cam: Camera, traffic: FleetPose[], blink: boolean,
    qualifies?: (laneId: number, speed: number) => boolean) {
  const visible = traffic.filter(p => cameraDepth(cam,p) !== undefined)
  const eligible = visible.map(p =>
    approaching(cam,p,1) && (!qualifies || qualifies(p.vehicle.lane.id,p.vehicle.speed)))
  if (!eligible.some(Boolean)) return false
  const owners = rasterizeOwners(visible.map(p => cameraInstance(p,1,blink)), cam)
  const samples = new Uint8Array(visible.length)
  for (let i = 0; i < owners.length; i++) {
    const index = owners[i] - 1
    if (index >= 0 && eligible[index] && ++samples[index] >= minimumSamples) return true
  }
  return false
}

export function detectVehicles(cam: Camera, traffic: FleetPose[], fraction: number, blink = false) {
  const visible = traffic.filter(p => cameraDepth(cam,p) !== undefined)
  return detectVisible(cam,visible,fraction,blink)
}

// The owner indices refer to the visible poses in draw order.
export function detectVisible(cam: Camera, visible: FleetPose[], fraction: number, blink: boolean,
    captured?: Uint32Array) {
  const candidates: Vehicle[] = []
  const ids = visible.map(p => approaching(cam,p,fraction) ? candidates.push(p.vehicle) : 0)
  if (!candidates.length) return []
  // Crossing and departing vehicles participate in the depth pass too.
  const owners = captured ?? rasterizeOwners(visible.map(p => cameraInstance(p,fraction,blink)), cam)
  const bounds = candidates.map(() => ({left:w, top:h, right:-1, bottom:-1, samples:0}))
  for (let i=0; i<owners.length; i++) {
    if (!owners[i]) continue
    const id = ids[owners[i]-1]
    if (!id) continue
    const b = bounds[id-1], x = i%w, y = Math.floor(i/w)
    b.samples++
    b.left = Math.min(b.left,x)
    b.right = Math.max(b.right,x)
    b.top = Math.min(b.top,y)
    b.bottom = Math.max(b.bottom,y)
  }
  return candidates.flatMap((vehicle, i) => {
    const {left,top,right,bottom,samples} = bounds[i]
    if (samples < minimumSamples) return []
    return [{vehicleId:vehicle.id, kind:vehicle.kind, laneId:vehicle.lane.id, speed:vehicle.speed,
      box:{x:left*2, y:top*2, width:(right-left+1)*2, height:(bottom-top+1)*2}}]
  })
}

export type Detection = ReturnType<typeof detectVehicles>[number]

// Works in Node and with the camera panel closed. Return plain snapshots
// without exposing live vehicles, lanes or the shared scratch buffers.
export function cameraDetections(sim: TrafficSimulation, junction?: number, fraction = 1) {
  const traffic = cameraTraffic(sim, fraction)
  return sim.network.junctions.filter(j => junction === undefined || j.id === junction).flatMap(j =>
    camerasAt(sim.network,j.id).map(cam => {
      const {axis,dir,from,number} = cam
      const {scenario} = sim.network
      const street = scenario.site?.[axis].name ?? (axis === 'avenue' ? scenario.name : 'Cross street')
      const detections = detectVehicles(cam,traffic,fraction,sim.time % 0.8 < 0.4)
      return {junction:j.id, camera:number, axis, street, dir, from, time:sim.time, fraction,
        width:W, height:H, count:detections.length, detections}
    }))
}
