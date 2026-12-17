# Signal controller API

Return the current axis to hold the current phase or `'next'` to advance through the [ordered movement groups](queretaro.md#signal-plans). The signal state machine handles the transition. Each Querétaro site has one junction, J1 at index 0. Test corridors have four junctions numbered J1 to J4, indexed 0 to 3 from west to east, with the avenue running east–west.

## Try a policy in the live simulator

Open [Smart Traffic](https://jrterven.github.io/smart-traffic/) and use your browser's developer console. This example holds the current green while it has more traffic, requesting a change at 20 seconds when the other approach has demand.

```js
const traffic = window.smartTraffic
traffic.reset()
traffic.registerController(state => {
  const { axis, elapsed, served, waiting } = state
  if (!waiting.approaching) return axis
  if (elapsed >= 20 || waiting.queued > served.queued) return 'next'
  return axis
}, { name: 'Queue switch v1' })
traffic.resume()
```

Registration selects **Custom controller** and includes it in **Compare** in place of the bundled queue example. Register before starting a trial. Use a distinct name per version. An optional `reset` callback runs before the first measured step of every visual or batch trial using that controller, for example `{ name: 'Adaptive v2', reset: () => counters.clear() }`. Base decisions on the supplied state, use your own seeded generator for any policy randomness and reset it with the callback. A refresh restores the bundled example. History stores the name and measurements. Re-register your function to reproduce its behavior.

Use `traffic.scenario()` and `traffic.settings()` to inspect the current configuration, `traffic.observe()` for the array of junction snapshots and `traffic.metrics()` for the network. `traffic.pause()` and `traffic.resume()` control playback. `traffic.stop()` saves the run and shows results. `traffic.history()` returns saved summaries. `traffic.reset()` discards in-progress measurements and returns to the ready state with the controller selected.

To keep a policy in source control, edit [src/sim/custom.ts](../src/sim/custom.ts), run `npm run dev` and choose **Custom controller**. The [built-in policies](../src/sim/signals.ts) implement the same interface.

## Camera observations

Use the browser console to sample the current frame. The optional argument selects a zero-based junction. Omit it to sample the entire network. An existing camera with no visible arrivals returns a count of zero and an empty detection list.

```js
const frames = window.smartTraffic.cameraDetections(0)
console.table(frames.map(({camera, street, from, count}) => ({camera, street, from, count})))
console.table(frames.flatMap(f => f.detections.map(d => ({camera: f.camera, ...d, ...d.box}))))
```

For headless experiments, import `cameraDetections` from [src/render/detections.ts](../src/render/detections.ts) and call `cameraDetections(sim, 0)` after a step. Both APIs return independent snapshots and work without a canvas. The browser uses the same interpolation as playback. Detection overlays leave the camera canvas unchanged. Opening the feeds, toggling overlays and reading detections have no effect on signal timing or trial metrics.

| Field | Meaning |
| --- | --- |
| `junction`, `camera` | Zero-based junction ID and one-based camera number within that junction |
| `street`, `axis`, `dir`, `from` | Road name, network axis, direction sign and compass origin of arrivals |
| `time`, `fraction` | Completed simulation time in seconds and interpolation fraction from the previous tick to that tick. Paused and headless samples default to 1 |
| `width`, `height` | Canonical image size of 1280 × 720 regardless of tile size |
| `count`, `detections` | Current visible vehicle count and one record per visible vehicle |
| `vehicleId`, `kind`, `laneId`, `speed` | Vehicle ID within a run, simulation class, current lane ID and speed in m/s |
| `box` | Visible bounds in canonical pixels, with `x` and `y` from the upper left, plus `width` and `height` |

An incoming lane must lead to this signal next. Stopped vehicles and intended turns qualify until their front bumper reaches the stop bar. On a corridor the rear bumper must clear the previous junction before the next camera counts the arrival. Both checks use the interpolated vehicle position. All vehicles can block the view, including cross traffic.

The detector projects the full vehicle meshes and requires at least four visible samples in a 640 × 360 depth buffer. Software cameras record the winning vehicle at each pixel while rendering. WebGL and headless runs use the same software sampling grid for reproducible counts. Antialiasing and resolution can affect which edges appear in the WebGL image. These synthetic observations do not account for weather, recognition errors or roadside obstructions. A zero count only describes the visible approach.

## Camera count controller

Select **Camera counts** or set `controller=camera` in a replay URL. For a headless run, pass `controllers.camera` from [backtest.ts](../src/sim/backtest.ts) as the third argument to `new TrafficSimulation(scenario, settings, controllers.camera)`. Each trial binds its own [camera controller](../src/sim/cameraControl.ts) to its junctions. It samples the latest completed physics tick with the same visibility test as the feeds. Browser interpolation, playback speed and panel visibility do not enter the decision.

- Starting at five seconds of green, check every ten ticks (0.5 s). Combine all cameras served by the active phase. An opposite direction on the same street can have its own red light.
- Before the configured change threshold, request `'next'` only if every served camera is empty and a red approach sees at least one vehicle moving below 0.5 m/s. A moving arrival on green keeps the phase active.
- At or after that threshold, any visible arrival on red can request a change. If a red left arrow shares the camera with a green signal, only a stopped vehicle in a lane connected to that turn can request it. A shared lane can still contain a through driver. The controller uses visible lane IDs and speed without reading driver intent. With no competing demand, keep green and continue sampling.
- Advance one phase at a time, preserving the configured order, protected turns, yellow and all-red clearance. The next phase can be empty and still receives its minimum green.

## Controller contract

```ts
type Axis = 'avenue' | 'cross'
type Controller = (state: JunctionState) => Axis | 'next'
```

The simulator calls a synchronous controller once per junction per tick. It collects all requests before changing any signals. Keep callbacks fast and return a valid action even during yellow and clearance. A controller exception or invalid action aborts a comparison without saving a partial batch. In visual playback it discards that trial and restores fixed time.

Legacy axis requests still work. `'avenue'` refers to the first named street and `'cross'` to the second. Requesting the other axis advances one phase when eligible. Consecutive phases can share an axis, so holding the request may take several transitions to reach that street. Use `'next'` to advance between movements on the same street. A controller can change the duration of a phase while the engine enforces clearance and movement permissions.

| State field | Meaning |
| --- | --- |
| `id`, `x` | Zero-based junction index and eastward position in metres relative to corridor center |
| `time` | Simulation seconds since the start of the trial |
| `axis` | Current axis, or the outgoing axis during yellow and clearance |
| `stage` | `green`, `yellow` or `clearance` |
| `flashingRemaining` | Seconds left in the committed flashing interval, zero otherwise. Green movements retain permission throughout the interval. |
| `elapsed` | Seconds in the current stage |
| `avenue`, `cross` | Separate detectors for the two roads, aggregated over directions |
| `phaseIndex`, `phases` | Zero-based index and ordered movement groups. Each has an axis, direction (0 for both), left permission, turn interval flag and optional green override in seconds |
| `approaches` | City detectors by origin. Each includes `axis`, `dir`, compass origin `from`, movement flags `through`, `left`, `right`, main `lamp` and optional `leftLamp`. Right turns follow the main lamp. Test corridors use an empty list |
| `served`, `waiting` | Detectors partitioned by permission in the current movement group. A red left arrow puts a left-turn vehicle in `waiting` even when its street has a green light. During transitions these refer to the outgoing group |
| `occupied` | At least one vehicle is still traversing the controlled area |
| `timing` | `avenueGreen`, `crossGreen`, `turnGreen` (extra turn phases), `flashingGreen` and `yellow`, in seconds |
| `speedLimit` | Configured speed limit in km/h |

Each detector reports `approaching` (vehicles within 45 m of their next stop line), `queued` (the subset moving below 0.5 m/s) and `wait` (the sum of those approaching vehicles' accumulated stop time across their trips since trial start). Vehicles already inside the junction are excluded.

A change request during green takes effect after a minimum green of five seconds. At Querétaro sites, a controller request starts a flashing warning before yellow. The built-in fixed plan schedules the warning inside its green duration. Configure `flashingGreen` in settings or the URL with an integer from 0 to 5 seconds (default 2 in Querétaro, always 0 in test corridors). Complete replay links generated before this option existed load with 0 seconds. Short links use the site default. To replay an older partial link, add `flashingGreen=0`. The outgoing group turns yellow for the configured duration, then all approaches remain red for at least one second and until the controlled area clears. Requests during this transition cannot interrupt it. A vehicle that is too close to stop at the onset of yellow can proceed if downstream space is available. A controller can hold a green indefinitely. Implement a maximum wait or service rule in your policy if you need one.

## Run without a browser

Use [examples/compare.ts](../examples/compare.ts) as a starting point. Run it with `node examples/compare.ts queretaro` for all ten intersections or pass a single scenario ID. It evaluates the controllers for five simulated minutes each, using the same initial conditions and offered traffic within each location. For external decisions, import the engine directly.

```ts
import { TrafficSimulation } from './src/sim/simulation.ts'
import { HZ } from './src/sim/signals.ts'
import type { Action } from './src/sim/signals.ts'

const env = new TrafficSimulation('constituyentes-pasteur', { density: 60, seed: 42 })
let state = env.observe()
for (let second = 0; second < 300; second++) {
  const actions: Action[] = state.map(j =>
    j.waiting.approaching && (j.waiting.queued > j.served.queued || j.elapsed >= 25) ? 'next' : j.axis
  )
  for (let i = 0; i < HZ; i++) env.step(actions)
  state = env.observe()
}
console.log(env.metrics())
```

- `new TrafficSimulation(scenario, settings, controller)` creates a run. Use a [city site ID](queretaro.md#site-catalog) or `central`, `park`, `market` and `garden`. Settings and controller are optional. The constructor defaults to `central` for compatibility. The browser opens `constituyentes-pasteur` by default.
- `reset(seed, warmupSeconds)` returns fresh observations. The default 48 second warmup uses a staggered fixed-time plan for every controller. Use `reset(42, 0)` for an empty road starting on the first movement at a city junction. Counters and vehicle waits reset at simulation time zero.
- `step()` advances one tick (0.05 s). `step(actions)` applies one request per junction in observation order, for example `step(['cross'])` at a city site. An omitted entry uses the configured controller. At reset the fixed plan can preview a warning left over from warmup. An explicit action on the first tick replaces that preview. Once the simulation advances, a committed warning runs to completion. Hold requests over multiple ticks to choose a longer decision interval.
- `observe()` returns independent snapshots. `metrics()` reports network statistics. The engine has no dependency on the DOM or wall clock.

## Traffic models

The input `model` selects an [arrival process](../src/sim/demand.ts) independently of the controller. Base demand per avenue lane is 1,150 vehicles per hour times the density fraction. Each side-street lane scales that rate by `sideDemand / 100`. Rate changes use simulated seconds. All profiles are synthetic.

| Model ID | Arrival pattern |
| --- | --- |
| `urban` | Gaps equal 0.37 plus 0.63 times a unit-mean exponential draw, in units of mean headway |
| `regular` | Constant spacing, with a seeded initial offset per lane |
| `poisson` | Independent exponential gaps including the first candidate |
| `platoons` | Urban gaps with 15 seconds at 3.4× followed by 45 seconds at 0.2×. Cross traffic offsets by 30 seconds and opposite directions by five |
| `rush` | Urban gaps with avenue demand rising from 0.5× to 1.5× over 150 seconds and returning over the next 150 |
| `event` | Urban gaps with triple side-street demand between seconds 30 and 90 of each 180-second cycle |

Each lane has a seeded random stream. Every candidate draws its type, paint, speed factor and turn decision before the capacity check. A blocked arrival is counted and discarded. A different controller can change admissions while seeing exactly the same candidates. The first 48 seconds use a common fixed warmup with the default signal timings. Vehicles and phases carry over. Measurement counters and waiting times start at zero.

On eligible lanes, `turns` is the percentage of vehicles turning right from the outside lane and `leftTurns` controls left turns from the inner lane. Both default to 25%. The south approach at Zaragoza × Luis Pasteur must turn, so the remaining share there turns right. Arrival checksums include the chosen maneuver.

An optional `schedule` in settings or the URL lists one-based default phase IDs and green seconds in order. For example, `schedule=2-18_1-37_3-26_4-18` at Cerro Blanco serves phase 2 for 18 seconds, then 1 for 37, 3 for 26 and 4 for 18. Each phase must occur exactly once and durations must be integers from 5 to 180. Invalid URLs fall back to the site plan. The engine rejects invalid explicit schedules. Customized trials retain the active movement and elapsed time from warmup. Fixed time uses the green overrides as durations. Camera counts and vehicle actuation use them as thresholds for requesting a change when other approaches have demand. For example, a request at 17 seconds followed by 2 seconds of flashing starts yellow at 19 seconds. Other policies receive the reordered groups and choose when to advance.

## Reproduce a comparison

```sh
node examples/compare.ts constituyentes-pasteur --model poisson --seed 42 --density 35 --seconds 300 --csv > comparison.csv
node examples/compare.ts queretaro --model platoons --seed 73 --seconds 600
```

Browser comparisons run the bundled controllers in a dedicated Web Worker. A controller registered from the console keeps its closure and runs in short batches on the page. Canceling or closing the dialog discards the entire unfinished comparison. The camera controller shares vehicle poses between junctions within a tick and stops scanning a depth buffer as soon as one qualifying vehicle has four visible samples. All occluders participate in the depth pass.

The [comparison engine](../src/sim/backtest.ts) runs each applicable policy to the same 50 ms tick. The browser accepts seeds from 0 to 2,147,483,647 and timed tests of 0.05 to 86,400 seconds. Select ∞ for manual stopping. Pause and playback speed leave simulated time unchanged between ticks. A manual stop preserves the exact duration for comparison.

Results groups runs by location, model, seed, traffic and vehicle settings, elapsed time, offered volume and an arrival checksum. The checksum is a diagnostic over candidate tick, lane and vehicle attributes, including warmup. The table shows one row per distinct controller name and timing configuration. By default, Δ subtracts the unique count for fixed timing with the same phase order, green settings, flashing interval and yellow duration. A missing match shows **N/A**. **Reference for Δ** lets you choose one run as the baseline for the entire table. Changing that selection only affects the displayed differences. Green wave is available only on test corridors. **Wait priority** switches when opposing detector wait exceeds current detector wait by ten vehicle-seconds, or after 35 seconds with opposing demand. The common minimum-green and clearance rules still apply.

## Reading results

| Metric | Interpretation |
| --- | --- |
| `time` | Elapsed simulated seconds |
| `passed` | Distinct vehicles whose front crossed at least one stop line during the measured window |
| `crossings` | Total stop-line crossings. One through vehicle may contribute four on a test corridor |
| `byRoad` | Each entry contains a name, unique vehicle count and crossing count. Turns count on the incoming road. A vehicle may subsequently count on a different road |
| `byJunction` | Separate `avenue` and `cross` stop-line counts for each intersection |
| `byApproach` | City stop-line counts by incoming `axis`, `dir` and compass origin `from`, split into `left`, `through` and `right`. Their sum equals `crossings` for a city site |
| `offered`, `demandId` | Total attempted arrivals since measurement began and the arrival checksum |
| `active`, `stopped` | Vehicles on the entire network, including approaches outside the viewport, and the subset below 0.5 m/s |
| `meanSpeed`, `meanWait` | Active vehicles' current mean speed in km/h and mean accumulated stop time in seconds |
| `completed` | Vehicles that exited the network, including those present at time zero |
| `admitted`, `blocked` | Accepted and rejected arrivals since time zero |
| `stoppedSeconds` | Cumulative vehicle-seconds stopped across all vehicles, including completed trips |

**Export CSV** saves one summary row per matching plan. **Time series** saves the current visual trial at time zero, every simulated second and the final partial second. Both formats include settings, controller, counts, demand checksum and cumulative measurements. `roadN_vehicles` counts unique vehicles on a street, `roadN_crossings` counts all its passages and `jN_avenue` and `jN_cross` separate the incoming roads. The time series also includes `jN_queue`. Export it before preparing another trial or reloading.

Vehicles already beyond a stop line at time zero can finish their trips during the trial. Vehicles entering near the end may remain in the network. This explains why completed trips and vehicles passed can differ. Compare counts per road, stopped time and blocked arrivals across several seeds.

The CSV records `flashing_green_s`, `phase_schedule` (when set, overrides the street green settings), `turn_green_s`, `left_turn_pct` and movement counts such as `avenue_from_sw_left`. Time series add the one-based phase, stage, `j1_flashing_remaining_s` for the first junction and city approach lamps. Earlier summaries without direction-level measurements are marked as previous versions and kept separate from comparisons with this model.
