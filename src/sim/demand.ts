import type { Lane } from './network.ts'

export const trafficModels = ['urban', 'regular', 'poisson', 'platoons', 'rush', 'event'] as const
export type TrafficModel = typeof trafficModels[number]

// Gaps are measured in expected arrivals. Every lane integrates its own rate
// over simulated time, even when it has no room for the next candidate.
export function arrivalGap(model: TrafficModel, u: number, first = false) {
  if (model === 'poisson') return -Math.log(1 - u)
  if (first) return u
  if (model === 'regular') return 1
  return 0.37 - 0.63 * Math.log(1 - u)
}

const phase = (seconds: number, period: number) => ((seconds % period) + period) % period

export function demandMultiplier(model: TrafficModel, lane: Pick<Lane, 'axis' | 'dir'>, seconds: number) {
  switch (model) {
    case 'platoons': {
      // Offset the two roads by half a cycle. The time-average multiplier is 1.
      const offset = (lane.axis === 'avenue' ? 0 : 30) + (lane.dir === 1 ? 0 : 5)
      return phase(seconds - offset, 60) < 15 ? 3.4 : 0.2
    }
    case 'rush':
      if (lane.axis === 'cross') return 1
      return 1.5 - Math.abs(phase(seconds, 300) - 150) / 150
    case 'event': {
      const t = phase(seconds, 180)
      return lane.axis === 'cross' && t >= 30 && t < 90 ? 3 : 1
    }
    default:
      return 1
  }
}
