import { TrafficSimulation } from '../src/sim/simulation.ts'
import { actuated, fixed, HZ, wave } from '../src/sim/signals.ts'
import { custom } from '../src/sim/custom.ts'

const seconds = 300
const results = []
for (const [policy, controller] of Object.entries({ fixed, wave, actuated, custom })) {
  const sim = new TrafficSimulation('central', { seed: 42, density: 60 }, controller)
  for (let step = 0; step < seconds * HZ; step++) sim.step()
  const m = sim.metrics()
  results.push({ policy, completedTrips: m.completed, stoppedVehicleSeconds: Math.round(m.stoppedSeconds),
    remainingVehicles: m.active, blockedArrivals: m.blocked })
}
console.table(results)
