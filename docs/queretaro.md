# Santiago de Querétaro

[Open the simulator in English](https://jrterven.github.io/smart-traffic/) · [Open it in Spanish](https://jrterven.github.io/smart-traffic/?lang=es)

The location menu contains ten independent junctions. Each starts with a site-specific fixed-time plan and synthetic traffic. Click the live phase below the counters, click a junction or press **1** to inspect the queue and movement lights for each approach. **Aerial photo** opens the underlying photograph and a link to the same location in Google Maps.

## Site catalog

Open a street pair to start that scenario. The first street is the controller's `avenue` axis. The second is its `cross` axis. Street names are shortened and sometimes refer to one side of a junction.

| Intersection | Scenario ID | Area | Modeled features |
| --- | --- | --- | --- |
| [Constituyentes × Luis Pasteur](https://jrterven.github.io/smart-traffic/?site=constituyentes-pasteur) | `constituyentes-pasteur` | Alameda Hidalgo | Curving avenue and divided cross street |
| [Constituyentes × Corregidora](https://jrterven.github.io/smart-traffic/?site=constituyentes-corregidora) | `constituyentes-corregidora` | Alameda Hidalgo | Corregidora and Calzada Colón combined into a divided street |
| [Constituyentes × 20 de Noviembre](https://jrterven.github.io/smart-traffic/?site=constituyentes-20-noviembre) | `constituyentes-20-noviembre` | San Francisquito | Narrow side street with offset approaches |
| [Constituyentes × Plateros](https://jrterven.github.io/smart-traffic/?site=constituyentes-plateros) | `constituyentes-plateros` | Carretas | Plateros, Vizcaínas and the southern approaches simplified to a single pair |
| [Zaragoza × Corregidora](https://jrterven.github.io/smart-traffic/?site=zaragoza-corregidora) | `zaragoza-corregidora` | Alameda Hidalgo | Northbound cross street |
| [Zaragoza × Luis Pasteur](https://jrterven.github.io/smart-traffic/?site=zaragoza-pasteur) | `zaragoza-pasteur` | Alameda Hidalgo | Entry only on the north arm. Vehicles from the south must turn left or right |
| [Ejército Republicano × De la Acordada](https://jrterven.github.io/smart-traffic/?site=ejercito-acordada) | `ejercito-acordada` | Carretas | Angled T-junction |
| [Cerro Blanco × Fray Luis de León](https://jrterven.github.io/smart-traffic/?site=cerro-blanco-fray-luis) | `cerro-blanco-fray-luis` | Centro Sur | Oblique crossing with curved approaches |
| [Armando Birlain × Paseo del Marqués](https://jrterven.github.io/smart-traffic/?site=birlain-marques) | `birlain-marques` | Centro Sur | Divided avenues |
| [Blvd. Centro Sur × Fray Luis de León](https://jrterven.github.io/smart-traffic/?site=centro-sur-fray-luis) | `centro-sur-fray-luis` | Centro Sur | Wide divided roads on a diagonal |

The selection reflects corridor relevance, variety of junction types and available aerial coverage. The [municipal report on signal infrastructure and coordination](https://municipiodequeretaro.gob.mx/wp-content/uploads/2do-Informe-de-Gobierno-Municipal-2020.pdf#page=31) gives context for the central avenues. The [municipal corridor inventory](https://municipiodequeretaro.gob.mx/wp-content/uploads/2021/07/Corredores-Ciclistas-del-Municipio-de-QuerA%CC%83%C2%A9taro.pdf#page=6) identifies the Centro Sur and Fray Luis de León connection. These references provide context only. The selection carries no official priority ranking or municipal endorsement.

## Signal placement and camera views

Follow a lane across the intersection to find the light that controls it. Each signal represents one incoming direction, including its turn indications. Vehicles still stop at the near stop bar. The virtual camera sits over the far-side signal and looks back at those lanes. For example, [camera 04 at Cerro Blanco](https://jrterven.github.io/smart-traffic/?site=cerro-blanco-fray-luis&camera=4) sits on the north side and watches traffic arriving from the south on Fray Luis de León.

The table lists the directions visible in the street footage reviewed for placement. The links open the relevant part of each drive. They show the relationship between the road, the support and the incoming traffic at the time of filming. Exact pole coordinates, head counts, other directions and present-day equipment remain estimates.

| Junction | Incoming direction reviewed | Placement evidence |
| --- | --- | --- |
| Cerro Blanco × Fray Luis de León | Fray Luis from S | [Alx82Qro, 7:31](https://www.youtube.com/watch?v=WCZTXizM7x8&t=451s). Two red lights share a support on the far median. A local observation also places the lights across the junction. |
| Armando Birlain × Paseo del Marqués | Paseo del Marqués from N | [POV Explorer MX, 0:52](https://www.youtube.com/watch?v=B4HEmc_idgg&t=52s). A mast on the opposite median carries multiple heads. |
| Blvd. Centro Sur × Fray Luis de León | Blvd. Centro Sur from NE | [POV Explorer MX, 2:42](https://www.youtube.com/watch?v=B4HEmc_idgg&t=162s). The facing lights stand on the far median. |
| Zaragoza × Luis Pasteur | Zaragoza from E | [Alx82Qro, 8:17](https://www.youtube.com/watch?v=CdN9aIHZpWQ&t=497s). A curbside arm on the far right carries the facing light. |
| Zaragoza × Corregidora | Zaragoza from E | [Alx82Qro, 8:55](https://www.youtube.com/watch?v=CdN9aIHZpWQ&t=535s). The far-right support carries two red lights facing the queue. |
| Constituyentes × Plateros | Constituyentes from E | [Alx82Qro, 15:26](https://www.youtube.com/watch?v=PM-H0B1YPUI&t=926s). Multiple red heads span the receiving lanes beyond the crossing traffic. |
| Constituyentes × 20 de Noviembre | Constituyentes from E | [Alx82Qro, 16:17](https://www.youtube.com/watch?v=PM-H0B1YPUI&t=977s). The opposite arm reaches across the lanes from the divider. |
| Constituyentes × Luis Pasteur | Constituyentes from E | [Alx82Qro, 17:28](https://www.youtube.com/watch?v=PM-H0B1YPUI&t=1048s). The overhead signals extend from the far divider. |
| Constituyentes × Corregidora | Constituyentes from E | [Alx82Qro, 17:54](https://www.youtube.com/watch?v=PM-H0B1YPUI&t=1074s). Through and turn heads share the far arm. |
| Ejército Republicano × De la Acordada | No confirmed street view | The [Carretas aerial image](../public/queretaro/ejercito-acordada.webp) shows a T junction. The model assumes a far sidewalk support for the terminating approach. Field verification is pending. |

The [placement model](../src/render/cameras.ts) uses street curves, median widths and the far edge of the junction. It limits modeled arm reach to 8 m from a median or 5 m from a curb. The virtual lens is 8.6 m high. Pitch and zoom adapt to the distance across each junction. These are simulation choices. They do not describe installed municipal cameras.

In single-camera mode, the shaded polygon projects all four image corners onto level pavement. Dashed lines connect its near edge to the camera. Raised vehicle roofs can appear before the wheels reach the shaded area. The highlighted stop bar marks the incoming lanes. Changing camera views leaves signal timing and trial results intact.

## Signal plans

The [movement groups](../src/sim/phases.ts) are a reconstruction for experiments. None of the ten sites has a verified, current municipal timing sheet in this repository. Aerial imagery helps identify alignment and markings. A single frame cannot establish the order of greens, detector logic or duration of a phase. OpenStreetMap lane tags and turn restrictions give additional clues and can also be outdated. All turn lamps are modeled indicators. The number, orientation and type of installed heads still need field checks.

[![Four separate approaches and turn arrows in Centro Sur](centro-sur.webp)](https://jrterven.github.io/smart-traffic/?site=cerro-blanco-fray-luis)

Photo © geografia_en_viz via [OpenAerialMap](https://api.openaerialmap.org/meta/6ae3cd364a6a202508c0fd6a), July 30, 2026, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Cropped with simulation overlays. Street references © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

**Cerro Blanco × Fray Luis de León** follows a local observation of one incoming approach at a time, turns included. The [municipal works report](https://municipiodequeretaro.gob.mx/wp-content/uploads/avancefisicofinancieromarzo2020.pdf#page=46) documents signal installation. The default sequence and the assignment of left arrows to all four approaches are assumptions. Each row below opens one incoming direction for through traffic, protected left turns and normal right turns. Approaches are labeled by **origin** on the north-up map. A southwest approach travels northeast.

The [approach video at 7:25](https://www.youtube.com/watch?v=WCZTXizM7x8&t=445s) shows the amber lamps before red. The two-second flashing interval and one flash per simulated second are modeling choices across all ten sites. They have not been measured for each approach. The map and camera badges use the same 50 ms simulation ticks. Green arrows flash with the through lamps while red arrows stay lit.

The default plan uses a field observation of 17 seconds of green and 3 seconds of yellow reported on December 16, 2026. Applying that measurement to all four approaches is a modeling assumption. The last 2 seconds of each 17-second fixed green flash by default. The default fixed cycle takes at least 84 seconds, including at least one second of all red after each yellow. Clearance can take longer if vehicles are still crossing.

| Default phase | Incoming street | From | Green | Yellow |
| --- | --- | --- | --- | --- |
| 1 | Cerro Blanco | SW | 17 s | 3 s |
| 2 | Fray Luis de León | N | 17 s | 3 s |
| 3 | Cerro Blanco | NE | 17 s | 3 s |
| 4 | Fray Luis de León | S | 17 s | 3 s |

**Other crossings.** Three plans use the historical phase descriptions in [Gabriela Inzunza Gómez, UAQ, June 2008, chapter 4, figures 4.2–4.4](https://ri-ng.uaq.mx/bitstream/123456789/6834/1/RI000805.pdf#page=67). We omit U-turns and exclude historical movements where more recent mapping indicates a restriction. [Reported changes at Pasteur](https://www.nmas.com.mx/queretaro/movilidad/confirman-sincronizacion-del-cruce-constituyentespasteur-para-proteger-a-los-peatones/) also show why pedestrian and turning phases need fresh verification. The table lists simulated sequences, including simplified movements on streets with multiple branches.

| Crossing | Vehicle sequence in the model | Basis and limits |
| --- | --- | --- |
| Constituyentes × Luis Pasteur | Both directions on Constituyentes without left turns → from E with left → from W with left → both directions on Pasteur | Historical UAQ pattern. Mapped [W](https://www.openstreetmap.org/way/338850571) and [E](https://www.openstreetmap.org/way/287776958) left lanes. [South approach restriction](https://www.openstreetmap.org/relation/3816887) |
| Constituyentes × Corregidora | Both directions on Constituyentes → from W with left → both directions on the cross street | Estimated from a [turn lane](https://www.openstreetmap.org/way/338850572) and restrictions on [Corregidora](https://www.openstreetmap.org/relation/4682224) and [Calzada Colón](https://www.openstreetmap.org/relation/4682225) |
| Constituyentes × 20 de Noviembre | Constituyentes → north approach → south approach | Historical UAQ side-street split. Omit the former avenue left per [west](https://www.openstreetmap.org/relation/7724449) and [east](https://www.openstreetmap.org/relation/12183337) restrictions |
| Constituyentes × Plateros | Constituyentes → both side approaches → from S with left → from N with left | Historical UAQ side-street movements. Exclude avenue lefts to [Plateros](https://www.openstreetmap.org/relation/7724453) and [Vizcaínas](https://www.openstreetmap.org/relation/7724454) |
| Zaragoza × Corregidora | Zaragoza → Corregidora northbound | Estimated. [No left from west](https://www.openstreetmap.org/relation/12108934) |
| Zaragoza × Luis Pasteur | Zaragoza → Pasteur from NW straight → Pasteur from S turns only | Estimated. [Through restriction](https://www.openstreetmap.org/relation/4244527) and [turn lanes](https://www.openstreetmap.org/way/307517904). The model combines the southern lanes |
| Ejército Republicano × De la Acordada | Ejército Republicano → side approach from NE | Estimated T-junction with a single modeled right turn from [the inbound branch](https://www.openstreetmap.org/way/889930610) |
| Armando Birlain × Paseo del Marqués | Birlain → Paseo del Marqués | Two-phase estimate. No protected left assumed |
| Blvd. Centro Sur × Fray Luis de León | Blvd. Centro Sur → Fray Luis de León | Two-phase estimate. No protected left assumed. This is a different intersection from Cerro Blanco |

**Calibrating a site.** Select **Fixed time**, **Camera counts** or **Vehicle actuated** before starting, then **Phases → Edit order and times**. Reorder the rows, set each green in seconds (5–180) and apply. Camera counts and vehicle actuation use those times to request a change when another movement has demand. The flashing interval follows the request. The plan stays in the URL, results and CSV. Changing sites clears the custom schedule. Use **Restore plan** to return to the default order and street sliders. The editor preserves complete movement groups. Changes to which turns are permitted belong in the site definitions. Each switch includes yellow (default 3 s) and all red (at least 1 s, extended until clear). This conservative treatment also separates successive phases on one street.

For field validation, request current movement diagrams and day/time programs from the mobility department through the [municipal transparency portal](https://www.municipiodequeretaro.gob.mx/solicita-informacion-publica-de-tu-interes-en-algunas-de-las-siguientes-plataformas/). Include turn arrows, pedestrian stages, intergreens and actuation rules. Alternatively, time several complete cycles with synchronized views of all approaches, recording date, time and direction. Repeat at different times and distinguish a measured sample from an adaptive program.

## What is measured and what is simulated

The photos show the surroundings at the dates below. The [site definitions](../src/sim/queretaro.ts) approximate the alignment of each road with a series of points in metres. The model interpolates continuous centerlines, offsets the lanes, adjusts stop lines for crossing angles and connects turns with cubic curves. Each approach extends 115 m from the junction. Camera framing shows just part of that network. The compass points to grid north.

The engine models one isolated junction at a time. Lane counts, widths, directions, permitted movements, signal placement, speed limits, arrival rates and vehicle mix are experimental assumptions. The model does not reproduce every slip road, dedicated transit lane, turn pocket, pedestrian phase or local restriction. Some crossings may have different control in the field. Vehicles in the original photo are static. Only vehicles generated by the engine enter the metrics. Night and dusk are lighting effects.

For a municipal study, verify the current geometry and access restrictions, collect turning counts by approach and time of day, obtain the field timing and clearance plans, and measure queues and travel times. Calibrate with one set of observations, then validate against independent periods before estimating an intervention's effect. A comparison in this repository only describes model behavior.

## Reproduce a comparison

Run `node examples/compare.ts queretaro` for ten separate trials per controller, or `node examples/compare.ts zaragoza-pasteur` for one site. The script uses seed 42, 60% demand and 300 simulated seconds per trial. Read blocked arrivals alongside completed trips and stopped time. Fixed and actuated plans can coincide under sustained demand. The four [test corridors](../README.md#test-corridors) also support green wave coordination.

## Aerial image credits

[OpenAerialMap](https://openaerialmap.org/) provides the georeferenced imagery under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). Each record below links to the provider's metadata. The images in [public/queretaro](../public/queretaro) are cropped, resampled and encoded as WebP, with smaller copies in `thumbs/`. The simulator overlays graphics and simulated lighting. The README preview includes imagery from the first flight.

| Flight record | Provider | Uploaded by | Acquisition date | Sites |
| --- | --- | --- | --- | --- |
| [Constituyentes Corregidora/Av. Cimatario](https://api.openaerialmap.org/meta/69af5eba39d11e74fe7f38bc) | © Luis Sierra | Netas Ciudadanas | 2026-02-19 | Constituyentes at Luis Pasteur, Corregidora and 20 de Noviembre |
| [ALAMEDA](https://api.openaerialmap.org/meta/68b4d7639fa1293b7dab5ded) | © geografia_en_viz | Jorge Ibares | 2025-08-31 | Zaragoza at Corregidora and Luis Pasteur |
| [Carretas](https://api.openaerialmap.org/meta/68a76bb827e991e401df05d0) | © geografia_en_viz | Jorge Ibares | 2025-07-29 | Constituyentes at Plateros and Ejército Republicano at De la Acordada |
| [Centro Sur](https://api.openaerialmap.org/meta/6ae3cd364a6a202508c0fd6a) | © geografia_en_viz | Jorge Ibares | 2026-07-30 | All three Centro Sur sites |

The [source manifest](queretaro-sources.json) gives each original raster URL, acquisition date and crop bounds in WGS 84 / UTM zone 14N (EPSG:32614), ordered west, south, east, north. The `center` field gives the manually aligned model origin in latitude and longitude. The `osm` field gives the nearby street reference used for map links. Origins can differ by several metres, especially where the lanes are divided.

Street names, reference coordinates and access information are adapted from [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The adapted street data in the manifest and site definitions are available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Aerial imagery retains its separate CC BY 4.0 license. Google Maps opens externally on request. The application distributes no Google imagery or map tiles.
