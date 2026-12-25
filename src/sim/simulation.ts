import { coordinates, network, scenarios } from './network.ts'
import type { Approach, Lane, Network, ScenarioId, Stop, Turn } from './network.ts'
import { advance, currentPhase, DT, fixed, fixedFlashTicks, HZ, light, MIN_GREEN, phaseIndex } from './signals.ts'
import type { Action, Controller, Detector, JunctionState, Signal, Timings } from './signals.ts'
import { scheduledPhases, serves } from './phases.ts'
import { randomStream } from './random.ts'
import { arrivalGap, demandMultiplier, trafficModels } from './demand.ts'
import type { TrafficModel } from './demand.ts'
import { DemandTimeline, type TrafficPlan } from './traffic.ts'

export interface Settings extends Timings {
  density: number
  speedLimit: number
  sideDemand: number
  heavy: number
  headway: number
  turns: number
  leftTurns: number
  variation: number
  seed: number
  model: TrafficModel
  schedule?: string
}
export const defaults: Settings = {
  density: 60, speedLimit: 50, sideDemand: 55, heavy: 12, headway: 1.4,
  turns: 25, leftTurns: 25, variation: 12, seed: 42, model: 'urban',
  avenueGreen: 26, crossGreen: 18, turnGreen: 10, flashingGreen: 0, yellow: 3,
}

export function defaultsFor(id: ScenarioId): Settings {
  const {limit, site} = scenarios[id]
  return {...defaults, speedLimit: limit, flashingGreen: site ? 2 : 0, ...site?.timing}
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
  /** Metres travelled, continuous across lane transfers. */
  distance: number
  factor: number
  braking: boolean
  wait: number
  length: number
  next: number
  turnAt: number
  intent?: Turn
  passing?: Stop
  clearing?: { id: number, lane: Lane, turn: Turn }
  /** Source arc during the single step that changes lanes on a test corridor. */
  transfer?: { lane: Lane, turn: Turn }
  turn?: Turn
  counted?: number
}

interface Source {
  lane: Lane
  random: () => number
  countdown: number
}

const detector = (): Detector => ({ approaching: 0, queued: 0, wait: 0 })
function detect(d: Detector, v: Vehicle) {
  d.approaching++
  if (v.speed < 0.5) d.queued++
  d.wait += v.wait
}
type Movements = Pick<Approach, 'axis' | 'dir' | 'from'> & { through: number, left: number, right: number }
const GAP = 1.7
const rear = (v: Vehicle) => v.position - v.length / 2
const front = (v: Vehicle) => v.position + v.length / 2
const arcEnd = (t: Turn) => t.start + t.radius * Math.PI / 2

// Fit a rigid vehicle to two points on a mapped turn. Using the tangent at
// the midpoint alone swings the back of a long vehicle into its neighbor.
export function vehiclePose(v: Vehicle, fraction = 1) {
  const position = v.previous + (v.position - v.previous) * fraction
  if (v.transfer && position < v.transfer.turn.end) {
    const {lane, turn} = v.transfer
    return coordinates(lane, arcEnd(turn) + (position - turn.end), turn)
  }
  const turn = v.turn ?? v.clearing?.turn
  if (!turn || !v.lane.path) return coordinates(v.lane, position, turn)
  const lane = v.clearing?.lane ?? v.lane
  const end = arcEnd(turn)
  const center = v.clearing ? end + (position - turn.end) : position
  const point = (d: number) => d >= end
    ? coordinates(turn.lane, turn.end + (d - end))
    : coordinates(lane, d, turn)
  let half = v.length / 2
  let a = point(center - half), b = point(center + half)
  // The chord is shorter than the arc. Refine its span in path coordinates.
  for (let i = 0; i < 3; i++) {
    const error = v.length - Math.hypot(b.x - a.x, b.y - a.y)
    if (Math.abs(error) < 0.01) break
    half += error * 0.66
    a = point(center - half)
    b = point(center + half)
  }
  return {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, angle: Math.atan2(b.y - a.y, b.x - a.x)}
}

// Controllers that read simulated sensors need the specific trial being
// evaluated. Keep the public single-argument callback contract unchanged.
export type ControllerSource = Controller | {forSimulation: (sim: TrafficSimulation) => Controller}

export class TrafficSimulation {
  readonly scenario: ScenarioId
  private readonly baseline: Settings
  network: Network
  settings: Settings
  private activeController: Controller = fixed
  get controller(): Controller { return this.activeController }
  set controller(source: ControllerSource) {
    this.activeController = typeof source === 'function' ? source : source.forSimulation(this)
    if (this.tick === 0) this.previewWarning()
  }
  private previewWarning() {
    for (const signal of this.signals) {
      signal.flashTicks = this.controller === fixed ? fixedFlashTicks(signal,this.settings) : 0
    }
  }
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
  private frameEntries: { axis: 'avenue' | 'cross', fraction: number }[] = []
  private junctionCounts: { id: number, avenue: number, cross: number }[] = []
  private approachCounts: Movements[] = []
  private demandHash = 0
  private serial = 0
  private sources: Source[] = []
  demand!: DemandTimeline
  private groups: Vehicle[][] = []

  constructor(id: ScenarioId = 'central', settings: Partial<Settings> = {}, controller: ControllerSource = fixed,
      plan?: TrafficPlan) {
    this.scenario = id
    this.network = network(id)
    this.baseline = defaultsFor(id)
    this.settings = { ...this.baseline, ...settings }
    this.controller = controller
    this.reset(this.settings.seed, 48, plan)
  }

  get time() { return this.tick / HZ }
  get ticks() { return this.tick }

  // Warm up with the same fixed plan for every policy. Trial metrics start at t=0.
  reset(seed = this.settings.seed, warmup = 48, plan?: TrafficPlan) {
    const {flashingGreen} = this.settings
    if (!Number.isInteger(flashingGreen) || flashingGreen < 0 || flashingGreen > MIN_GREEN) {
      throw new RangeError('Flashing green must be an integer from 0 to ' + MIN_GREEN)
    }
    if (!this.network.scenario.site) this.settings.flashingGreen = 0
    if (!Number.isFinite(warmup) || !Number.isInteger(seed)) throw new RangeError('Invalid warmup or seed')
    if (!trafficModels.includes(this.settings.model)) throw new RangeError('Unknown traffic model')
    this.demand = new DemandTimeline(this.network, plan ?? {initialDemand: this.demand?.active ?? [], events: []})
    this.settings.seed = seed
    this.tick = -Math.round(Math.max(0, warmup) * HZ)
    this.serial = 0
    this.passed = this.crossings = this.avenueVehicles = 0
    this.frameEntries.length = 0
    this.demandHash = 0x811c9dc5
    this.junctionCounts = this.network.junctions.map(({id}) => ({id, avenue: 0, cross: 0}))
    this.approachCounts = this.network.approaches.map(({axis, dir, from}) =>
      ({axis, dir, from, through: 0, left: 0, right: 0}))
    this.vehicles = []
    this.groups = this.network.lanes.map(() => [])
    this.sources = this.network.lanes.filter(l => l.source).map(lane => {
      const random = randomStream(seed + Math.imul(lane.id + 1, 0x9e3779b9))
      return { lane, random, countdown: arrivalGap(this.settings.model, random(), true) }
    })
    const coldStart = this.tick === 0 && !!this.network.scenario.site
    this.signals = this.network.junctions.map(({ id }) => ({
      plan: this.network.plan, index: id % 2, axis: this.network.plan[id % 2].axis,
      stage: 'green', ticks: coldStart ? 0 : [9, 5, 19, 13][id] * HZ,
    }))
    while (this.tick < 0) this.step()
    if (this.settings.schedule) {
      const schedule = scheduledPhases(this.settings.schedule, this.network.plan)
      if (!schedule || !this.network.scenario.site) throw new RangeError('Invalid phase schedule')
      // Keep the warmup's active movement, elapsed time and any cars inside
      // the box unchanged across plans. Only subsequent transitions differ.
      const signal = this.signals[0]
      signal.index = coldStart ? 0 : schedule.order.indexOf(phaseIndex(signal) + 1)
      signal.plan = schedule.phases
      signal.axis = schedule.phases[signal.index].axis
    }
    this.previewWarning()
    this.completed = 0
    this.admitted = 0
    this.blocked = 0
    this.stoppedTicks = 0
    for (const v of this.vehicles) v.wait = 0
    return this.observe()
  }

  observe(): JunctionState[] {
    const { avenueGreen, crossGreen, turnGreen, flashingGreen, yellow, speedLimit } = this.settings
    const states: JunctionState[] = this.network.junctions.map(({ id, x }) => {
      const signal = this.signals[id]
      const { axis, stage, ticks } = signal
      return { id, x, time: this.time, axis, stage, elapsed: ticks / HZ,
        flashingRemaining: (signal.flashTicks ?? 0) / HZ,
        phaseIndex: phaseIndex(signal), phases: (signal.plan ?? this.network.plan).map(p => ({...p})),
        approaches: this.network.approaches.map(a => ({...a, ...detector(),
          lamp: light(signal, a.axis, a.dir),
          leftLamp: a.left ? light(signal, a.axis, a.dir, true) : undefined})),
        served: detector(), waiting: detector(),
        avenue: detector(), cross: detector(), occupied: false,
        timing: { avenueGreen, crossGreen, turnGreen, flashingGreen, yellow }, speedLimit }
    })
    for (const v of this.vehicles) {
      if (v.clearing) states[v.clearing.id].occupied = true
      if (v.passing) {
        states[v.passing.id].occupied = true
        continue
      }
      const stop = v.lane.stops[v.next]
      if (!stop || stop.at - front(v) > 45) continue
      const state = states[stop.id]
      const {axis, dir} = v.lane
      detect(state[axis], v)
      const approach = state.approaches.find(a => a.axis === axis && a.dir === dir)
      if (approach) detect(approach, v)
      const active = serves(currentPhase(this.signals[stop.id]), axis, dir, v.intent?.side === 'left')
      detect(active ? state.served : state.waiting, v)
    }
    return states
  }

  // A running frame interpolates between the last two physics ticks. Hold
  // its HUD counters until the bumper reaches the bar within that step.
  // Reports, observations and exports always use completed ticks.
  visibleCounts(fraction: number) {
    const counts = { avenue: this.avenueVehicles,
      cross: this.junctionCounts.reduce((sum, j) => sum + j.cross, 0) }
    for (const entry of this.frameEntries) {
      if (entry.fraction > fraction) counts[entry.axis]--
    }
    return counts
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
    const byApproach = this.approachCounts.map(counts => ({...counts}))
    return { passed: this.passed, crossings: this.crossings, byRoad, byJunction, byApproach }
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

  step(actions?: readonly Action[]) {
    const states = this.observe()
    const timing = this.tick < 0 ? this.baseline : this.settings
    const occupied = states.map(state => state.occupied)
    const requests = states.map((state, i) => this.tick < 0 ? fixed({...state, timing}) : actions?.[i] ?? this.controller(state))
    if (requests.some(a => a !== 'avenue' && a !== 'cross' && a !== 'next')) throw new TypeError('Expected avenue, cross or next.')
    this.frameEntries.length = 0
    this.signals.forEach((s, i) => {
      // A first-tick override replaces the fixed preview. Once playback has
      // advanced, even an explicit hold must respect a committed warning.
      if (this.tick === 0 && actions?.[i] !== undefined) s.flashTicks = 0
      advance(s, requests[i], timing, occupied[i],
        this.tick < 0 || (this.controller === fixed && actions?.[i] === undefined))
    })
    for (const group of this.groups) group.length = 0
    for (const v of this.vehicles) this.groups[v.lane.id].push(v)
    for (const group of this.groups) group.sort((a, b) => b.position - a.position)
    if (this.tick >= 0) this.demand.step(this.tick)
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
        // Keep the origin and curve until the tail clears the receiving crosswalk.
        if (v.lane.path) v.clearing = {id: v.passing!.id, lane: v.lane, turn: t}
        else v.transfer = {lane: v.lane, turn: t}
        v.lane = t.lane
        // Express both endpoints in the receiving lane's coordinates.
        v.previous = t.end + (v.previous - arcEnd(t))
        v.position = t.end + (v.position - arcEnd(t))
        v.next = v.lane.stops.findIndex(s => s.at > v.position)
        if (v.next < 0) v.next = v.lane.stops.length
        v.turnAt = -1
        v.intent = undefined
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
    const rate = density * 11.5 * (lane.axis === 'cross' ? sideDemand / 100 : 1) * this.demand.factors[lane.id]
    if (rate <= 0 || !Number.isFinite(rate)) return
    source.countdown -= rate * demandMultiplier(model, lane, this.time) * DT / 3600
    while (source.countdown <= 0) {
      source.countdown += arrivalGap(model, random())
      this.offer(lane, random)
    }
  }

  private offer(lane: Lane, random: () => number) {
    const { heavy, turns, leftTurns, variation, speedLimit } = this.settings
    // Always draw the same random numbers, even when an entrance is blocked.
    const weight = random(), type = random()
    const kind: Kind = weight < heavy / 100 ? (type < 0.38 ? 'bus' : 'truck')
      : type < 0.6 ? 'car' : type < 0.9 ? 'suv' : 'van'
    const factor = 1 + (random() * 2 - 1) * variation / 100
    const paint = random()
    const choices = lane.stops.map(s => {
      if (s.mustTurn && !s.left) return s.turn
      const draw = random()
      if (s.left && draw < leftTurns / 100) return s.left
      return s.mustTurn || draw < turns / 100 ? s.turn : undefined
    })
    const turnAt = choices.findIndex(Boolean)
    const intent = choices[turnAt]
    // A diagnostic checksum of offered traffic, independent of admissions.
    const route = intent?.side === 'left' ? -2 - turnAt : turnAt
    for (const part of [this.tick, lane.id, models[kind].length * 100, factor * 1e6, paint * 2 ** 32, route]) {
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
      speed, distance: 0, factor, braking: false, wait: 0, next: 0, turnAt, intent }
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
    v.transfer = undefined
    const { headway, speedLimit } = this.settings
    const { acceleration } = models[v.kind]
    const target = speedLimit / 3.6 * v.factor * (v.length > 7 ? 0.88 : 1)
    const stop = v.lane.stops[v.next]
    const turning = v.turn ?? (v.next === v.turnAt ? v.intent : undefined)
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
      const lamp = light(this.signals[stop.id], v.lane.axis, v.lane.dir, turning?.side === 'left')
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
    v.distance += v.speed * DT
    if (v.speed < 0.5) {
      v.wait += DT
      this.stoppedTicks++
    }
    if (stop && !v.passing && front(v) >= stop.at) {
      if (this.tick >= 0) {
        // Count on entry, before a turn can transfer the vehicle to another road.
        const axis = v.lane.axis
        this.junctionCounts[stop.id][axis]++
        const counts = this.approachCounts.find(a => a.axis === axis && a.dir === v.lane.dir)
        if (counts) counts[turning?.side ?? 'through']++
        this.crossings++
        if (!v.counted) this.passed++
        const mask = v.counted ?? 0
        if (axis === 'cross' || !(mask & 1)) {
          if (axis === 'avenue') this.avenueVehicles++
          const travel = v.position - v.previous
          const fraction = travel > 0 ? (stop.at - v.length / 2 - v.previous) / travel : 0
          this.frameEntries.push({axis, fraction: Math.min(1, fraction)})
        }
        v.counted = mask | (axis === 'avenue' ? 1 : 2)
      }
      v.passing = stop
      v.turn = turning
      v.next++
    }
    if (v.passing && !v.turn && rear(v) > v.passing.exit) v.passing = undefined
    if (v.clearing && rear(v) > this.network.setbacks[v.lane.axis]) v.clearing = undefined
  }
}
