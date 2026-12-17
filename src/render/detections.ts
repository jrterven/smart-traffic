import type { TrafficSimulation, Vehicle } from '../sim/simulation.ts'
import { cameraDepth, camerasAt, cameraTraffic, H, W, type Camera } from './cameras.ts'
import { rasterizeOwners } from './fleet/software.ts'
import { cameraInstance, type FleetPose } from './fleet/traffic.ts'

// Match the simulation's entry event, including the frame within a step
// when the bumper crosses. A pending turn still belongs to its source.
function approaching(cam: Camera, v: Vehicle, fraction: number) {
  if (v.lane.axis !== cam.axis || v.lane.dir !== cam.dir || v.clearing) return false
  const center = v.previous + (v.position - v.previous) * fraction
  const index = v.passing ? v.next-1 : v.next
  const stop = v.lane.stops[index]
  if (stop?.id !== cam.junction || center + v.length/2 >= stop.at) return false
  // The physics tick may already have cleared v.passing. Use the rendered
  // rear bumper for the handoff, just as we use the front for entry.
  const previous = v.lane.stops[index-1]
  return !previous || center - v.length/2 > previous.exit
}

const w = W / 2, h = H / 2

export function detectVehicles(cam: Camera, traffic: FleetPose[], fraction: number, blink = false) {
  const visible = traffic.filter(p => cameraDepth(cam,p) !== undefined)
  return detectVisible(cam,visible,fraction,blink)
}

// The owner indices refer to the visible poses in draw order.
export function detectVisible(cam: Camera, visible: FleetPose[], fraction: number, blink: boolean,
    captured?: Uint32Array) {
  const candidates: Vehicle[] = []
  const ids = visible.map(({vehicle}) => approaching(cam,vehicle,fraction) ? candidates.push(vehicle) : 0)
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
    if (samples < 4) return []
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
