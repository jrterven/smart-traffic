import { network } from './network.ts'
import type { Axis, Lane, Network, ScenarioId, Stop, Turn } from './network.ts'
import { advance, DT, fixed, HZ, light } from './signals.ts'
import type { Controller, Detector, JunctionState, Signal, Timings } from './signals.ts'
import { randomStream } from './random.ts'
import { arrivalGap, demandMultiplier, trafficModels } from './demand.ts'
import type { TrafficModel } from './demand.ts'

export interface Settings extends Timings {
  density: number
  speedLimit: number
  sideDemand: number
  heavy: number
  headway: number
  turns: number
  variation: number
  seed: number
  model: TrafficModel
}
export const defaults: Settings = {
  density: 60, speedLimit: 50, sideDemand: 55, heavy: 12, headway: 1.4,
  turns: 25, variation: 12, seed: 42, model: 'urban', avenueGreen: 26, crossGreen: 18, yellow: 3,
}

export const models = {
  car:   { length: 4.55, width: 1.93, acceleration: 2.65 },
  suv:   { length: 4.98, width: 2.08, acceleration: 2.35 },
  van:   { length: 5.65, width: 2.13, acceleration: 1.95 },
  truck: { length: 8.2, width: 2.5, acceleration: 1.5 },
  bus:   { length: 10.6, width: 2.55, acceleration: 1.3 },
}
export type Kind = keyof typeof models

export interface Vehicle {
  id: number
  kind: Kind
  paint: number
  lane: Lane
  position: number
  previous: number
  speed: number
  factor: number
  braking: boolean
  wait: number
  length: number
  next: number
  turnAt: number
  passing?: Stop
  turn?: Turn
  counted?: number
}

interface Source {
  lane: Lane
  random: () => number
  countdown: number
}

const detector = (): Detector => ({ approaching: 0, queued: 0, wait: 0 })
const GAP = 1.7
const rear = (v: Vehicle) => v.position - v.length / 2
const front = (v: Vehicle) => v.position + v.length / 2
const arcEnd = (t: Turn) => t.start + t.radius * Math.PI / 2

export class TrafficSimulation {
  readonly scenario: ScenarioId
  network: Network
  settings: Settings
  controller: Controller
  vehicles: Vehicle[] = []
  signals: Signal[] = []
  completed = 0
  private admitted = 0
  private blocked = 0
  private stoppedTicks = 0
  private tick = 0
  private passed = 0
  private crossings = 0
  private avenueVehicles = 0
  private junctionCounts: { id: number, avenue: number, cross: number }[] = []
  private demandHash = 0
  private serial = 0
  private sources: Source[] = []
  private groups: Vehicle[][] = []

  constructor(id: ScenarioId = 'central', settings: Partial<Settings> = {}, controller: Controller = fixed) {
    this.scenario = id
    this.network = network(id)
    this.settings = { ...defaults, speedLimit: this.network.scenario.limit, ...settings }
    this.controller = controller
    this.reset()
  }

  get time() { return this.tick / HZ }
  get ticks() { return this.tick }

  // Warm up with the same fixed plan for every policy. Trial metrics start at t=0.
  reset(seed = this.settings.seed, warmup = 48) {
    if (!Number.isFinite(warmup) || !Number.isInteger(seed)) throw new RangeError('Invalid warmup or seed')
    if (!trafficModels.includes(this.settings.model)) throw new RangeError('Unknown traffic model')
    this.settings.seed = seed
    this.tick = -Math.round(Math.max(0, warmup) * HZ)
    this.serial = 0
    this.passed = this.crossings = this.avenueVehicles = 0
    this.demandHash = 0x811c9dc5
    this.junctionCounts = this.network.junctions.map(({id}) => ({id, avenue: 0, cross: 0}))
    this.vehicles = []
    this.groups = this.network.lanes.map(() => [])
    this.sources = this.network.lanes.filter(l => l.source).map(lane => {
      const random = randomStream(seed + Math.imul(lane.id + 1, 0x9e3779b9))
      return { lane, random, countdown: arrivalGap(this.settings.model, random(), true) }
    })
    this.signals = this.network.junctions.map(({ id }) => ({
      axis: id % 2 === 0 ? 'avenue' : 'cross', stage: 'green', ticks: [9, 5, 19, 13][id] * HZ,
    }))
    while (this.tick < 0) this.step()
    this.completed = 0
    this.admitted = 0
    this.blocked = 0
    this.stoppedTicks = 0
    for (const v of this.vehicles) v.wait = 0
    return this.observe()
  }

  observe(): JunctionState[] {
    const { avenueGreen, crossGreen, yellow, speedLimit } = this.settings
    const states = this.network.junctions.map(({ id, x }) => {
      const { axis, stage, ticks } = this.signals[id]
      return { id, x, time: this.time, axis, stage, elapsed: ticks / HZ,
        avenue: detector(), cross: detector(), occupied: false,
        timing: { avenueGreen, crossGreen, yellow }, speedLimit }
    })
    for (const v of this.vehicles) {
      if (v.passing) {
        states[v.passing.id].occupied = true
        continue
      }
      const stop = v.lane.stops[v.next]
      if (!stop || stop.at - front(v) > 45) continue
      const d = states[stop.id][v.lane.axis]
      d.approaching++
      if (v.speed < 0.5) d.queued++
      d.wait += v.wait
    }
    return states
  }

  throughput() {
    const {site, name} = this.network.scenario
    const byJunction = this.junctionCounts.map(counts => ({...counts}))
    const byRoad = [{
      name: site?.avenue.name ?? name, vehicles: this.avenueVehicles,
      crossings: byJunction.reduce((sum, j) => sum + j.avenue, 0),
    }, ...byJunction.map(j => ({
      name: site?.cross.name ?? 'Cross street J' + (j.id + 1), vehicles: j.cross, crossings: j.cross,
    }))]
    return { passed: this.passed, crossings: this.crossings, byRoad, byJunction }
  }

  metrics() {
    const active = this.vehicles.length
    let speed = 0, wait = 0, stopped = 0
    for (const v of this.vehicles) {
      speed += v.speed
      wait += v.wait
      if (v.speed < 0.5) stopped++
    }
    return { time: this.time, active, stopped, meanSpeed: speed * 3.6 / (active || 1),
      meanWait: wait / (active || 1), completed: this.completed, admitted: this.admitted,
      blocked: this.blocked, stoppedSeconds: this.stoppedTicks / HZ,
      offered: this.admitted + this.blocked, demandId: (this.demandHash >>> 0).toString(16).padStart(8, '0'),
      ...this.throughput() }
  }

  step(actions?: readonly Axis[]) {
    const states = this.observe()
    const timing = this.tick < 0 ? defaults : this.settings
    const requests = states.map((state, i) => this.tick < 0 ? fixed({...state, timing}) : actions?.[i] ?? this.controller(state))
    if (requests.some(a => a !== 'avenue' && a !== 'cross')) throw new TypeError('Expected avenue or cross.')
    this.signals.forEach((s, i) => advance(s, requests[i], timing, states[i].occupied))
    for (const group of this.groups) group.length = 0
    for (const v of this.vehicles) this.groups[v.lane.id].push(v)
    for (const group of this.groups) group.sort((a, b) => b.position - a.position)
    for (const source of this.sources) this.spawn(source)

    // Leaders move first. The group lists remain stable even during lane transfers.
    for (const group of this.groups) {
      let leader: Vehicle | undefined
      for (const v of group) {
        this.move(v, leader)
        leader = v
      }
    }
    for (const v of this.vehicles) {
      if (v.turn && v.position >= arcEnd(v.turn)) {
        const t = v.turn
        v.lane = t.lane
        v.position = t.end + (v.position - arcEnd(t))
        v.previous = v.position
        v.next = v.lane.stops.findIndex(s => s.at > v.position)
        if (v.next < 0) v.next = v.lane.stops.length
        v.turnAt = -1
        v.turn = undefined
        v.passing = undefined
      }
    }
    const size = this.vehicles.length
    this.vehicles = this.vehicles.filter(v => rear(v) < v.lane.end)
    this.completed += size - this.vehicles.length
    this.tick++
  }

  private spawn(source: Source) {
    const { lane, random } = source
    const { density, sideDemand, model } = this.settings
    const rate = density * 11.5 * (lane.axis === 'cross' ? sideDemand / 100 : 1)
    if (rate <= 0 || !Number.isFinite(rate)) return
    source.countdown -= rate * demandMultiplier(model, lane, this.time) * DT / 3600
    while (source.countdown <= 0) {
      source.countdown += arrivalGap(model, random())
      this.offer(lane, random)
    }
  }

  private offer(lane: Lane, random: () => number) {
    const { heavy, turns, variation, speedLimit } = this.settings
    // Always draw the same random numbers, even when an entrance is blocked.
    const weight = random(), type = random()
    const kind: Kind = weight < heavy / 100 ? (type < 0.38 ? 'bus' : 'truck')
      : type < 0.6 ? 'car' : type < 0.9 ? 'suv' : 'van'
    const factor = 1 + (random() * 2 - 1) * variation / 100
    const paint = random()
    const turnAt = lane.stops.map(s => s.mustTurn || (random() < turns / 100 && !!s.turn)).indexOf(true)
    // A diagnostic checksum of offered traffic, independent of admissions.
    for (const part of [this.tick, lane.id, models[kind].length * 100, factor * 1e6, paint * 2 ** 32, turnAt]) {
      this.demandHash = Math.imul(this.demandHash ^ part, 0x01000193)
    }
    const group = this.groups[lane.id]
    const tail = group.at(-1)
    const position = -lane.end
    const length = models[kind].length
    const gap = tail ? rear(tail) - position - length / 2 : Infinity
    if (gap < GAP + 3) {
      this.blocked++
      return
    }
    this.admitted++
    const speed = Math.min(speedLimit / 3.6 * factor, gap / this.settings.headway)
    const v: Vehicle = { id: this.serial++, lane, kind, paint, position, previous: position, length,
      speed, factor, braking: false, wait: 0, next: 0, turnAt }
    this.vehicles.push(v)
    group.push(v)
  }

  // Reserve enough downstream storage for the full vehicle before entering the box.
  private hasSpace(v: Vehicle, stop: Stop, turn?: Turn) {
    const lane = turn?.lane ?? v.lane
    const exit = turn ? turn.end : stop.exit
    const next = lane.stops.find(s => s.at > exit)
    const entry = turn ? lane.stops.find(s => s.id === stop.id)?.at ?? -Infinity : -Infinity
    let space = (next ? next.at - 0.55 : lane.end) - exit
    for (const other of this.groups[lane.id]) {
      if (other === v) break
      if (front(other) < entry) break
      if (other.turn && other.passing?.id === stop.id) continue
      if (rear(other) >= exit) space = Math.min(space, rear(other) - exit)
      else if (turn) return false
      else space -= other.length + GAP
    }
    if (turn) {
      // Vehicles on the arc still belong to the incoming lane. Account for
      // their reservations in the receiving lane until the transfer completes.
      for (const other of this.groups[v.lane.id]) {
        if (other === v) break
        if (other.turn === turn) space -= other.length + GAP
      }
      return space >= v.length / 2 + GAP
    }
    return space >= v.length + GAP
  }

  private move(v: Vehicle, leader?: Vehicle) {
    const { headway, speedLimit } = this.settings
    const { acceleration } = models[v.kind]
    const target = speedLimit / 3.6 * v.factor * (v.length > 7 ? 0.88 : 1)
    const stop = v.lane.stops[v.next]
    const turning = v.turn ?? (v.next === v.turnAt ? stop?.turn : undefined)
    const brake = v.length > 7 ? 2.55 : 3.3
    let remaining = Infinity
    let desired = target
    if (leader) remaining = Math.max(0, rear(leader) - front(v) - GAP)
    if (v.turn) {
      // Follow the previous vehicle across the lane boundary as it exits the arc.
      const into = v.turn
      const toMerge = arcEnd(into) - front(v)
      for (const out of this.groups[into.lane.id]) {
        if (out.position < into.end) break
        remaining = Math.min(remaining, Math.max(0, toMerge + rear(out) - into.end - GAP))
      }
    }
    desired = Math.min(desired, remaining / headway,
      Math.sqrt((leader?.speed ?? 0) ** 2 + 2 * brake * remaining))
    if (turning) {
      const distance = Math.max(0, turning.start - v.position)
      desired = Math.min(desired, Math.sqrt(4.6 ** 2 + 2 * brake * distance))
    }
    if (stop && !v.passing) {
      const gap = stop.at - front(v)
      const lamp = light(this.signals[stop.id], v.lane.axis)
      const committed = lamp === 'yellow' && v.speed > 1 && gap < v.speed ** 2 / 8
      if ((lamp !== 'green' && !committed) || !this.hasSpace(v, stop, turning)) {
        remaining = Math.min(remaining, Math.max(0, gap - 0.55))
        desired = Math.min(desired, Math.sqrt(2 * brake * remaining))
      }
    }

    const speed = Math.max(v.speed - 5 * DT, Math.min(desired, v.speed + acceleration * DT))
    v.previous = v.position
    v.braking = speed < v.speed - 0.03 || speed < 0.5
    v.speed = Math.min(speed, remaining / DT)
    v.position += v.speed * DT
    if (v.speed < 0.5) {
      v.wait += DT
      this.stoppedTicks++
    }
    if (stop && !v.passing && front(v) >= stop.at) {
      if (this.tick >= 0) {
        // Count on entry, before a turn can transfer the vehicle to another road.
        const axis = v.lane.axis
        this.junctionCounts[stop.id][axis]++
        this.crossings++
        if (!v.counted) this.passed++
        const mask = v.counted ?? 0
        if (axis === 'avenue' && !(mask & 1)) this.avenueVehicles++
        v.counted = mask | (axis === 'avenue' ? 1 : 2)
      }
      v.passing = stop
      v.turn = turning
      v.next++
    }
    if (v.passing && !v.turn && rear(v) > v.passing.exit) v.passing = undefined
  }
}
