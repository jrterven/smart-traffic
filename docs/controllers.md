# Signal controller API

The engine accepts a requested green axis at each junction. Return `'avenue'` for the first named street or `'cross'` for the second. The signal state machine handles the transition. Each [Querétaro site](queretaro.md) has one junction, J1 at index 0. Test corridors have four junctions numbered J1 to J4, indexed 0 to 3 from west to east, with the avenue running east–west.

## Try a policy in the live simulator

Open [Smart Traffic](https://jrterven.github.io/smart-traffic/) and use your browser's developer console. This example holds the current green while it has more traffic, with a 20 second limit when the other approach has demand.

```js
const traffic = window.smartTraffic
traffic.pause()
traffic.registerController(state => {
  const { axis, elapsed } = state
  const other = axis === 'avenue' ? 'cross' : 'avenue'
  if (!state[other].approaching) return axis
  if (elapsed >= 20 || state[other].queued > state[axis].queued) return other
  return axis
})
traffic.reset()
traffic.resume()
```

Registration selects **Custom controller** immediately. A refresh restores the bundled example. Use `traffic.scenario()` for the scenario ID, `traffic.observe()` for the array of one or four junction snapshots and `traffic.metrics()` for the network. Reset preserves the selected controller and pause state. Reset any state stored in your own callback between trials.

To keep a policy in source control, edit [src/sim/custom.ts](../src/sim/custom.ts), run `npm run dev` and choose **Custom controller**. The [built-in policies](../src/sim/signals.ts) implement the same interface.

## Controller contract

```ts
type Axis = 'avenue' | 'cross'
type Controller = (state: JunctionState) => Axis
```

The simulator calls a synchronous controller once per junction per tick. It collects all requests before changing any signals. Keep callbacks fast and return a valid axis even during yellow and clearance. If a browser callback throws or returns an invalid value, playback pauses and switches to fixed time.

| State field | Meaning |
| --- | --- |
| `id`, `x` | Zero-based junction index and eastward position in metres relative to corridor center |
| `time` | Simulation seconds since the start of the trial |
| `axis` | Current axis, or the outgoing axis during yellow and clearance |
| `stage` | `green`, `yellow` or `clearance` |
| `elapsed` | Seconds in the current stage |
| `avenue`, `cross` | Separate detectors for the two roads, aggregated over directions |
| `occupied` | At least one vehicle is still traversing the controlled area |
| `timing` | `avenueGreen`, `crossGreen` and `yellow`, in seconds |
| `speedLimit` | Configured speed limit in km/h |

Each detector reports `approaching` (vehicles within 45 m of their next stop line), `queued` (the subset moving below 0.5 m/s) and `wait` (the sum of those approaching vehicles' accumulated stop time across their trips since trial start). Vehicles already inside the junction are excluded.

A change request during green takes effect after a minimum green of five seconds. The outgoing axis turns yellow for the configured duration, then both directions remain red for at least one second and until the controlled area clears. Requests during this transition cannot interrupt it. A vehicle that is too close to stop at the onset of yellow can proceed if downstream space is available. A controller can hold a green indefinitely. Implement a maximum wait or service rule in your policy if you need one.

## Run without a browser

Use [examples/compare.ts](../examples/compare.ts) as a starting point. Run it with `node examples/compare.ts queretaro` for all ten intersections or pass a single scenario ID. It evaluates the controllers for five simulated minutes each, using the same initial conditions and offered traffic within each location. For external decisions, import the engine directly.

```ts
import { TrafficSimulation } from './src/sim/simulation.ts'
import { HZ } from './src/sim/signals.ts'
import type { Axis } from './src/sim/network.ts'

const env = new TrafficSimulation('constituyentes-pasteur', { density: 60, seed: 42 })
let state = env.observe()
for (let second = 0; second < 300; second++) {
  const actions: Axis[] = state.map(j =>
    j.cross.queued > j.avenue.queued ? 'cross' : 'avenue'
  )
  for (let i = 0; i < HZ; i++) env.step(actions)
  state = env.observe()
}
console.log(env.metrics())
```

- `new TrafficSimulation(scenario, settings, controller)` creates a run. Use a [city site ID](queretaro.md#site-catalog) or `central`, `park`, `market` and `garden`. Settings and controller are optional. The constructor defaults to `central` for compatibility. The browser opens `constituyentes-pasteur` by default.
- `reset(seed, warmupSeconds)` returns fresh observations. The default 48 second warmup uses a staggered fixed-time plan for every controller. Use `reset(42, 0)` for an empty road. Counters and vehicle waits reset at simulation time zero.
- `step()` advances one tick (0.05 s). `step(actions)` applies one request per junction in observation order, for example `step(['cross'])` at a city site. An omitted entry uses the configured controller. Hold requests over multiple ticks to choose a longer decision interval.
- `observe()` returns independent snapshots. `metrics()` reports network statistics. The engine has no dependency on the DOM or wall clock.

## Reading results

The traffic density slider represents offered demand. At 100%, each avenue entry lane requests an average of 1,150 vehicles/hour. The side-street percentage scales that rate per entry lane. Each source has a separate seeded random stream. If a candidate cannot enter, the simulator counts a blocked arrival and discards it. A trial's controllers can therefore admit different numbers of vehicles from the same demand stream.

| Metric | Interpretation |
| --- | --- |
| `time` | Elapsed simulated seconds |
| `active`, `stopped` | Vehicles on the entire network, including approaches outside the viewport, and the subset below 0.5 m/s |
| `meanSpeed`, `meanWait` | Active vehicles' current mean speed in km/h and mean accumulated stop time in seconds |
| `completed` | Vehicles that exited the network, including those present at time zero |
| `admitted`, `blocked` | Accepted and rejected arrivals since time zero |
| `stoppedSeconds` | Cumulative vehicle-seconds stopped across all vehicles, including completed trips |

Open the metrics panel and choose **Export CSV**. The file includes one sample at time zero and one per simulated second, with settings, controller name, network metrics and per-junction queue counts. The seed column identifies the active run. A new seed takes effect on restart.

For comparisons, keep the scenario, seed, warmup, settings and horizon constant. Repeat over multiple seeds. Track blocked demand alongside delay, and record any policy changes. The CSV summarizes the run. Exact replay of interactive changes also requires their tick numbers.
