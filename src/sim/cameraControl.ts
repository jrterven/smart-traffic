import { cameraTraffic, camerasAt } from '../render/cameras.ts'
import { hasDetection } from '../render/detections.ts'
import { serves } from './phases.ts'
import { greenTime, HZ, MIN_GREEN } from './signals.ts'
import type { Controller } from './signals.ts'
import type { TrafficSimulation } from './simulation.ts'

export const SAMPLE_TICKS = HZ / 2

// Each run owns its sensors. Sample the last completed physics tick, never
// the interpolated display or a different simulation open in the browser.
export function cameraController(sim: TrafficSimulation): Controller {
  const mounts = sim.network.junctions.map(j => camerasAt(sim.network,j.id))
  const turnLanes = sim.network.junctions.map(j => new Set(sim.network.lanes
    .filter(lane => lane.stops.some(stop => stop.id === j.id && stop.left))
    .map(lane => lane.id)))
  let traffic: ReturnType<typeof cameraTraffic>
  let frame: typeof sim.vehicles | undefined
  let lastJunction = -1
  return state => {
    const {axis, stage, elapsed, phases, phaseIndex, timing, id} = state
    const ticks = Math.round(elapsed * HZ) + 1
    if (stage !== 'green' || state.flashingRemaining || ticks < MIN_GREEN * HZ || ticks % SAMPLE_TICKS) return axis

    const phase = phases[phaseIndex]
    const atLimit = ticks >= greenTime(phase,timing) * HZ
    // step() visits junctions in order and replaces the vehicle list on
    // every tick and reset. Share poses only within that decision pass.
    if (frame !== sim.vehicles || id <= lastJunction) {
      frame = sim.vehicles
      traffic = cameraTraffic(sim,1)
    }
    lastJunction = id
    const blink = sim.time % 0.8 < 0.4

    // Both opposing cameras can have green. One visible arrival in either
    // direction is enough to keep the phase until its configured limit.
    if (!atLimit) {
      for (const cam of mounts[id]) {
        if (serves(phase,cam.axis,cam.dir) && hasDetection(cam,traffic,blink)) return axis
      }
    }
    for (const cam of mounts[id]) {
      const green = serves(phase,cam.axis,cam.dir)
      if (green) {
        // Intent is unknown, but only lanes connected to this arrow qualify.
        if (atLimit && cam.left && !phase.left && hasDetection(cam,traffic,blink,
          (lane, speed) => speed < 0.5 && turnLanes[id].has(lane))) return 'next'
      } else if (hasDetection(cam,traffic,blink,(_,speed) => atLimit || speed < 0.5)) {
        return 'next'
      }
    }
    return axis
  }
}
