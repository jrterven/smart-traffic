import { cameraTraffic, camerasAt, type Camera } from '../render/cameras.ts'
import { detectVehicles } from '../render/detections.ts'
import { serves } from './phases.ts'
import { greenTime, HZ, MIN_GREEN } from './signals.ts'
import type { Controller } from './signals.ts'
import type { TrafficSimulation } from './simulation.ts'

export const SAMPLE_TICKS = HZ / 2

// Each run owns its sensors. Sample the last completed physics tick, never
// the interpolated display or a different simulation open in the browser.
export function cameraController(sim: TrafficSimulation): Controller {
  const mounts = sim.network.junctions.map(j => camerasAt(sim.network,j.id))
  return state => {
    const {axis, stage, elapsed, phases, phaseIndex, timing, id} = state
    const ticks = Math.round(elapsed * HZ) + 1
    if (stage !== 'green' || ticks < MIN_GREEN * HZ || ticks % SAMPLE_TICKS) return axis

    const phase = phases[phaseIndex]
    const atLimit = ticks >= greenTime(phase,timing) * HZ
    const traffic = cameraTraffic(sim,1)
    const read = (cam: Camera) =>
      detectVehicles(cam,traffic,1,sim.time % 0.8 < 0.4)

    // Both opposing cameras can have green. One visible arrival in either
    // direction is enough to keep the phase until its configured limit.
    if (!atLimit) {
      for (const cam of mounts[id]) {
        if (serves(phase,cam.axis,cam.dir) && read(cam).length) return axis
      }
    }
    for (const cam of mounts[id]) {
      const green = serves(phase,cam.axis,cam.dir)
      // A shared camera cannot identify turn intent. At the limit, allow a
      // stopped driver under a red left arrow to request the protected phase.
      if (green && !(atLimit && cam.left && !phase.left)) continue
      const detections = read(cam)
      if (atLimit && !green && detections.length) return 'next'
      if (detections.some(d => d.speed < 0.5)) return 'next'
    }
    return axis
  }
}
