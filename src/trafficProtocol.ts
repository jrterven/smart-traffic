import { validChanges, type DemandChange, type FlowTarget, type MapRotation } from './sim/traffic.ts'
import type { ScenarioId } from './sim/network.ts'
import type { TrafficModel } from './sim/demand.ts'

export interface TrafficRequest {
  requestId: string
  runId: string
  revision: number
  scenario: ScenarioId
  mapRotation?: MapRotation
  model: TrafficModel
  density: number
  sideDemand: number
  active: DemandChange[]
  canUndo?: boolean
  message: string
  context: {message: string, reply: string, mapRotation?: MapRotation}[]
  language: 'es' | 'en'
}
export interface Proposal {
  kind: 'apply' | 'clarify' | 'unsupported' | 'answer' | 'undo'
  changes: DemandChange[]
  question: string
  explanation: string
}

export function proposal(value: Proposal, targets: FlowTarget[]): Proposal {
  if (value && Object.keys(value).length === 4 && Array.isArray(value.changes) &&
      typeof value.question === 'string' && typeof value.explanation === 'string' &&
      value.question.length <= 600 && value.explanation.length <= 600) {
    const {kind, changes, question, explanation} = value
    if (kind === 'apply' && !question && !explanation) return {...value, changes: validChanges(changes, targets)}
    if (!changes.length && ((kind === 'clarify' && question.trim() && !explanation) ||
        ((kind === 'unsupported' || kind === 'answer') && !question && explanation.trim()) ||
        (kind === 'undo' && !question && !explanation))) return value
  }
  throw new Error('Invalid proposal')
}
