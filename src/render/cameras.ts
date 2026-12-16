import { coordinates } from '../sim/network.ts'
import type { Approach, Network } from '../sim/network.ts'
import type { Pose } from '../sim/queretaro.ts'
import { vehiclePose } from '../sim/simulation.ts'
import type { TrafficSimulation, Vehicle } from '../sim/simulation.ts'

export type VehiclePose = Pose & {vehicle: Vehicle}

// Sample once for the entire mosaic, including turns and rear clearance.
export function cameraTraffic(sim: TrafficSimulation, fraction: number): VehiclePose[] {
  return sim.vehicles.map(vehicle => ({...vehiclePose(vehicle, fraction), vehicle}))
}

export interface Camera extends Approach {
  junction: number
  number: number
  x: number
  y: number
  dx: number
  dy: number
}

// Derive one camera per incoming signal from the actual source lanes. In
// particular a T junction can have an outgoing lane without a stop line.
export function camerasAt(net: Network, junction: number): Camera[] {
  const views: Camera[] = []
  for (const axis of ['avenue', 'cross'] as const) {
    for (const dir of [1, -1] as const) {
      const incoming = net.lanes.filter(lane => lane.source && lane.axis === axis && lane.dir === dir &&
        lane.stops.some(s => s.id === junction))
      if (!incoming.length) continue
      const lane = incoming[0], line = lane.stops.find(s => s.id === junction)!
      const middle = {...lane, lateral: (lane.lateral + incoming.at(-1)!.lateral) / 2}
      const stop = coordinates(middle, line.at)
      // Mount over the intersection looking upstream, offset toward the curb.
      const u = Math.cos(stop.angle), v = Math.sin(stop.angle)
      const x = stop.x + 11.8 * u - 1.8 * v
      const y = stop.y + 11.8 * v + 1.8 * u
      const target = coordinates(middle, line.at - 14)
      const d = Math.hypot(target.x - x, target.y - y)
      const approach = net.approaches.find(a => a.axis === axis && a.dir === dir)
      views.push({
        junction, axis, dir, number: views.length + 1, x, y,
        dx: (target.x - x) / d, dy: (target.y - y) / d,
        from: approach?.from ?? (axis === 'avenue' ? dir === 1 ? 'W' : 'E' : dir === 1 ? 'N' : 'S'),
        left: !!approach?.left, through: !line.mustTurn,
        right: incoming.some(l => l.stops.some(s => s.id === junction && s.turn)),
      })
    }
  }
  return views
}

// Pinhole projection in a fixed 16:9 frame. The map and ground plane use
// metres east and south, with z measured upwards from the asphalt.
export const W = 1280, H = 720
const focal = 900, height = 8.6, pitch = 0.46
const sin = Math.sin(pitch), cos = Math.cos(pitch)
export type Pixel = [number, number]

export function project(cam: Camera, x: number, y: number, z = 0): Pixel {
  const u = x - cam.x, v = y - cam.y
  const forward = cam.dx * u + cam.dy * v
  const scale = focal / Math.max(0.1, forward * cos + (height - z) * sin)
  return [W / 2 + (cam.dx * v - cam.dy * u) * scale,
    H / 2 + ((height - z) * cos - forward * sin) * scale]
}

// Intersection of a pixel ray with the road. A scanline has constant depth.
export function groundAt(cam: Camera, x: number, y: number) {
  const slope = (y - H / 2) / focal
  const depth = height / (sin + slope * cos)
  const ahead = depth * (cos - sin * slope), side = depth * (x - W / 2) / focal
  return {x: cam.x + cam.dx * ahead - cam.dy * side, y: cam.y + cam.dy * ahead + cam.dx * side}
}
