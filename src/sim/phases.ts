import type { Axis, Direction } from './network.ts'
import type { SiteId } from './queretaro.ts'

// One entry per green interval. A zero direction serves both approaches.
// A protected left always belongs to a single incoming direction.
export type GreenPhase = {
  axis: Axis
  dir: Direction | 0
  left: boolean
  extension: boolean
  seconds?: number
}
export type Plan = readonly GreenPhase[]

const avenue = {axis: 'avenue', dir: 0, left: false, extension: false} as const
const cross = {axis: 'cross', dir: 0, left: false, extension: false} as const
export const paired: Plan = [avenue, cross]

function single(axis: Axis, dir: Direction, left = false, extension = false): GreenPhase {
  return {axis, dir, left, extension}
}

// See docs/queretaro.md for the source and limitations of each sequence.
// These are vehicle movements for simulation, including provisional splits.
export const sitePlans: Record<SiteId, Plan> = {
  'cerro-blanco-fray-luis': [
    single('avenue', 1, true), single('cross', 1, true),
    single('avenue', -1, true), single('cross', -1, true),
  ],
  'constituyentes-pasteur': [
    avenue, single('avenue', -1, true, true), single('avenue', 1, true, true), cross,
  ],
  'constituyentes-corregidora': [avenue, single('avenue', 1, true, true), cross],
  'constituyentes-20-noviembre': [avenue, single('cross', 1), single('cross', -1)],
  'constituyentes-plateros': [
    avenue, cross, single('cross', -1, true, true), single('cross', 1, true, true),
  ],
  'zaragoza-corregidora': [avenue, single('cross', -1)],
  'zaragoza-pasteur': [avenue, single('cross', 1), single('cross', -1, true)],
  'ejercito-acordada': [avenue, single('cross', 1)],
  'birlain-marques': paired,
  'centro-sur-fray-luis': paired,
}

export function serves(phase: GreenPhase, axis: Axis, dir: Direction, left = false) {
  return phase.axis === axis && (!phase.dir || phase.dir === dir) && (!left || phase.left)
}

// A schedule reorders entire movement groups and assigns integer green times.
// Only permutations of the original plan are valid, so no approach can be
// skipped or combined with another, including when opening a shared URL.
export function scheduledPhases(code: string, plan: Plan) {
  const rows = code.split('_')
  if (rows.length !== plan.length) return
  const order: number[] = []
  const phases: GreenPhase[] = []
  for (const row of rows) {
    if (!/^[1-9]-[1-9]\d{0,2}$/.test(row)) return
    const [id, seconds] = row.split('-').map(Number)
    if (id > plan.length || order.includes(id) || seconds < 5 || seconds > 180) return
    order.push(id)
    phases.push({...plan[id - 1], seconds})
  }
  return {order, phases}
}
