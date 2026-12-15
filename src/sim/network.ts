// Distances are metres. Positive x points right, positive y points down.
// Lane coordinates always increase in the direction of travel.
export const WIDTH = 3.45
export const AVENUE_END = 166
export const CROSS_END = 125
export const LINE = 4.1
export type Axis = 'avenue' | 'cross'
export type Direction = 1 | -1
type Street = 'four-way' | 'north-arm' | 'south-arm' | 'northbound' | 'southbound'

export interface Scenario {
  name: string
  description: string
  lanes: number
  median: number
  spacing: number
  sides: [Street, Street, Street, Street]
  crossLanes: number
  limit: number
  tiles: number[]
}

export const scenarios = {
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

export type ScenarioId = keyof typeof scenarios
export interface Junction {
  id: number
  x: number
  north: boolean
  south: boolean
  oneWay: Direction | 0
}

export interface Turn {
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
}
export interface Network {
  scenario: Scenario
  junctions: Junction[]
  lanes: Lane[]
  halfMain: number
  halfCross: number
}

const directions = [1, -1] as const

export function network(id: ScenarioId): Network {
  const scenario: Scenario = scenarios[id]
  const { lanes: count, crossLanes, median, spacing, sides } = scenario
  const halfMain = WIDTH * count + median / 2 + 0.35
  const halfCross = WIDTH * crossLanes + 0.35
  const junctions: Junction[] = sides.map((side, i) => ({
    id: i, x: (i - 1.5) * spacing,
    north: side !== 'south-arm', south: side !== 'north-arm',
    oneWay: side === 'northbound' ? -1 : side === 'southbound' ? 1 : 0,
  }))
  const lanes: Lane[] = []
  const main = new Map<number, Lane>()
  const addLane = (options: Omit<Lane, 'id' | 'stops'>) => {
    const lane: Lane = { ...options, id: lanes.length, stops: [] }
    lanes.push(lane)
    return lane
  }

  for (const dir of directions) {
    for (let index = 0; index < count; index++) {
      const lane = addLane({ axis: 'avenue', dir, index, end: AVENUE_END,
        lateral: dir * (median / 2 + WIDTH * (index + 0.5)), source: true })
      for (const j of dir === 1 ? junctions : [...junctions].reverse()) {
        const center = dir * j.x
        lane.stops.push({ id: j.id, at: center - halfCross - LINE,
          exit: center + halfCross + LINE, mustTurn: false })
      }
      if (index === count - 1) main.set(dir, lane)
    }
  }

  for (const j of junctions) {
    for (const dir of directions) {
      if (j.oneWay && dir !== j.oneWay) continue
      const source = dir === 1 ? j.north : j.south
      const destination = dir === 1 ? j.south : j.north
      const size = j.oneWay ? crossLanes * 2 : crossLanes
      for (let index = 0; index < size; index++) {
        const offset = (index + 0.5 - (j.oneWay ? crossLanes : 0)) * WIDTH
        const cross = addLane({ axis: 'cross', dir, index, street: j.id, source,
          lateral: j.x - dir * offset, end: CROSS_END })
        if (source) {
          const stop: Stop = { id: j.id, at: -halfMain - LINE, exit: halfMain + LINE, mustTurn: !destination }
          if (index === size - 1) stop.turn = connect(cross, main.get(-dir)!)
          cross.stops.push(stop)
        }
        if (destination && index === size - 1) {
          const avenue = main.get(dir)!
          avenue.stops.find(s => s.id === j.id)!.turn = connect(avenue, cross)
        }
      }
    }
  }
  return { scenario, junctions, lanes, halfMain, halfCross }
}

function connect(from: Lane, to: Lane): Turn {
  const radius = 5.3
  return { lane: to, start: to.lateral * from.dir - radius, radius,
    end: from.lateral * to.dir + radius }
}

export function coordinates(lane: Lane, position: number, turn?: Turn) {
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
