import type { TrafficSimulation, Vehicle } from '../sim/simulation.ts'
import { cameraDepth, camerasAt, cameraTraffic, H, projectDepth, W, type Camera } from './cameras.ts'
import type { FleetPose } from './fleet/traffic.ts'

// Match the simulation's entry event, including the frame within a step
// when the bumper crosses. A pending turn still belongs to its source.
function approaching(cam: Camera, v: Vehicle, fraction: number) {
  if (v.lane.axis !== cam.axis || v.lane.dir !== cam.dir || v.clearing) return false
  const stop = v.passing ?? v.lane.stops[v.next]
  const front = v.previous + (v.position - v.previous) * fraction + v.length / 2
  return stop?.id === cam.junction && front < stop.at
}

// Rasterize a small vehicle-only ID pass. Each sample represents a 2x2
// patch in the canonical image regardless of grid size or GPU availability.
// All traffic occludes, but only eligible approaches write a positive ID.
const w = W / 2, h = H / 2
// Allocate on first use and reuse between cameras.
let owners: Uint32Array
let depth: Float32Array
type Vertex = [number, number, number]

function triangle(id: number, [ax,ay,az]: Vertex, [bx,by,bz]: Vertex, [cx,cy,cz]: Vertex) {
  const left = Math.max(0, Math.ceil(Math.min(ax,bx,cx)))
  const right = Math.min(w-1, Math.max(ax,bx,cx))
  const top = Math.max(0, Math.ceil(Math.min(ay,by,cy)))
  const bottom = Math.min(h-1, Math.max(ay,by,cy))
  const area = (bx-ax)*(cy-ay) - (by-ay)*(cx-ax)
  if (right < left || bottom < top || Math.abs(area) < 1e-6) return
  for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) {
    const u = ((x-ax)*(cy-ay) - (y-ay)*(cx-ax)) / area
    const v = ((y-ay)*(bx-ax) - (x-ax)*(by-ay)) / area
    if (u < 0 || v < 0 || u+v > 1) continue
    const index = y*w+x, z = az + u*(bz-az) + v*(cz-az)
    if (z > depth[index]) {
      depth[index] = z
      owners[index] = id
    }
  }
}

function silhouette(cam: Camera, pose: FleetPose, id: number) {
  const {x,y,angle,model} = pose
  const cos = Math.cos(angle), sin = Math.sin(angle)
  function point(a: number, b: number, z: number): Vertex {
    const [u,v,d] = projectDepth(cam, x+a*cos-b*sin, y+a*sin+b*cos, z)
    return [(u-1)/2, (v-1)/2, d]
  }
  function ring(rear: number, front: number, width: number, z: number) {
    return [point(rear,-width,z), point(front,-width,z), point(front,width,z), point(rear,width,z)]
  }
  function quad(a: Vertex, b: Vertex, c: Vertex, d: Vertex) {
    triangle(id,a,b,c)
    triangle(id,a,c,d)
  }
  function shell(base: Vertex[], roof: Vertex[]) {
    quad(roof[0],roof[1],roof[2],roof[3])
    for (let i=0; i<4; i++) {
      const j = (i+1)%4
      quad(base[i],base[j],roof[j],roof[i])
    }
  }
  const {length,width,height,belt,front,back,roofFront,roofBack,kind} = model
  const a = length/2, b = width/2
  const box = (rear: number, nose: number, top: number) =>
    shell(ring(rear,nose,b,0.08),ring(rear,nose,b,top))
  if (kind === 'bus') box(-a,a,height)
  else if (kind === 'truck') {
    box(-a,back,height)
    box(back,a,height-0.57)
  } else {
    box(-a,a,belt)
    shell(ring(back,front,b,belt), ring(roofBack,roofFront,b*(model.square ? 0.91 : 0.8),height))
  }
}

export function detectVehicles(cam: Camera, traffic: FleetPose[], fraction: number) {
  const visible = traffic.filter(p => cameraDepth(cam,p) !== undefined)
  if (!visible.some(p => approaching(cam,p.vehicle,fraction))) return []
  depth ??= new Float32Array(w*h)
  owners ??= new Uint32Array(w*h)
  depth.fill(0)
  owners.fill(0)
  const candidates: Vehicle[] = []
  for (const pose of visible) {
    const v = pose.vehicle
    const id = approaching(cam,v,fraction) ? candidates.push(v) : 0
    silhouette(cam,pose,id)
  }
  const bounds = candidates.map(() => ({left:w, top:h, right:-1, bottom:-1, samples:0}))
  for (let i=0; i<owners.length; i++) {
    if (!owners[i]) continue
    const b = bounds[owners[i]-1], x = i%w, y = Math.floor(i/w)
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
      const detections = detectVehicles(cam,traffic,fraction)
      return {junction:j.id, camera:number, axis, street, dir, from, time:sim.time, fraction,
        width:W, height:H, count:detections.length, detections}
    }))
}
