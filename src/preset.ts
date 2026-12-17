import { availablePolicies } from './sim/backtest.ts'
import type { Policy } from './sim/backtest.ts'
import { trafficModels } from './sim/demand.ts'
import type { TrafficModel } from './sim/demand.ts'
import { scenarios } from './sim/network.ts'
import type { ScenarioId } from './sim/network.ts'
import { scheduledPhases, sitePlans } from './sim/phases.ts'
import type { SiteId } from './sim/queretaro.ts'
import { MIN_GREEN } from './sim/signals.ts'
import { defaults, defaultsFor } from './sim/simulation.ts'
import type { Settings } from './sim/simulation.ts'

type Slider = [string, number, number, number, string]
export const sliders = {
  density: ['Traffic density', 0, 100, 1, '%'],
  speedLimit: ['Speed limit', 20, 80, 5, ' km/h'],
  avenueGreen: ['Avenue green', 6, 70, 1, ' s'],
  crossGreen: ['Cross street green', 6, 70, 1, ' s'],
  turnGreen: ['Green with turn arrow', 5, 60, 1, ' s'],
  flashingGreen: ['Flashing green', 0, MIN_GREEN, 1, ' s'],
  yellow: ['Yellow light', 2, 6, 1, ' s'],
  heavy: ['Buses and trucks', 0, 100, 1, '%'],
  turns: ['Right turns from curb lane', 0, 100, 1, '%'],
  leftTurns: ['Left turns from inner lane', 0, 100, 1, '%'],
  variation: ['Speed variation', 0, 30, 1, '%'],
  headway: ['Following time', 0.8, 3, 0.1, ' s'],
  sideDemand: ['Side street demand relative to avenue', 0, 150, 5, '%'],
} satisfies Record<Exclude<keyof Settings, 'seed' | 'model' | 'schedule'>, Slider>
export type SliderKey = keyof typeof sliders

const keys = Object.keys(sliders) as SliderKey[]

// The old share dialog serialized all these fields. Keep the list fixed so
// adding a slider won't change how old trials or short site links load.
// Registered callbacks did not include a controller parameter.
const legacyReplayFields = ['site','model','seed','seconds','density','speedLimit',
  'avenueGreen','crossGreen','turnGreen','yellow','heavy','turns','leftTurns','variation','headway','sideDemand']

export function switchPreset(from: ScenarioId, to: ScenarioId, settings: Settings): Settings {
  // Keep shared sliders between generic plans, but isolate local measurements.
  const {avenueGreen, crossGreen, yellow} = scenarios[to].site?.timing ??
    (scenarios[from].site?.timing ? defaults : settings)
  const flashingGreen = scenarios[from].site && scenarios[to].site ? settings.flashingGreen : defaultsFor(to).flashingGreen
  return {...settings, schedule: undefined, speedLimit: scenarios[to].limit, avenueGreen, crossGreen, flashingGreen, yellow}
}

export function readPreset(params: URLSearchParams, scenario: ScenarioId) {
  function number(key: string, min: number, max: number, increment: number, fallback: number) {
    const raw = params.get(key)?.trim()
    const value = Number(raw)
    const step = (value - min) / increment
    const aligned = Number.isInteger(increment) ? Number.isInteger(step) : Math.abs(step - Math.round(step)) < 1e-7
    return raw && value >= min && value <= max && aligned ? value : fallback
  }
  const settings = defaultsFor(scenario)
  if (!params.has('flashingGreen') && legacyReplayFields.every(key => params.has(key))) {
    settings.flashingGreen = 0
  }
  for (const key of keys) {
    if (key === 'flashingGreen' && !scenarios[scenario].site) continue
    const [,min,max,step] = sliders[key]
    settings[key] = number(key, min, max, step, settings[key])
  }
  settings.seed = number('seed', 0, 2147483647, 1, defaults.seed)
  const model = params.get('model') as TrafficModel
  if (trafficModels.includes(model)) settings.model = model
  const schedule = params.get('schedule')
  if (schedule && scenarios[scenario].site && scheduledPhases(schedule, sitePlans[scenario as SiteId])) {
    settings.schedule = schedule
  }
  const policy = params.get('controller') as Policy
  const seconds = params.get('seconds') === 'manual' ? null : number('seconds', 0.05, 86400, 0.05, 300)
  return { settings, seconds, policy: availablePolicies(scenario).includes(policy) ? policy : 'fixed' as const }
}

export function presetURL(base: URL, scenario: ScenarioId, settings: Settings, policy: Policy, seconds: number | null) {
  const url = new URL(base.pathname, base.origin)
  const params = url.searchParams
  if (base.searchParams.get('lang') === 'es') params.set('lang', 'es')
  params.set('site', scenario)
  params.set('model', settings.model)
  params.set('seed', String(settings.seed))
  params.set('seconds', String(seconds ?? 'manual'))
  params.set('controller', policy)
  if (settings.schedule) params.set('schedule', settings.schedule)
  for (const key of keys) {
    if (key === 'flashingGreen' && !scenarios[scenario].site) continue
    params.set(key, String(settings[key]))
  }
  return url
}
