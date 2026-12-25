import { cameraController } from './cameraControl.ts'
import { custom } from './custom.ts'
import type { ScenarioId } from './network.ts'
import { scenarios } from './network.ts'
import { paired, sitePlans } from './phases.ts'
import type { SiteId } from './queretaro.ts'
import { actuated, fixed, greenTime, HZ, waitPriority, wave } from './signals.ts'
import type { Controller } from './signals.ts'
import { TrafficSimulation } from './simulation.ts'
import type { Settings } from './simulation.ts'
import type { TrafficPlan } from './traffic.ts'

export const controllers = { fixed, camera: {forSimulation: cameraController}, actuated, wait: waitPriority, wave, custom }
export type Policy = keyof typeof controllers
export type Metrics = ReturnType<TrafficSimulation['metrics']>
export interface Result {
  traffic?: TrafficPlan
  scenario: ScenarioId
  policy: Policy
  customName: string
  settings: Settings
  metrics: Metrics
  stopped: boolean
}

export function usesGreenLimit(policy: Policy) {
  return policy === 'camera' || policy === 'actuated'
}

export function availablePolicies(scenario: ScenarioId) {
  return (Object.keys(controllers) as Policy[]).filter(key => key !== 'wave' || !scenarios[scenario].site)
}

export function durationTicks(seconds: number) {
  const ticks = Math.round(seconds * HZ)
  if (!Number.isSafeInteger(ticks) || ticks < 1 || Math.abs(ticks / HZ - seconds) > 1e-8) {
    throw new RangeError('Use a positive duration in 0.05 second increments.')
  }
  return ticks
}

// Both real-time playback and batch runs stop at the same integer tick.
export function advanceTrial(sim: TrafficSimulation, endTick: number, steps: number, onStep?: () => void) {
  const end = Math.min(endTick, sim.ticks + steps)
  while (sim.ticks < end) {
    sim.step()
    onStep?.()
  }
  return sim.ticks >= endTick
}

export function result(sim: TrafficSimulation, policy: Policy, stopped = false, customName = '', includeTraffic = true): Result {
  const traffic = includeTraffic && sim.demand.snapshot()
  return { scenario: sim.scenario, policy, customName: policy === 'custom' ? customName : '',
    settings: {...sim.settings}, metrics: sim.metrics(), stopped, ...(traffic && {traffic}) }
}

export function sameDemand(a: Result, b: Result) {
  const inputs = ['model', 'seed', 'density', 'speedLimit', 'sideDemand', 'heavy', 'turns', 'leftTurns', 'variation', 'headway'] as const
  return a.scenario === b.scenario && a.metrics.time === b.metrics.time &&
    a.metrics.offered === b.metrics.offered && a.metrics.demandId === b.metrics.demandId &&
    JSON.stringify(a.traffic) === JSON.stringify(b.traffic) &&
    inputs.every(key => a.settings[key] === b.settings[key])
}

function timingKey(run: Result) {
  // Use the phase editor's ordered id-duration format even for untouched plans.
  const plan = sitePlans[run.scenario as SiteId] ?? paired
  const schedule = run.settings.schedule ?? plan.map((phase,i) =>
    (i + 1) + '-' + greenTime(phase,run.settings)).join('_')
  return JSON.stringify([schedule, run.settings.flashingGreen ?? 0, run.settings.yellow])
}

export function planKey(run: Result) {
  return JSON.stringify([run.policy, run.customName, timingKey(run)])
}

// Input rows already share a demand stream. Never silently substitute another
// timing plan if the matching fixed run has dropped out of history.
export function comparisonRows(rows: Result[], reference?: string) {
  const manual = rows.find(r => planKey(r) === reference)
  const fixed = new Map(rows.filter(r => r.policy === 'fixed').map(r => [timingKey(r), r]))
  return rows.map(run => {
    const baseline = manual ?? fixed.get(timingKey(run))
    const delta = baseline ? run.metrics.passed - baseline.metrics.passed : undefined
    return {run, baseline, delta}
  })
}

// History is newest first. Keep the selected run and one row per distinct plan.
export function comparableRuns(selected: Result, history: Result[]) {
  const plans = new Map([[planKey(selected), selected]])
  for (const run of history) {
    if (sameDemand(selected, run) && !plans.has(planKey(run))) plans.set(planKey(run), run)
  }
  const order = availablePolicies(selected.scenario)
  const timings = [...new Set(Array.from(plans.values(), timingKey))]
  return Array.from(plans.values()).sort((a, b) =>
    timings.indexOf(timingKey(a)) - timings.indexOf(timingKey(b)) ||
    order.indexOf(a.policy) - order.indexOf(b.policy))
}

export interface CustomPolicy {
  fn: Controller
  name: string
  reset?: () => void
}

// Yield often enough to let a browser display progress or cancel the experiment.
// Node clients can consume the same generator synchronously.
export function* compare(scenario: ScenarioId, settings: Settings, seconds: number, registered?: CustomPolicy,
    policies = availablePolicies(scenario), traffic?: TrafficPlan) {
  const end = durationTicks(seconds)
  const results: Result[] = []
  for (const [index, policy] of policies.entries()) {
    const extension = policy === 'custom' ? registered : undefined
    const sim = new TrafficSimulation(scenario, settings, extension?.fn ?? controllers[policy], traffic)
    extension?.reset?.()
    // Mesh visibility is costlier than the lane sensors. Keep cancellation
    // responsive on a four-junction corridor while sampling all approaches.
    const chunk = HZ * (policy === 'camera' ? 2 : 15)
    while (!advanceTrial(sim, end, chunk)) {
      yield (index + sim.ticks / end) / policies.length
    }
    const run = result(sim, policy, false, extension?.name)
    if (results.length && !sameDemand(results[0], run)) throw new Error('Inconsistent demand between runs')
    results.push(run)
    yield (index + 1) / policies.length
  }
  return results
}
