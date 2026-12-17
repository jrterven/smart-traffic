import { coordinates, LINE, WIDTH } from '../sim/network.ts'
import type { Approach, Lane, Network, Stop } from '../sim/network.ts'
import type { Pose } from '../sim/queretaro.ts'
import type { TrafficSimulation } from '../sim/simulation.ts'
import { fleetPose, type FleetPose } from './fleet/traffic.ts'

// Sample once for the entire mosaic, including turns and rear clearance.
export function cameraTraffic(sim: TrafficSimulation, fraction: number) {
  return sim.vehicles.map(vehicle => fleetPose(vehicle, fraction))
}

export interface Camera extends Approach {
  junction: number
  number: number
  x: number
  y: number
  dx: number
  dy: number
  pole: Pose
  stop: Pose
  span: number
  lens: ReturnType<typeof lensAt>
}

// Frame the crossing in the foreground and look back past the queue. Derive
// both the pitch and zoom from the distance to this particular stop line.
export const W = 1280, H = 720
function lensAt(distance: number, crossing: number) {
  const height = 8.6
  const near = Math.min(distance * 0.42, crossing * 0.75), far = distance + 80
  const bottom = Math.atan2(height, near), top = Math.atan2(height, far)
  const pitch = (bottom + top) / 2
  return {height, sin: Math.sin(pitch), cos: Math.cos(pitch),
    focal: (H / 2) / Math.tan((bottom - top) / 2), near, far}
}

// The signal faces the arriving drivers from the receiving side of the
// junction. A terminating arm has a sidewalk instead of an exit.
function mountAt(net: Network, middle: Lane, line: Stop) {
  const {site} = net.scenario
  const {axis, dir} = middle
  const junction = net.junctions[line.id]
  const median = site?.[axis].median ?? (axis === 'avenue' ? net.scenario.median : 0)
  const support = site?.supports?.[axis] ?? (median >= 1.5 ? 'median' : 'curb')
  const island = support === 'median' && !line.mustTurn
  const terminates = axis === 'cross' && !(dir === 1 ? junction.south : junction.north)
  const station = line.exit + (terminates ? 1.4 - LINE : island ? median / 2 : 1.1)
  const edge = axis === 'avenue' ? net.halfMain : net.halfCross
  const offset = island ? 0 : dir * (edge + 0.85)
  // The arm follows the road's local normal even on a curved approach.
  const lateral = axis === 'avenue' ? offset : junction.x - offset
  const pole = coordinates({...middle, lateral}, station)
  const center = coordinates(middle, station)
  const reach = Math.hypot(center.x - pole.x, center.y - pole.y)
  const arm = Math.min(1, (island ? 8 : 5) / reach)
  return {pole, x: pole.x + arm * (center.x - pole.x), y: pole.y + arm * (center.y - pole.y)}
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
      const {x, y, pole} = mountAt(net, middle, line)
      const lens = lensAt(Math.hypot(stop.x - x, stop.y - y), Math.hypot(net.junctions[junction].x - x, y))
      const target = coordinates(middle, line.at - 12)
      const aim = Math.atan2(target.y - y, target.x - x)
      // On a wide divided avenue, keep the center of the crossing in frame
      // even if the approach curves away or the camera sits near the curb.
      const crossing = Math.atan2(-y, net.junctions[junction].x - x)
      const delta = Math.atan2(Math.sin(aim - crossing), Math.cos(aim - crossing))
      const limit = 0.8 * Math.atan(W / (2 * lens.focal))
      const heading = crossing + Math.max(-limit, Math.min(limit, delta))
      const approach = net.approaches.find(a => a.axis === axis && a.dir === dir)
      views.push({
        junction, axis, dir, number: views.length + 1, x, y, pole, stop, lens,
        dx: Math.cos(heading), dy: Math.sin(heading), span: WIDTH * incoming.length,
        from: approach?.from ?? (axis === 'avenue' ? dir === 1 ? 'W' : 'E' : dir === 1 ? 'N' : 'S'),
        left: !!approach?.left, through: !line.mustTurn,
        right: incoming.some(l => l.stops.some(s => s.id === junction && s.turn)),
      })
    }
  }
  return views
}

// Share the renderer's broad phase with simulated detection. A vehicle
// straddling a frame edge can still cover part of the image.
export function cameraDepth(camera: Camera, pose: FleetPose) {
  const {near, far, focal, cos, sin, height} = camera.lens
  const dx = pose.x-camera.x, dy = pose.y-camera.y
  const depth = dx*camera.dx + dy*camera.dy
  // Allow for a tall vehicle entering the bottom edge of the frame.
  const margin = pose.vehicle.length / 2 + 1.5
  if (depth < Math.max(1, near * 0.55 - margin) || depth > far + margin) return undefined
  const halfWidth = W / 2 * ((depth + margin) * cos + height * sin) / focal
  if (Math.abs(dy*camera.dx-dx*camera.dy) > halfWidth + margin) return undefined
  return depth
}

// Pinhole projection in a fixed 16:9 frame. The map and ground plane use
// metres east and south, with z measured upwards from the asphalt.
export type Pixel = [number, number]

export function project(cam: Camera, x: number, y: number, z = 0): Pixel {
  const [px, py] = projectDepth(cam, x, y, z)
  return [px, py]
}

// The pixel scale is proportional to reciprocal depth, so it can be
// linearly interpolated across projected triangles.
export function projectDepth(cam: Camera, x: number, y: number, z: number): [number, number, number] {
  const {focal, sin, cos, height} = cam.lens
  const u = x - cam.x, v = y - cam.y
  const forward = cam.dx * u + cam.dy * v
  const scale = focal / Math.max(0.1, forward * cos + (height - z) * sin)
  return [W / 2 + (cam.dx * v - cam.dy * u) * scale,
    H / 2 + ((height - z) * cos - forward * sin) * scale, scale]
}

// Intersection of a pixel ray with the road. A scanline has constant depth.
export function groundAt(cam: Camera, x: number, y: number) {
  const {focal, sin, cos, height} = cam.lens
  const slope = (y - H / 2) / focal
  const depth = height / (sin + slope * cos)
  const ahead = depth * (cos - sin * slope), side = depth * (x - W / 2) / focal
  return {x: cam.x + cam.dx * ahead - cam.dy * side, y: cam.y + cam.dy * ahead + cam.dx * side}
}
