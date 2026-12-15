import { parseArgs } from 'node:util'
import { compare } from '../src/sim/backtest.ts'
import { trafficModels } from '../src/sim/demand.ts'
import type { TrafficModel } from '../src/sim/demand.ts'
import { comparisonCSV } from '../src/sim/export.ts'
import { scenarios } from '../src/sim/network.ts'
import type { ScenarioId } from '../src/sim/network.ts'
import { siteIds } from '../src/sim/queretaro.ts'
import { defaults } from '../src/sim/simulation.ts'

const {positionals, values} = parseArgs({
  allowPositionals: true,
  options: {
    model: {type: 'string', default: 'urban'}, seed: {type: 'string', default: '42'},
    seconds: {type: 'string', default: '300'}, density: {type: 'string', default: '60'},
    csv: {type: 'boolean'},
  },
})
const requested = positionals[0] ?? 'central'
if (positionals.length > 1 || (requested !== 'queretaro' && !Object.hasOwn(scenarios, requested))) {
  throw new RangeError('Choose queretaro or one of ' + Object.keys(scenarios).join(', '))
}
const model = values.model as TrafficModel
if (!trafficModels.includes(model)) throw new RangeError('Choose a model from ' + trafficModels.join(', '))
const seed = Number(values.seed), density = Number(values.density), seconds = Number(values.seconds)
if (!Number.isInteger(seed) || seed < 0 || seed > 2147483647) throw new RangeError('Invalid seed')
if (!Number.isInteger(density) || density < 0 || density > 100) throw new RangeError('Invalid density')
const ids = requested === 'queretaro' ? siteIds : [requested as ScenarioId]
const results = []
for (const id of ids) {
  const job = compare(id, {...defaults, speedLimit: scenarios[id].limit, seed, density, model}, seconds)
  let part = job.next()
  while (!part.done) part = job.next()
  results.push(...part.value)
}
if (values.csv) {
  console.log(comparisonCSV(results))
} else {
  console.table(results.map(({scenario, policy, metrics: m}) => ({
    scenario, policy, seconds, model, seed, arrivals: m.offered, blocked: m.blocked,
    passed: m.passed, crossings: m.crossings, stoppedVehicleSeconds: m.stoppedSeconds,
    byRoad: m.byRoad.map(r => r.name + ' ' + r.vehicles).join(' / '),
  })))
}
