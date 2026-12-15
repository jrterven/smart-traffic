# Smart Traffic

[Open in English](https://jrterven.github.io/smart-traffic/) · [Open in Spanish](https://jrterven.github.io/smart-traffic/?lang=es) · [Querétaro sites](docs/queretaro.md) · [Connect a controller](docs/controllers.md)

Experiment with signal timing at ten intersections in Santiago de Querétaro, Mexico. For coordinated signals, choose one of four test corridors with four junctions each. Smart Traffic runs a seeded, lane-based simulation in the browser, with a separate TypeScript engine for repeatable experiments.

[![Constituyentes and Luis Pasteur by Alameda Hidalgo, with simulated vehicles and signals](docs/queretaro.webp)](https://jrterven.github.io/smart-traffic/)

Photo © Luis Sierra via [OpenAerialMap](https://api.openaerialmap.org/meta/69af5eba39d11e74fe7f38bc), February 19, 2026, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Cropped and overlaid with simulated roads and traffic. Street references © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

## Explore Querétaro

Open the location menu beside **Smart Traffic**. Choose a crossing, click its center to inspect both approaches, then open **Aerial photo** to compare the simulated junction with the source photograph. The dialog includes the acquisition date, attribution and a Google Maps link. Copy the page URL to share the location and language. Changing languages restarts the simulation.

Each crossing runs independently. Compare **Fixed time**, **Vehicle actuated** and a **Custom controller**. The [site catalog](docs/queretaro.md) lists all ten locations, assumptions, data sources and validation needs. The traffic and signal plans are synthetic.

## Try an experiment

1. Open [Central Avenue](https://jrterven.github.io/smart-traffic/?site=central) under **Test corridors** and leave **Fixed time** selected. Use **5×** to watch several cycles.
2. Select a junction to see which approaches are queued. In **Map layers**, switch on **Highlight queues** or **Junction IDs**.
3. Click the metrics in the upper left to see completed trips, total stopped time and blocked arrivals. Export the run as CSV.
4. Select **Green wave** and press **R** to restart. Compare the same simulated duration and seed. To compare exactly 300 seconds across all four controllers, run `node examples/compare.ts`.

An arrival is blocked when a vehicle cannot enter a full lane. Compare blocked arrivals alongside delay and throughput. A low average wait can hide a full entrance.

## Test corridors

Every test corridor has four independently controlled junctions. Traffic keeps right. The compass shows north when a corridor rotates to fit a portrait screen. Querétaro sites stay north-up.

[![Central Avenue running with four signalized intersections and live controls](docs/simulator.webp)](https://jrterven.github.io/smart-traffic/?site=central)

| Scenario | Avenue | Cross streets | Initial speed limit |
| --- | --- | --- | --- |
| Central Avenue | Six lanes, planted median | Four-way junctions with four-lane side streets | 50 km/h |
| Park Boulevard | Four lanes, broad median | Two four-way and two T-junctions | 40 km/h |
| Market Street | Four lanes | Alternating one-way side streets | 40 km/h |
| Garden Lane | Two lanes | Local streets with two T-junctions | 30 km/h |

**Traffic density** controls arrival rates. Existing vehicles stay in the simulation. **Vehicle settings** adjusts the bus and truck share, right-turn probability from the curb lane, driver speed variation, following time, relative demand from side streets and random seed. Restart to apply the seed and populate the entire corridor with the new mix.

**Signal control** starts with fixed green times for the avenue and the cross streets. Green wave offsets the phases for eastbound movement. Vehicle actuated reacts to vehicles within 45 m of the next stop line. Custom controller runs the editable [queue-based example](src/sim/custom.ts).

**Time of day** changes the lighting. Day, dusk and night use the same underlying traffic model.

![Night view showing headlights and streetlights](docs/night.webp)

## Controls

| Action | Input |
| --- | --- |
| Play or pause | Space |
| Step one simulated second and pause | Period |
| Restart the current configuration | R |
| Inspect a junction | Click on the intersection or use 1–4 |
| Pan and zoom | Drag, scroll, pinch or use + and − |
| Recenter | 0 |
| Expand the map | F |
| Toggle controls | C |
| Help | ? |

Changing locations restarts the run and adopts the new scenario's speed limit. Green wave switches to fixed time when entering a single junction. **Reset** restores the current scenario's default traffic, signal settings, playback speed and daylight. Export data before restarting, changing locations or refreshing the tab.

## Run locally

Use Node.js 22.18 or newer and npm. The automated build uses Node.js 24.

```sh
git clone https://github.com/jrterven/smart-traffic.git
cd smart-traffic
npm ci
npm run dev
```

Open the local URL printed by Vite. All fonts, imagery and code ship with the application. No API keys, hosted map tiles or backend services are required.

| Command | Purpose |
| --- | --- |
| `npm test` | Run deterministic replay, signal, geometry and traffic regression tests |
| `npm run check` | Check TypeScript |
| `npm run build` | Type-check and build the static site into `dist/` |
| `npm run preview` | Preview the production build locally |
| `node examples/compare.ts` | Compare four controllers on Central Avenue without the browser |
| `node examples/compare.ts queretaro` | Compare three controllers at all ten city sites |
| `node examples/compare.ts constituyentes-pasteur` | Compare three controllers at one intersection |

## Model and scope

The simulation advances in 50 ms steps. It models cars, SUVs, vans, trucks and buses, acceleration and braking, vehicle following, right turns, downstream storage and queues. Vehicles may go straight or take one right turn. Turns are mandatory at the ends of T-junctions. Signal changes include yellow and an all-red clearance interval.

This is an experimental simulator with synthetic demand. Road geometry at city sites is approximate. Lane configurations, driver parameters and timings need local validation. Pedestrians, lane changes, left turns, detailed tire dynamics and collision physics are outside this version. Crosswalks and parked vehicles are scenery. Use the results to explore hypotheses in the model.

The [controller API](docs/controllers.md) exposes reset, observations, action requests and fixed steps for a future reinforcement learning adapter. This release does not include training, a reward function or a Gymnasium environment.

## Project structure

- [src/sim](src/sim) contains the network, seeded demand, motion model, signal state machine and controllers.
- [src/render](src/render) draws the overhead scene, vehicles, lights and camera.
- [src/main.ts](src/main.ts) connects controls, playback, metrics, export and the browser API.
- [Aerial image credits](docs/queretaro.md#aerial-image-credits) document the four flights and map sources. [Scenery notes](docs/scenery.md) describe the test corridor texture atlases. Third-party notices for Lucide, Inter and JetBrains Mono are in [public/notices](public/notices).

The [Pages workflow](.github/workflows/pages.yml) tests and builds changes. A successful build on `main` publishes the static site.
