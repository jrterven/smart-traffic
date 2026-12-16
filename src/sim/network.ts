import { siteIds, sites, streetPath } from './queretaro.ts'
import type { Path, Pose, Site, SiteId, Street } from './queretaro.ts'
import { paired, serves, sitePlans } from './phases.ts'
import type { Plan } from './phases.ts'

// Distances are metres. Positive x points right, positive y points down.
// Lane coordinates always increase in the direction of travel.
export const WIDTH = 3.45
export const AVENUE_END = 166
export const CROSS_END = 125
export const LINE = 4.1
export type Axis = 'avenue' | 'cross'
export type Direction = 1 | -1

export interface Scenario {
  name: string
  description: string
  lanes: number
  median: number
  spacing: number
  sides: Street[]
  crossLanes: number
  limit: number
  tiles: number[]
  site?: Site
}

export const corridors = {
  central: {
    name: 'Central Avenue', description: 'Six lanes · Four-way intersections',
    lanes: 3, median: 2.4, spacing: 64, crossLanes: 2, limit: 50,
    sides: ['four-way', 'four-way', 'four-way', 'four-way'],
    tiles: [6, 0, 1, 10, 7, 11, 3, 4, 5, 9],
  },
  park: {
    name: 'Park Boulevard', description: 'Four lanes · Two T-junctions',
    lanes: 2, median: 4.6, spacing: 67, crossLanes: 1, limit: 40,
    sides: ['four-way', 'south-arm', 'north-arm', 'four-way'],
    tiles: [6, 5, 3, 1, 0, 4, 9, 10, 11, 7],
  },
  market: {
    name: 'Market Street', description: 'Four lanes · One-way side streets',
    lanes: 2, median: 0, spacing: 56, crossLanes: 1, limit: 40,
    sides: ['southbound', 'northbound', 'southbound', 'northbound'],
    tiles: [9, 2, 7, 4, 10, 5, 11, 8, 0, 1],
  },
  garden: {
    name: 'Garden Lane', description: 'Two lanes · Local streets',
    lanes: 1, median: 0, spacing: 54, crossLanes: 1, limit: 30,
    sides: ['four-way', 'north-arm', 'four-way', 'south-arm'],
    tiles: [10, 9, 5, 3, 4, 11, 6, 0, 1, 7],
  },
} as const satisfies Record<string, Scenario>

function siteScenario(site: Site): Scenario {
  const {avenue, cross} = site
  return {
    name: avenue.name + ' × ' + cross.name,
    description: site.district,
    lanes: avenue.lanes, crossLanes: cross.lanes, median: avenue.median,
    limit: site.limit, spacing: 0, sides: [site.layout], tiles: [], site,
  }
}
export type ScenarioId = keyof typeof corridors | SiteId
export const scenarios: Record<ScenarioId, Scenario> = {
  ...corridors,
  ...Object.fromEntries(siteIds.map(id => [id, siteScenario(sites[id])])) as Record<SiteId, Scenario>,
}
export interface Junction {
  id: number
  x: number
  north: boolean
  south: boolean
  oneWay: Direction | 0
}

export interface Turn {
  side: 'left' | 'right'
  lane: Lane
  start: number
  radius: number
  end: number
}
export interface Stop {
  id: number
  at: number
  exit: number
  mustTurn: boolean
  turn?: Turn
  left?: Turn
}
export interface Lane {
  id: number
  axis: Axis
  dir: Direction
  lateral: number
  index: number
  source: boolean
  stops: Stop[]
  end: number
  street?: number
  path?: Path
}
export interface Network {
  scenario: Scenario
  plan: Plan
  approaches: Approach[]
  junctions: Junction[]
  lanes: Lane[]
  halfMain: number
  halfCross: number
  setbacks: Record<Axis, number>
  paths?: Record<Axis, Path>
}

export interface Approach {
  axis: Axis
  dir: Direction
  from: string
  through: boolean
  left: boolean
  right: boolean
}

// Bearings describe where vehicles come from, in the north-up map.
function origin(path: Path, dir: Direction) {
  const { x, y } = path(-dir * 40, 0)
  const octant = Math.round(Math.atan2(y, x) * 4 / Math.PI)
  return ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'][(octant + 8) % 8]
}

const directions = [1, -1] as const

export function network(id: ScenarioId): Network {
  const scenario: Scenario = scenarios[id]
  const { lanes: count, crossLanes, median, spacing, sides, site } = scenario
  const plan = site ? sitePlans[id as SiteId] : paired
  const paths = site ? { avenue: streetPath(site.avenue.line), cross: streetPath(site.cross.line) } : undefined
  const crossMedian = site?.cross.median ?? 0
  const singleDirection = site && (site.layout === 'northbound' || site.layout === 'southbound')
  const halfMain = WIDTH * count + median / 2 + 0.35
  const halfCross = WIDTH * crossLanes / (singleDirection ? 2 : 1) + crossMedian / 2 + 0.35
  // Reserve the entire intersection of two strips, including the acute corners.
  // A perpendicular crossing reduces to the other street's half width plus LINE.
  const angle = paths ? paths.cross(0, 0).angle - paths.avenue(0, 0).angle : Math.PI / 2
  const skew = paths ? Math.abs(Math.cos(angle)) : 0
  const span = Math.abs(Math.sin(angle))
  const setbacks = {
    avenue: (halfCross + halfMain * skew) / span + LINE,
    cross: (halfMain + halfCross * skew) / span + LINE,
  }
  const junctions: Junction[] = sides.map((side, i) => ({
    id: i, x: (i - (sides.length - 1) / 2) * spacing,
    north: side !== 'south-arm', south: side !== 'north-arm',
    oneWay: side === 'northbound' ? -1 : side === 'southbound' ? 1 : 0,
  }))
  const lanes: Lane[] = []
  const main = new Map<number, Lane>()
  const addLane = (options: Omit<Lane, 'id' | 'stops'>) => {
    const lane: Lane = { ...options, path: paths?.[options.axis], id: lanes.length, stops: [] }
    if (site) lane.end = 115
    lanes.push(lane)
    return lane
  }

  for (const dir of directions) {
    for (let index = 0; index < count; index++) {
      const lane = addLane({ axis: 'avenue', dir, index, end: AVENUE_END,
        lateral: dir * (median / 2 + WIDTH * (index + 0.5)), source: true })
      for (const j of dir === 1 ? junctions : [...junctions].reverse()) {
        const center = dir * j.x
        lane.stops.push({ id: j.id, at: center - setbacks.avenue,
          exit: center + setbacks.avenue, mustTurn: false })
      }
      if (index === count - 1) main.set(dir, lane)
    }
  }

  for (const j of junctions) {
    for (const dir of directions) {
      if (j.oneWay && dir !== j.oneWay) continue
      const source = dir === 1 ? j.north : j.south
      const destination = dir === 1 ? j.south : j.north && !site?.northEntryOnly
      const size = j.oneWay && !site ? crossLanes * 2 : crossLanes
      for (let index = 0; index < size; index++) {
        const offset = (index + 0.5 - (j.oneWay ? size / 2 : 0)) * WIDTH + crossMedian / 2
        const cross = addLane({ axis: 'cross', dir, index, street: j.id, source,
          lateral: j.x - dir * offset, end: CROSS_END })
        if (source) {
          const stop: Stop = { id: j.id, at: -setbacks.cross, exit: setbacks.cross, mustTurn: !destination }
          const straightOnly = site?.northEntryOnly && dir === 1
          if (index === size - 1 && !straightOnly) stop.turn = connect(cross, main.get(-dir)!, setbacks)
          cross.stops.push(stop)
        }
        if (destination && index === size - 1) {
          const avenue = main.get(dir)!
          avenue.stops.find(s => s.id === j.id)!.turn = connect(avenue, cross, setbacks)
        }
      }
    }
  }
  const approaches: Approach[] = []
  if (paths) {
    for (const axis of ['avenue','cross'] as const) for (const dir of directions) {
      const incoming = lanes.filter(l => l.source && l.axis === axis && l.dir === dir)
      if (!incoming.length) continue
      const left = plan.some(p => serves(p, axis, dir, true))
      const inner = incoming[0]
      if (left) {
        // Left turns connect the two inner lanes. For example, east to north.
        const outDir = axis === 'avenue' ? -dir : dir
        const out = lanes.find(l => l.axis !== axis && l.dir === outDir && l.index === 0)!
        inner.stops[0].left = connect(inner, out, setbacks, 'left')
      }
      approaches.push({axis, dir, from: origin(paths[axis], dir), left,
        through: !inner.stops[0].mustTurn, right: incoming.some(l => !!l.stops[0].turn)})
    }
  }
  return { scenario, plan, approaches, junctions, lanes, halfMain, halfCross, paths, setbacks }
}

function connect(from: Lane, to: Lane, setbacks: Network['setbacks'], side: Turn['side'] = 'right'): Turn {
  const radius = 5.3
  if (from.path) {
    const start = -setbacks[from.axis] + 0.85
    const end = setbacks[to.axis] - 0.85
    // Use the chord to estimate an equivalent quarter-circle travel distance.
    const a = mapped(from, start), b = mapped(to, end)
    return { side, lane: to, start, end, radius: Math.hypot(b.x - a.x, b.y - a.y) / Math.SQRT2 }
  }
  return { side, lane: to, start: to.lateral * from.dir - radius, radius,
    end: from.lateral * to.dir + radius }
}

function mapped(lane: Lane, position: number): Pose {
  const p = lane.path!(position * lane.dir, lane.lateral * (lane.axis === 'avenue' ? 1 : -1))
  return { ...p, angle: p.angle + (lane.dir < 0 ? Math.PI : 0) }
}

export function coordinates(lane: Lane, position: number, turn?: Turn): Pose {
  if (lane.path) {
    if (!turn || position <= turn.start) return mapped(lane, position)
    // The same tangent at each end keeps turns continuous on angled streets.
    const a = mapped(lane, turn.start), b = mapped(turn.lane, turn.end)
    const t = Math.min(1, (position - turn.start) / (turn.radius * Math.PI / 2)), u = 1 - t
    const k = Math.hypot(b.x - a.x, b.y - a.y) * 0.39
    const x1 = a.x + Math.cos(a.angle)*k, y1 = a.y + Math.sin(a.angle)*k
    const x2 = b.x - Math.cos(b.angle)*k, y2 = b.y - Math.sin(b.angle)*k
    const dx = u*u*(x1-a.x) + 2*u*t*(x2-x1) + t*t*(b.x-x2)
    const dy = u*u*(y1-a.y) + 2*u*t*(y2-y1) + t*t*(b.y-y2)
    return { x: u**3*a.x + 3*u*u*t*x1 + 3*u*t*t*x2 + t**3*b.x,
      y: u**3*a.y + 3*u*u*t*y1 + 3*u*t*t*y2 + t**3*b.y, angle: Math.atan2(dy, dx) }
  }
  const a = lane.axis === 'avenue' ? (lane.dir === 1 ? 0 : Math.PI) : lane.dir * Math.PI / 2
  const angle = turn ? Math.max(0, (position - turn.start) / turn.radius) : 0
  const s = angle && turn ? turn.start + Math.sin(angle) * turn.radius : position
  const d = angle && turn ? (1 - Math.cos(angle)) * turn.radius : 0
  return {
    x: lane.axis === 'avenue' ? s * lane.dir : lane.lateral - d * lane.dir,
    y: lane.axis === 'avenue' ? lane.lateral + d * lane.dir : s * lane.dir,
    angle: a + angle,
  }
}
