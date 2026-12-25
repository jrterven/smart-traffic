# Smart Traffic

[Open in English](https://jrterven.github.io/smart-traffic/) · [Open in Spanish](https://jrterven.github.io/smart-traffic/?lang=es) · [Querétaro sites](docs/queretaro.md) · [Connect a controller](docs/controllers.md)

Experiment with signal timing at ten intersections in Santiago de Querétaro, Mexico. For coordinated signals, choose one of four test corridors with four junctions each. Smart Traffic runs a seeded, lane-based simulation in the browser, with a separate TypeScript engine for repeatable experiments.

[![Constituyentes and Luis Pasteur by Alameda Hidalgo, with simulated vehicles and signals](docs/queretaro.webp)](https://jrterven.github.io/smart-traffic/)

Photo © Luis Sierra via [OpenAerialMap](https://api.openaerialmap.org/meta/69af5eba39d11e74fe7f38bc), February 19, 2026, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Cropped and overlaid with simulated roads and traffic. Street references © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

## Explore Querétaro

**Signal control → Flashing green** sets the warning at all ten Querétaro sites (0–5 seconds, default 2). Set it to 0 to disable it. The overhead lamps and green turn arrows flash in sync with camera badges and the camera selector. The warning follows simulation time, including pause and playback speed. Test corridors keep steady green.

At Cerro Blanco, fixed time gives 15 seconds of steady green, 2 seconds of flashing green, then 3 seconds of yellow. Demand-driven and custom controllers start the warning once a change request is accepted. Yellow follows the warning even if new arrivals appear. Use the same warning duration when comparing controllers. Complete replay links saved before this setting existed retain 0 seconds. Short site links use the current defaults.

Open the location menu beside **Smart Traffic**. Choose a crossing, click its center to inspect each incoming direction, then open **Aerial photo** to compare the simulated junction with the source photograph. The dialog includes the acquisition date, attribution and a Google Maps link. Copy the page URL to share the location and language. Changing languages restarts the simulation.

Try [Cerro Blanco × Fray Luis de León](https://jrterven.github.io/smart-traffic/?site=cerro-blanco-fray-luis) for one approach at a time with turn arrows. Select **Phases → Edit order and times** to test a measured sequence. The simulator retains the traffic and active movement from a common 48-second warmup, so the clock can start mid-cycle. Click the phase indicator to see queues and permissions by origin. **Results** breaks down movements into left, through and right.

Each crossing runs independently. Compare **Fixed time**, **Camera counts**, **Vehicle actuated**, **Wait priority** and a **Custom controller**. The [site catalog and signal plans](docs/queretaro.md#signal-plans) separate local observations, historical references and estimates. All timings and traffic are experimental. The current municipal programs still need verification.

## Signal cameras

Open the [four cameras at Cerro Blanco × Fray Luis de León](https://jrterven.github.io/smart-traffic/?site=cerro-blanco-fray-luis&camera=grid) and press **Start**. Click a tile or a signal on the map to focus on an approach. The green outline marks the selected signal and the shaded area shows where its camera looks. Use the grid button to return to all approaches or expand the panel for a larger view. On a test corridor, choose the junction in the camera header.

[![Overhead traffic at Cerro Blanco and four synchronized simulated cameras](docs/cameras.webp)](https://jrterven.github.io/smart-traffic/?site=cerro-blanco-fray-luis&camera=grid)

Map photo © geografia_en_viz via [OpenAerialMap](https://api.openaerialmap.org/meta/6ae3cd364a6a202508c0fd6a), July 30, 2026, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Cropped with simulation overlays. Street references © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

Each incoming direction has a virtual camera on the signal across the junction. It looks back at the stop bar and the queue, with crossing traffic in the foreground. Turn arrows share the camera for that direction. The [placement notes and street footage](docs/queretaro.md#signal-placement-and-camera-views) describe which approaches were checked and which positions are estimates.

The map and feeds use the same vehicle positions, signal phases, lighting and simulation clock. Pause or step one second to compare views. Switching cameras leaves the run and its results intact. The URL remembers the camera or grid and the junction, and reopens the scenario at time zero.

Camera placement, vehicles and streetscape are synthetic. The renderer projects the simulated road geometry and uses a depth buffer to determine which parts of vehicles are visible. The clock, signal indicators and street names sit outside the image canvas. The camera data comes from the simulator. Signal policies still use the existing controller interface.

### Simulated detections

Click the scan icon beside **Cameras** or toggle **Detections** in the camera header. Each feed outlines visible vehicles approaching or waiting at its signal, including drivers waiting to turn. The count drops as the front bumper reaches the stop bar. The camera selector shows the current count for every incoming direction at the selected junction.

[![Incoming traffic outlined in camera 04, with a crossing car and a departing car left unmarked](docs/detections.webp)](https://jrterven.github.io/smart-traffic/?site=cerro-blanco-fray-luis&camera=4&seed=42&detections=1)

Try camera 04 at Cerro Blanco × Fray Luis de León with seed 42. The red car crossing the intersection and the blue car heading away are outside the count. Call `window.smartTraffic.cameraDetections()` for the [per-camera observations and bounding boxes](docs/controllers.md#camera-observations), even with the panel closed.

## 3D fleet

Open [camera 03 in Centro Sur](https://jrterven.github.io/smart-traffic/?site=cerro-blanco-fray-luis&camera=3&seed=42). The blue bus is first in line on Fray Luis de León. Click it on the map or open **3D fleet** to rotate the model. [Compare the overhead and camera views](docs/qrobus-camera.webp).

![QroBus model in the fleet viewer](docs/qrobus.webp)

The bus is an original 3D interpretation of the blue units seen in [Querétaro's mobility agency photos](https://www.iqt.gob.mx/index.php/2024/06/llegan-las-ultimas-unidades-qrobus-queretaro/). Its fixed livery applies to every simulated bus trip across the ten city sites and four test corridors. The seed, demand and heavy-vehicle share determine arrivals. Routes and frequencies are synthetic.

Open [camera 04 in Centro Sur](https://jrterven.github.io/smart-traffic/?site=cerro-blanco-fray-luis&camera=4&seed=42). Before pressing **Start**, click the red car crossing the junction on the map. The viewer opens the same Chevrolet Aveo you can see in the foreground of the camera. Drag to rotate it, use the arrow keys or press **360°** for a continuous spin. The paint swatches affect only the preview.

![3D view of the red Chevrolet Aveo with the model selector and paint choices](docs/fleet.webp)

[Seed 438 in Centro Sur](https://jrterven.github.io/smart-traffic/?site=cerro-blanco-fray-luis&camera=3&seed=438) starts with all six Tesla designs on the map. In camera 03, look for the silver Cybertruck alongside the Model 3 at the stop line, with the Model Y Juniper behind the truck. The Juniper has full-width light bars at both ends. The Model S, Model X and original Model Y are also in traffic.

The [catalog](src/render/fleet/catalog.ts) includes 121 designs across 32 makes. It has 104 passenger cars, SUVs and pickups, eight vans, four trucks and five buses. The four other buses remain in the viewer for comparison. The viewer offers 20 standard colors. Five Tesla passenger models also have eight additional finishes used in traffic. The Cybertruck keeps its steel finish and QroBus keeps its blue livery. Proportions and styling are illustrative. For examples of the model names used in Mexico, see [Nissan México](https://www.nissan.com.mx/vehiculos/todos.html) and [Mazda México](https://www.mazda.mx/vehiculos).

For cars, SUVs, vans and trucks, the seeded paint value determines the model and finish. Vehicle dynamics and spacing still use the five simulation classes. The map and cameras share a pose that aligns each model's front bumper with the detector. During playback the road counters follow the interpolated crossing within a 50 ms step. Reports and exports use completed steps.

WebGL 2 renders wheel motion, steering, reflections, shadows and lights. If WebGL 2 is unavailable, a software renderer draws the meshes with simpler shading. Losing or recovering the graphics context refreshes the map, feeds and vehicle viewer even while paused.

## Change traffic while a trial runs

Choose a model, start a trial and open **Chat** next to **Controls**. Enter the access code and describe the change in your own words. At Constituyentes × Luis Pasteur, try “Double eastbound arrivals on Constituyentes and stop new cars coming back.” The panel shows each direction. A follow-up replaces that direction's setting. The × returns it to the current model's original rate. Zero stops new arrivals while cars on the road continue.

Tap the microphone to dictate with ElevenLabs Scribe V2 Realtime. You can pause and resume, stop to edit the transcript, or send directly with the arrow. Dictation requires microphone permission and HTTPS or localhost.

Use **Results → Save sequence** to keep the timing of the changes, including removals. **My sequences** lets you import, export, replay and compare runs locally without an access code. Review the [chat setup, limits and sequence format](docs/traffic-chat.md) for details.

## Backtest a controller

1. Open the [five-minute test at Constituyentes and Luis Pasteur](https://jrterven.github.io/smart-traffic/?site=constituyentes-pasteur&model=poisson&seed=42&seconds=300&density=35&flashingGreen=0). It uses Poisson arrivals, seed 42 and 35% demand with flashing disabled to reproduce the original example.
2. Click **Start** to watch it. Pause, step one simulated second or speed up to **20×**. A timed run ends automatically. Choose **∞** for an open-ended run. **Stop** saves the exact elapsed interval in either mode.
3. Click **Compare** in the controls or in a saved result to test every applicable controller against the same arrivals without waiting for playback. A manually stopped test uses its actual elapsed time.
4. Select a row in **Results** for road counts and run details. **Use settings** restores a static run for editing. **Replay link** opens the same static configuration, including the elapsed duration, for a bundled controller. Dynamic runs have **Replay sequence** and **Export JSON**.
5. **Export CSV** saves the comparison. **Time series** exports the current visual run, including its final partial second. The last 50 summaries stay in local browser storage when available.

[![Comparison of vehicle counts by street, blocked arrivals and stopped time](docs/backtest.webp)](https://jrterven.github.io/smart-traffic/?site=constituyentes-pasteur&model=poisson&seed=42&seconds=300&density=35&flashingGreen=0)

The example passes 326 unique vehicles with both fixed timing and vehicle actuation, including 227 on Constituyentes and 99 on Luis Pasteur. Wait priority passes 311 and blocks 46 attempted arrivals, five fewer blocked than fixed timing. These are simulation results from one seed. Check each street, delay and blocked demand across multiple seeds before drawing conclusions. The background uses the same credited imagery as the main preview.

### Compare camera counts with fixed time

Open the [Centro Sur trial](https://jrterven.github.io/smart-traffic/?site=cerro-blanco-fray-luis&controller=camera&model=urban&seed=42&density=20&seconds=300) and press **Compare**. The first two rows use the same arrival stream and signal plan. Each Δ compares against fixed timing for that plan. Choose a specific run under **Reference for Δ** to compare across plans. Select either row to inspect the approaches or replay it. To watch the decisions, choose **Camera counts** under **Signal control**, turn on **Detections** and press **Start**. The controller also works with the feeds closed. Click **Help** beside **Camera counts** for the decision rules, current yellow duration and a worked example. Opening the guide leaves playback unchanged.

After five seconds of green, the controller checks every half second. If all green approaches are empty and a red approach has a visible stopped vehicle, it requests the next phase. With competing demand, Camera counts and Vehicle actuated use the configured seconds as a change request threshold. A request at 17 s with 2 s of flashing starts yellow at 19 s. With no one else waiting or approaching on red, green can continue past the configured time. The signal keeps its usual order, yellow and clearance intervals. See the [decision rules](docs/controllers.md#camera-count-controller).

Run the same five-minute experiment from the terminal with `node examples/compare.ts cerro-blanco-fray-luis --seed 42 --density 20 --seconds 300`. Seed 42 with the urban model gives the following simulated counts.

| Demand | Fixed time | Camera counts | Difference |
| --- | ---: | ---: | ---: |
| 20% | 133 | 141 | +8 |
| 60% | 188 | 189 | +1 |

See [traffic models, counting rules and CSV fields](docs/controllers.md#traffic-models) for the experimental protocol.

## Test corridors

Every test corridor has four independently controlled junctions. Traffic keeps right. The red compass needle points north. Test corridors can rotate to fit a tall map area. Querétaro sites stay north-up. Chat interprets left, right, up and down using the view at the time of sending. Rotating the map updates the arrows while preserving the geographic direction of active adjustments.

[![Central Avenue running with four signalized intersections and live controls](docs/simulator.webp)](https://jrterven.github.io/smart-traffic/?site=central)

| Scenario | Avenue | Cross streets | Initial speed limit |
| --- | --- | --- | --- |
| Central Avenue | Six lanes, planted median | Four-way junctions with four-lane side streets | 50 km/h |
| Park Boulevard | Four lanes, broad median | Two four-way and two T-junctions | 40 km/h |
| Market Street | Four lanes | Alternating one-way side streets | 40 km/h |
| Garden Lane | Two lanes | Local streets with two T-junctions | 30 km/h |

**Traffic model** selects mixed urban, uniform, Poisson, platoons, rush hour or event traffic. **Traffic density** controls the base arrival rate. **Vehicle settings** adjusts the speed limit, bus and truck share, turn probabilities, speed variation, following time and side street demand. Experiment inputs lock from Start through Stop, including pauses.

**Signal control** starts with fixed green times for the avenue and the cross streets. Green wave offsets the phases for eastbound movement. Camera counts uses visible arrivals and stopped queues. Vehicle actuated reacts to vehicles within 45 m of the next stop line. Wait priority considers accumulated waiting time. Custom controller runs the editable [queue-based example](src/sim/custom.ts) or your registered function.

**Time of day** changes the lighting. Day, dusk and night use the same underlying traffic model.

![Night view showing headlights and streetlights](docs/night.webp)

## Help and interactive tour

Open **Help** in the header or press **?**. Expand a topic to read the instructions. **Show me** highlights that control on the simulator. [Start the guided tour in English](https://jrterven.github.io/smart-traffic/?site=cerro-blanco-fray-luis&tour=1) or [open the Spanish tour](https://jrterven.github.io/smart-traffic/?lang=es&site=cerro-blanco-fray-luis&tour=1).

Use **Previous**, **Next** or the arrow keys to move between steps. **Help topics** returns to the guide. Finish the tour or press **Esc** to leave. The clock pauses while you read and resumes only if the trial was running. The walkthrough preserves your seed, camera selection and control settings. Test corridors skip the city phase editor.

## Controls

| Action | Input |
| --- | --- |
| Start, pause or resume | Space |
| Step one simulated second and pause | Period |
| Prepare the same configuration after a run | R |
| Inspect a junction | Click on the intersection or use 1–4 |
| Open or close signal cameras | V |
| Focus a camera | Click a signal, grid tile or approach |
| Inspect a vehicle | Click a vehicle on the map or open **3D fleet** |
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
| `npm run test:visual` | Compare vehicle images and test WebGL recovery and pause/resume in bundled Chromium |
| `npm run check` | Check TypeScript |
| `npm run build` | Type-check and build the static site into `dist/` |
| `npm run preview` | Preview the production build locally |
| `node examples/compare.ts` | Compare six controllers on Central Avenue without the browser |
| `node examples/compare.ts queretaro` | Compare five controllers at all ten city sites |
| `node examples/compare.ts constituyentes-pasteur --model poisson --seed 42 --seconds 300 --density 35 --csv` | Reproduce the example above and print a comparison CSV |

### Visual tests

Install the browser once with `npx playwright install --only-shell chromium`. Run `npm run test:visual` to start the suite and its temporary local server on port 5187.

Compare the output in `output/playwright/regression/` with the [reference images](tests/visual/reference). They cover stop-line entry in Centro Sur, both rear indicators on all four trucks, front-wheel steering and QroBus from four angles. The recovery test compares the same paused frame against clean GPU and software replays. To replace a reference after an intentional visual change, run `npm run test:visual -- --update-snapshots=changed` and inspect the diff before committing.

## Model and scope

The simulation advances in 50 ms steps. It models cars, SUVs, vans, trucks and buses, acceleration and braking, vehicle following, downstream storage and queues. Vehicles may go straight or take one turn. Selected city approaches include protected left turns. Turns are mandatory at the ends of T-junctions. Signal changes include yellow and an all-red clearance interval.

This is an experimental simulator with synthetic demand. Road geometry at city sites is approximate. Lane configurations, driver parameters and timings need local validation. Pedestrians, lane changes, U-turns, detailed tire dynamics and collision physics are outside this version. Crosswalks and parked vehicles are scenery. Use the results to explore hypotheses in the model.

The [controller API](docs/controllers.md) exposes reset, observations, action requests and fixed steps for a future reinforcement learning adapter. This release does not include training, a reward function or a Gymnasium environment.

## Project structure

- [src/sim](src/sim) contains the network, seeded demand, motion model, signal state machine and controllers.
- [src/render](src/render) draws the overhead scene and the perspective feeds. [src/cameraPanel.ts](src/cameraPanel.ts) manages the camera selector and grid.
- [src/main.ts](src/main.ts) connects controls, playback, metrics, export and the browser API.
- [Aerial image credits](docs/queretaro.md#aerial-image-credits) document the four flights and map sources. [Scenery notes](docs/scenery.md) describe the test corridor texture atlases. Third-party notices for Lucide, Inter and JetBrains Mono are in [public/notices](public/notices).

The [Pages workflow](.github/workflows/pages.yml) tests and builds changes. A successful build on `main` publishes the static site.
