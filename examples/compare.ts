import { TrafficSimulation } from '../src/sim/simulation.ts'
import { actuated, fixed, HZ, wave } from '../src/sim/signals.ts'
import { custom } from '../src/sim/custom.ts'
import { scenarios } from '../src/sim/network.ts'
import type { ScenarioId } from '../src/sim/network.ts'
import { siteIds } from '../src/sim/queretaro.ts'

const seconds = 300
const results = []
const requested = process.argv[2] ?? 'central'
if (requested !== 'queretaro' && !Object.hasOwn(scenarios, requested)) {
  console.error('Choose queretaro or one of ' + Object.keys(scenarios).join(', '))
  process.exit(1)
}
const ids = requested === 'queretaro' ? siteIds : [requested as ScenarioId]
for (const id of ids) {
  for (const [policy, controller] of Object.entries({ fixed, wave, actuated, custom })) {
    if (scenarios[id].site && controller === wave) continue
    const sim = new TrafficSimulation(id, { seed: 42, density: 60 }, controller)
    for (let step = 0; step < seconds * HZ; step++) sim.step()
    const m = sim.metrics()
    results.push({ scenario: id, policy, completedTrips: m.completed, stoppedVehicleSeconds: Math.round(m.stoppedSeconds),
      remainingVehicles: m.active, blockedArrivals: m.blocked })
  }
}
console.table(results)
