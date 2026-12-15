import type { Axis } from './network.ts'

export const HZ = 20
export const DT = 1 / HZ
export const MIN_GREEN = 5
export const ALL_RED = 1

export interface Timings {
  avenueGreen: number
  crossGreen: number
  yellow: number
}
export interface Signal {
  axis: Axis
  stage: 'green' | 'yellow' | 'clearance'
  ticks: number
}
export interface Detector {
  approaching: number
  queued: number
  wait: number
}
export interface JunctionState {
  id: number
  x: number
  time: number
  axis: Axis
  stage: Signal['stage']
  elapsed: number
  avenue: Detector
  cross: Detector
  occupied: boolean
  timing: Timings
  speedLimit: number
}

export type Controller = (state: JunctionState) => Axis

export function opposite(axis: Axis) {
  return axis === 'avenue' ? 'cross' : 'avenue'
}

export function light(signal: Signal, axis: Axis) {
  return signal.axis === axis && signal.stage !== 'clearance' ? signal.stage : 'red'
}

export const fixed: Controller = s => {
  const duration = s.axis === 'avenue' ? s.timing.avenueGreen : s.timing.crossGreen
  return s.elapsed + DT >= duration ? opposite(s.axis) : s.axis
}

export const actuated: Controller = s => {
  const other = opposite(s.axis)
  const maxGreen = s.axis === 'avenue' ? s.timing.avenueGreen : s.timing.crossGreen
  if (!s[other].approaching) return s.axis
  if (s.elapsed + DT >= maxGreen || !s[s.axis].approaching) return other
  return s.axis
}

// Favor the larger accumulated detector wait, with hysteresis and a service cap.
export const waitPriority: Controller = s => {
  const other = opposite(s.axis)
  if (!s[other].approaching) return s.axis
  if (s.elapsed >= 35 || s[other].wait > s[s.axis].wait + 10) return other
  return s.axis
}

export const wave: Controller = s => {
  const { avenueGreen, crossGreen, yellow } = s.timing
  const cycle = avenueGreen + crossGreen + 2 * (yellow + ALL_RED)
  const delay = s.x / (s.speedLimit / 3.6)
  const clock = ((s.time - delay) % cycle + cycle) % cycle
  return clock < avenueGreen || clock >= cycle - yellow - ALL_RED ? 'avenue' : 'cross'
}

// A controller can request an approach. Only the simulator changes lamp colors.
export function advance(signal: Signal, request: Axis, timing: Timings, occupied: boolean) {
  signal.ticks++
  switch (signal.stage) {
    case 'green':
      if (request === opposite(signal.axis) && signal.ticks >= MIN_GREEN * HZ) {
        signal.stage = 'yellow'
        signal.ticks = 0
      }
      break
    case 'yellow':
      if (signal.ticks >= timing.yellow * HZ) {
        signal.stage = 'clearance'
        signal.ticks = 0
      }
      break
    case 'clearance':
      if (!occupied && signal.ticks >= ALL_RED * HZ) {
        signal.axis = opposite(signal.axis)
        signal.stage = 'green'
        signal.ticks = 0
      }
  }
}
