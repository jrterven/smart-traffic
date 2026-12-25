import type { Lane, Network } from './network.ts'

export interface FlowTarget {
  targetId: string
  road: string
  from: string
  toward: string
  mustTurn: boolean
  laneIds: number[]
}
export interface DemandChange { targetId: string, percent: number }
export interface DemandEvent { tick: number, order: number, changes: DemandChange[] }
export interface TrafficPlan { initialDemand: DemandChange[], events: DemandEvent[] }

export const MAX_PERCENT = 500
export const bearings = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE']
export type MapRotation = 0 | 90
const sides = ['right','down-right','down','down-left','left','up-left','up','up-right']

// Keep geographic bearings and flow IDs fixed. Only their screen positions rotate.
function screenIndex(bearing:string, rotation:MapRotation) {
  return (bearings.indexOf(bearing) + rotation / 45) % bearings.length
}
export const headingArrow = (bearing:string, rotation:MapRotation = 0) => '→↘↓↙←↖↑↗'[screenIndex(bearing,rotation)]
export const screenSide = (bearing:string, rotation:MapRotation) => sides[screenIndex(bearing,rotation)]
export function screenCompass(rotation:MapRotation) {
  return Object.fromEntries(['N','E','S','W'].map(bearing=>[screenSide(bearing,rotation),bearing]))
}

function bearing(lane: Lane, end: number) {
  if (!lane.path) return lane.axis === 'avenue' ? (end > 0 ? 'E' : 'W') : (end > 0 ? 'S' : 'N')
  const {x, y} = lane.path(end * 40, 0)
  return bearings[(Math.round(Math.atan2(y, x) * 4 / Math.PI) + 8) % 8]
}

// Lane IDs are local to a network. Only the stable group ID travels across runs.
export function flowTargets(net: Network) {
  const groups = new Map<string, FlowTarget>()
  for (const lane of net.lanes) {
    if (!lane.source) continue
    const avenue = lane.axis === 'avenue'
    const junction = 'J' + ((lane.street ?? 0) + 1)
    const targetId = (avenue ? 'avenue:' : 'cross:' + junction + ':') + lane.dir
    const road = net.scenario.site?.[lane.axis].name ?? (avenue ? net.scenario.name : 'Cross street ' + junction)
    if (!groups.has(targetId)) groups.set(targetId, {
      targetId, road, from: bearing(lane, -lane.dir), toward: bearing(lane, lane.dir),
      mustTurn: lane.stops[0].mustTurn, laneIds: [],
    })
    groups.get(targetId)!.laneIds.push(lane.id)
  }
  return Array.from(groups.values())
}

export function validChanges(input: unknown, targets: FlowTarget[]): DemandChange[] {
  if (!Array.isArray(input) || !input.length || input.length > targets.length) throw new Error('Invalid number of changes')
  const seen = new Set<string>()
  return input.map(item => {
    if (!item || typeof item !== 'object' || Object.keys(item).length !== 2 ||
        !targets.some(t => t.targetId === item.targetId) || seen.has(item.targetId)) {
      throw new Error('Unknown or repeated direction')
    }
    const {targetId, percent} = item
    if (!Number.isFinite(percent) || percent < 0 || percent > MAX_PERCENT) throw new Error('Invalid demand percentage')
    seen.add(targetId)
    return {targetId, percent}
  }).sort((a, b) => a.targetId < b.targetId ? -1 : 1)
}

export function checkedPlan(plan: TrafficPlan, targets: FlowTarget[], duration = Infinity): TrafficPlan {
  if (!plan || !Array.isArray(plan.initialDemand) || !Array.isArray(plan.events)) throw new Error('Invalid timeline')
  const initialDemand = plan.initialDemand.length ? validChanges(plan.initialDemand, targets).filter(c => c.percent !== 100) : []
  let previous = -1
  const events = plan.events.map((event, order) => {
    if (!event || !Number.isSafeInteger(event.tick) || event.tick < 0 || event.tick >= duration ||
        event.tick < previous || event.order !== order) throw new Error('Invalid time or event order')
    previous = event.tick
    return {tick: event.tick, order, changes: validChanges(event.changes, targets)}
  })
  return {initialDemand, events}
}

// A pending command is visible immediately, but only becomes trial history when
// the next simulation step starts. Stopping while paused discards unplayed edits.
export class DemandTimeline {
  readonly targets: FlowTarget[]
  readonly factors: Float64Array
  revision = 0
  private initial: DemandChange[]
  private events: DemandEvent[]
  private cursor = 0
  private applied = new Map<string, number>()
  private pending: DemandChange[][] = []

  constructor(net: Network, plan?: TrafficPlan) {
    this.targets = flowTargets(net)
    this.factors = new Float64Array(net.lanes.length).fill(1)
    const data = plan && checkedPlan(plan, this.targets)
    this.initial = data?.initialDemand ?? []
    this.events = data?.events ?? []
    this.apply(this.initial)
  }

  get remaining() { return this.events.length - this.cursor }
  get waiting() { return this.pending.length > 0 }
  get active(): DemandChange[] {
    const values = new Map(this.applied)
    for (const batch of this.pending) for (const c of batch) values.set(c.targetId, c.percent)
    return this.targets.flatMap(({targetId}) => {
      const percent = values.get(targetId) ?? 100
      return percent === 100 ? [] : [{targetId, percent}]
    })
  }

  queue(input: DemandChange[]) {
    if (this.remaining) throw new Error('Switch to live mode before editing')
    const changes = validChanges(input, this.targets)
    const current = this.active
    const effective = changes.filter(c => (current.find(a => a.targetId === c.targetId)?.percent ?? 100) !== c.percent)
    if (effective.length) {
      this.pending.push(effective)
      this.revision++
    }
    return effective
  }

  continueLive() {
    this.events.length = this.cursor
    this.revision++
  }

  private apply(changes: DemandChange[]) {
    for (const {targetId, percent} of changes) {
      this.applied.set(targetId, percent)
      for (const lane of this.targets.find(t => t.targetId === targetId)!.laneIds) this.factors[lane] = percent / 100
    }
  }

  step(tick: number) {
    // Live batches already changed the visible state and its revision when
    // queued. Committing them must not invalidate a follow-up in flight.
    const live = this.waiting
    if (this.pending.length) {
      for (const changes of this.pending) this.events.push({tick, order: this.events.length, changes})
      this.pending = []
    }
    while (this.events[this.cursor]?.tick === tick) {
      this.apply(this.events[this.cursor++].changes)
      if (!live) this.revision++
    }
  }

  snapshot(includeFuture = false): TrafficPlan | undefined {
    const end = includeFuture ? this.events.length : this.cursor
    if (!this.initial.length && !end) return
    return structuredClone({initialDemand: this.initial, events: this.events.slice(0, end)})
  }
}
