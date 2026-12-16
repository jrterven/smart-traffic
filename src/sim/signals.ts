import type { Approach, Axis, Direction } from './network.ts'
import { paired, serves } from './phases.ts'
import type { GreenPhase, Plan } from './phases.ts'

export const HZ = 20
export const DT = 1 / HZ
export const MIN_GREEN = 5
export const ALL_RED = 1

export interface Timings {
  avenueGreen: number
  crossGreen: number
  turnGreen: number
  yellow: number
}
export interface Signal {
  axis: Axis
  plan?: Plan
  index?: number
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
  phaseIndex: number
  phases: Plan
  approaches: (Approach & Detector & { lamp: Lamp, leftLamp?: Lamp })[]
  served: Detector
  waiting: Detector
  occupied: boolean
  timing: Timings
  speedLimit: number
}

export type Action = Axis | 'next'
export type Controller = (state: JunctionState) => Action
export type Lamp = 'green' | 'yellow' | 'red'

export function opposite(axis: Axis) {
  return axis === 'avenue' ? 'cross' : 'avenue'
}

export function phaseIndex(signal: Signal) {
  return signal.index ?? (signal.axis === 'avenue' ? 0 : 1)
}

export function currentPhase(signal: Signal) {
  return (signal.plan ?? paired)[phaseIndex(signal)]
}

export function light(signal: Signal, axis: Axis, dir?: Direction, left = false): Lamp {
  if (signal.stage === 'clearance' || signal.axis !== axis) return 'red'
  if (dir && !serves(currentPhase(signal), axis, dir, left)) return 'red'
  return signal.stage
}

export function greenTime(phase: GreenPhase, timing: Timings) {
  if (phase.seconds !== undefined) return phase.seconds
  if (phase.extension) return timing.turnGreen
  return phase.axis === 'avenue' ? timing.avenueGreen : timing.crossGreen
}

export const fixed: Controller = s => {
  const duration = greenTime(s.phases[s.phaseIndex], s.timing)
  return s.elapsed + DT >= duration ? 'next' : s.axis
}

export const actuated: Controller = s => {
  const maxGreen = greenTime(s.phases[s.phaseIndex], s.timing)
  if (!s.waiting.approaching) return s.axis
  if (s.elapsed + DT >= maxGreen || !s.served.approaching) return 'next'
  return s.axis
}

// Favor the larger accumulated detector wait, with hysteresis and a service cap.
export const waitPriority: Controller = s => {
  if (!s.waiting.approaching) return s.axis
  if (s.elapsed >= 35 || s.waiting.wait > s.served.wait + 10) return 'next'
  return s.axis
}

export const wave: Controller = s => {
  const { avenueGreen, crossGreen, yellow } = s.timing
  const cycle = avenueGreen + crossGreen + 2 * (yellow + ALL_RED)
  const delay = s.x / (s.speedLimit / 3.6)
  const clock = ((s.time - delay) % cycle + cycle) % cycle
  return clock < avenueGreen || clock >= cycle - yellow - ALL_RED ? 'avenue' : 'cross'
}

// A change request always advances through the site's ordered movement groups.
export function advance(signal: Signal, request: Action, timing: Timings, occupied: boolean) {
  signal.ticks++
  switch (signal.stage) {
    case 'green':
      if (request !== signal.axis && signal.ticks >= MIN_GREEN * HZ) {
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
        const plan = signal.plan ?? paired
        signal.index = (phaseIndex(signal) + 1) % plan.length
        signal.axis = plan[signal.index].axis
        signal.stage = 'green'
        signal.ticks = 0
      }
  }
}
