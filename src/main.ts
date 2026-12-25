import { Activity, ArrowUpRight, BookOpen, ChevronLeft, Keyboard, Car, CarFront, ChartColumn, ChevronDown, ChevronRight, CircleQuestionMark, Clock3, CodeXml,
  Cctv, Dices, Infinity as InfinityIcon, LayoutGrid, Link2, Route, Square,
  createElement, Download, Gauge, Languages, Layers, LocateFixed, MapPin, Maximize, Minimize, Minus, Moon, PanelRight, ScanEye, ScanLine,
  Pause, Play, Plus, RotateCcw, SlidersHorizontal, StepForward, Sun, Sunset, Timer, X } from 'lucide'
import { TrafficSimulation } from './sim/simulation.ts'
import type { Settings } from './sim/simulation.ts'
import { corridors, scenarios } from './sim/network.ts'
import { firstSite, flights, satellite, siteIds } from './sim/queretaro.ts'
import { loadPhoto } from './render/site.ts'
import type { ScenarioId } from './sim/network.ts'
import { currentPhase, DT, greenTime, HZ, light, MIN_GREEN } from './sim/signals.ts'
import { SAMPLE_TICKS } from './sim/cameraControl.ts'
import type { Controller } from './sim/signals.ts'
import { advanceTrial, controllers, durationTicks, result, usesGreenLimit } from './sim/backtest.ts'
import type { Policy, CustomPolicy, Result } from './sim/backtest.ts'
import { trafficModels } from './sim/demand.ts'
import { csvRow } from './sim/export.ts'
import { clock, policies, profiles } from './labels.ts'
import { download, resultsPanel } from './results.ts'
import { presetURL, readPreset, sliders, switchPreset } from './preset.ts'
import type { SliderKey } from './preset.ts'
import { loadImages, View } from './render/view.ts'
import type { Lighting } from './render/terrain.ts'
import { localizePage, spanish, t } from './locale.ts'
import { setSitePanel, showPlan, updateSitePanel } from './phasePanel.ts'
import { cameraDetections } from './render/detections.ts'
import { CameraPanel } from './cameraPanel.ts'
import { simulatorHelp } from './help.ts'
import { fleetViewer } from './fleetViewer.ts'
import { trafficChat } from './chat.ts'
import { sequenceLibrary } from './library.ts'
import type { Replay } from './sequences.ts'
import { screenCompass, type MapRotation, type TrafficPlan } from './sim/traffic.ts'

const icons = { Activity, ArrowUpRight, BookOpen, ChevronLeft, Keyboard, Car, CarFront, ChartColumn, ChevronDown, ChevronRight, CircleQuestionMark, Clock3, CodeXml,
  Cctv, Dices, Infinity: InfinityIcon, LayoutGrid, Link2, Route, Square,
  Download, Gauge, Languages, Layers, LocateFixed, MapPin, Maximize, Minimize, Minus, Moon, PanelRight, Pause, Play, Plus, ScanEye, ScanLine,
  RotateCcw, SlidersHorizontal, StepForward, Sun, Sunset, Timer, X }
function icon(name: keyof typeof icons) {
  return createElement(icons[name], { class: 'lucide', 'aria-hidden': 'true' })
}
const get = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!
const all = (s: string) => document.querySelectorAll<HTMLElement>(s)
const on = (selector: string, fn: () => void) => { get(selector).onclick = fn }
localizePage()
all('[data-icon]').forEach(e => e.replaceWith(icon(e.dataset.icon as keyof typeof icons)))

let url = new URL(location.href)
const requested = url.searchParams.get('site') as ScenarioId
let road: ScenarioId = Object.hasOwn(scenarios, requested) ? requested : firstSite
const preset = readPreset(url.searchParams, road)
let policy: Policy = preset.policy
let userPolicy: CustomPolicy | undefined
let sim = new TrafficSimulation(road, preset.settings, controllers[policy])
type Phase = 'ready' | 'running' | 'paused' | 'finished'
let phase: Phase = 'ready'
let endTick = 300 * HZ
let manual = false
let lastDuration = 300
let records: string[] = []
let lastSample = -1
let rate = 1
let lag = 0
let playbackStartTick = 0
let last = 0
let lastReadout = 0
let toastTimer = 0
const seed = get<HTMLInputElement>('#seed')
const duration = get<HTMLInputElement>('#duration')
const time = get('time')
const [images, photo] = await Promise.all([loadImages(), sim.network.scenario.site ? loadPhoto(road) : undefined]).catch(error => {
  get('#loading').textContent = t('Unable to load the scenery. Check your connection and reload.')
  throw error
})
const view = new View(get('#map'), sim, images, photo)
const cameras = new CameraPanel(view, () => updateURL())
view.openVehicle = fleetViewer()
get('#loading').remove()

function toast(message: string) {
  get('#toast').textContent = t(message)
  get('#toast').hidden = false
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => get('#toast').hidden = true, 2100)
}


function updateSlider(name: SliderKey) {
  const value = sim.settings[name]
  const [label, min, max, , unit] = sliders[name]
  const input = get<HTMLInputElement>('#' + name)
  input.value = String(value)
  input.style.setProperty('--fill', (value - min) * 100 / (max - min) + '%')
  input.setAttribute('aria-valuetext', value + unit)
  get('output[for=' + name + ']').textContent = value + unit
  const site = sim.network.scenario.site
  const street = name === 'avenueGreen' ? site?.avenue : name === 'crossGreen' ? site?.cross : undefined
  const caption = street ? (spanish ? 'Verde en ' + street.name : street.name + ' green')
    : t(name === 'leftTurns' && site?.northEntryOnly ? 'Left turns from south Pasteur' : label)
  get('label[for=' + name + ']').textContent = caption
  if (name === 'flashingGreen') {
    const note = get('#flash-note')
    get('[data-slider=flashingGreen]').hidden = !site
    note.hidden = !site
    note.textContent = t(!value ? 'Green goes directly to yellow.' : policy === 'fixed'
      ? 'Included in the green time. Set to 0 to disable.'
      : 'Flashing adds to green time after a change request. Yellow follows. Set to 0 to disable.')
    input.setAttribute('aria-describedby','flash-note')
  }
}
for (const field of all('[data-slider]')) {
  const name = field.dataset.slider as SliderKey
  const [, min, max, step] = sliders[name]
  field.innerHTML = '<label for="' + name + '"></label><output for="' + name +
    '"></output><input type="range" min="' + min + '" max="' + max + '" step="' + step + '" id="' + name + '">'
  const input = get<HTMLInputElement>('#' + name)
  input.oninput = () => {
    if (locked()) return
    if (phase === 'finished') resetTrial()
    sim.settings[name] = input.valueAsNumber
    updateSlider(name)
  }
  input.onchange = () => { if (!locked()) resetTrial() }
  updateSlider(name)
}

function closeMenus() {
  all('[data-menu]').forEach(b => {
    get('#' + b.dataset.menu).hidden = true
    b.setAttribute('aria-expanded', 'false')
  })
}
document.addEventListener('click', e => {
  if (!(e.target as Element).closest('.menu-anchor')) closeMenus()
})
all('[data-menu]').forEach(b => b.onclick = () => {
  const menu = get('#' + b.dataset.menu)
  const open = menu.hidden
  closeMenus()
  menu.hidden = !open
  if (open) {
    menu.classList.remove('up')
    if (menu.closest('aside') && menu.getBoundingClientRect().bottom > innerHeight) {
      if (b.getBoundingClientRect().top > innerHeight / 2) menu.classList.add('up')
      menu.scrollIntoView({block: 'nearest'})
    }
    b.setAttribute('aria-expanded', 'true')
  }
})
function option(parent: string, id: string, name: string, description: string, select: () => void) {
  const b = document.createElement('button')
  b.dataset.option = id
  b.innerHTML = '<span>' + t(name) + '<small>' + t(description) + '</small></span>'
  b.onclick = () => { closeMenus(); select() }
  get(parent).append(b)
  return b
}
function selectOption(parent: string, id: string) {
  all(parent + ' button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.option === id)))
}
function pickPolicy(key: Policy) {
  policy = key
  sim.controller = key === 'custom' && userPolicy ? userPolicy.fn : controllers[key]
  get('#camera-info').hidden = get('#camera-help').hidden = key !== 'camera'
  get('#algorithm svg:first-child').replaceWith(icon(key === 'camera' ? 'Cctv' : 'Timer'))
  get('#algorithm span').textContent = t(policies[key][0])
  selectOption('#policies', key)
  updateSlider('avenueGreen')
  updateSlider('crossGreen')
  updateSlider('turnGreen')
  updateSlider('flashingGreen')
  const info = get('#custom-info')
  info.hidden = key !== 'custom'
  info.textContent = t(!userPolicy
    ? 'Running the queue example. Edit src/sim/custom.ts or connect a function with the Controller API.'
    : 'Your registered controller is active.')
  const hideGreen = key === 'custom' || key === 'wait' || !!sim.settings.schedule
  get('#green-limit').hidden = hideGreen || !usesGreenLimit(key)
  get('[data-slider=avenueGreen]').hidden = get('[data-slider=crossGreen]').hidden = hideGreen
  get('[data-slider=turnGreen]').hidden = hideGreen || !sim.network.plan.some(p => p.extension)
  get('#signal-plan').replaceChildren(t(sim.settings.schedule ? 'Custom plan' : 'Phases'), icon('ChevronRight'))
}
for (const key of Object.keys(policies) as Policy[]) {
  const [name, description] = policies[key]
  option('#policies', key, name, description, () => {
    if (locked()) return
    pickPolicy(key)
    resetTrial()
  })
}
for (const key of trafficModels) {
  const [name, description] = profiles[key]
  option('#models', key, name, description, () => {
    if (locked()) return
    sim.settings.model = key
    resetTrial()
  })
}
let request = 0
async function changeScenario(key: ScenarioId) {
  const version = ++request
  if (locked() || road === key) return
  try {
    const image = scenarios[key].site ? await loadPhoto(key) : undefined
    if (version !== request || locked()) return
    const config = switchPreset(road, key, sim.settings)
    road = key
    fresh(config, image)
    document.body.classList.remove('show-panel')
  } catch (error) {
    console.error(error)
    toast('Could not load the aerial photograph. Try again.')
  }
}
for (const key of [...siteIds, ...Object.keys(corridors)] as ScenarioId[]) {
  const { name, description, site } = scenarios[key]
  const button = option(site ? '#sites' : '#corridors', key, name, description, () => changeScenario(key))
  if (site) {
    const preview = new Image()
    preview.alt = ''
    preview.fetchPriority = 'low'
    preview.src = './queretaro/thumbs/' + key + '.webp'
    button.prepend(preview)
  }
}
function locationInfo() {
  const { name, site } = scenarios[road]
  get('#road-main').textContent = site?.avenue.name ?? name
  get('#road-side').textContent = site?.cross.name ?? t('Side streets')
  selectOption('#roads', road)
  get('#scenario b').textContent = name
  get('#scenario small').textContent = site ? 'Querétaro, MX' : t('Test corridors')
  get('#credit').hidden = get('#aerial').hidden = !site
  get('[data-slider=leftTurns]').hidden = !sim.network.approaches.some(a => a.left)
  setSitePanel(road, !!site)
  get('[data-option=wave]').hidden = !!site
  document.body.classList.toggle('city', !!site)
  document.title = name + ' — Smart Traffic'
  view.canvas.setAttribute('aria-label', name + ' · ' + (site ? 'Querétaro' : t('Four signalized intersections')))
  if (!site) return
  const source = flights[site.flight]
  get('#author').textContent = '© ' + source.credit + ' · OpenAerialMap'
  get('#photo-title').textContent = name
  get('#photo-date').textContent = site.district + ' · Querétaro · ' + source.date
  get<HTMLAnchorElement>('#satellite').href = satellite(site)
  get<HTMLAnchorElement>('#flight').href = 'https://api.openaerialmap.org/meta/' + source.id
  get('#flight').textContent = '© ' + source.credit + ' · OpenAerialMap'
  if (view.photo) {
    view.photo.alt = name + ' · ' + source.title
    get('#photo-container').replaceChildren(view.photo)
  }
}
on('#aerial', () => get<HTMLDialogElement>('#reference').showModal())
on('#author', () => get('#aerial').click())
pickPolicy(policy)
locationInfo()

function lighting(mode: Lighting) {
  view.setLighting(mode)
  all('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)))
}
all('[data-mode]').forEach(b => b.onclick = () => lighting(b.dataset.mode as Lighting))
all('[data-rate]').forEach(b => b.onclick = () => {
  rate = Number(b.dataset.rate)
  all('[data-rate]').forEach(e => e.setAttribute('aria-pressed', String(b === e)))
})
for (const key of Object.keys(view.layers) as (keyof typeof view.layers)[]) {
  const input = get<HTMLInputElement>('#' + key)
  input.onchange = () => { view.layers[key] = input.checked }
}
const compassFace = get('.compass-face')
let mapRotation: MapRotation = 0
view.changed = (scale, rotation, topSignal) => {
  const stage = get('#map-space')
  stage.classList.toggle('compact-metrics', topSignal < 217)
  stage.classList.toggle('compact-phase', topSignal < 134)
  stage.classList.toggle('tight-map', topSignal < 75)
  const meters = scale > 12 ? 5 : scale > 6 ? 10 : 20
  get('#scale').style.width = Math.round(meters * scale) + 'px'
  get('#scale').textContent = meters + ' m'
  const angle = rotation ? 90 : 0
  if (angle === mapRotation && compassFace.hasAttribute('aria-label')) return
  mapRotation = angle
  const directions = screenCompass(mapRotation)
  for (const label of compassFace.querySelectorAll<SVGTextElement>('[data-side]')) {
    const bearing = directions[label.dataset.side!]
    label.textContent = spanish && bearing === 'W' ? 'O' : bearing
    label.classList.toggle('north', bearing === 'N')
  }
  get('.compass-needle').setAttribute('transform', 'rotate(' + angle + ')')
  compassFace.setAttribute('aria-label', spanish ?
    (rotation ? 'Brújula, norte a la derecha' : 'Brújula, norte arriba') :
    (rotation ? 'Compass, north to the right' : 'Compass, north up'))
}
view.home()
view.select = id => {
  view.selected = id
  if (id >= 0) cameras.setJunction(id)
  get('#inspect').hidden = id < 0
  if (id >= 0) get('#junction').textContent = sim.network.scenario.site?.district ?? t('Junction') + ' ' + (id + 1)
  readout()
}
on('#dismiss', () => view.select(-1))
on('#phase-status', () => view.select(0))
function openPlan() {
  showPlan(sim, policy, locked(), schedule => {
    if (locked()) return
    sim.settings.schedule = schedule
    pickPolicy(policy)
    resetTrial()
  })
}
on('#show-plan', openPlan)
on('#signal-plan', openPlan)
on('#zoom-in', () => view.zoom(1.3))
on('#zoom-out', () => view.zoom(1 / 1.3))
on('#center', () => view.home())
function togglePanel() {
  document.body.classList.toggle(cameras.open || matchMedia('(max-width: 970px)').matches ? 'show-panel' : 'hide-panel')
}
function expand() {
  const expanded = document.body.classList.toggle('expanded')
  document.body.classList.remove('show-panel')
  const button = get('#expand')
  button.replaceChildren(icon(expanded ? 'Minimize' : 'Maximize'))
  button.title = t(expanded ? 'Exit expanded view (F)' : 'Expand map (F)')
  button.setAttribute('aria-label', t(expanded ? 'Exit expanded view' : 'Expand map'))
}
on('#toggle', togglePanel)
on('#scrim', togglePanel)
on('#close-controls', togglePanel)
on('#expand', expand)
const settings = get<HTMLDialogElement>('#settings')
const panel = resultsPanel({
  current: currentResult, locked, reuse: run => void reuse(run), custom: () => userPolicy, notify: toast,
  library: run => void openLibrary(run),
})
on('#vehicles', () => settings.showModal())
const help = simulatorHelp(() => { closeMenus(); chat.showControls() })
on('#camera-help', () => {
  closeMenus()
  get('#guide-minimum').textContent = MIN_GREEN + ' s'
  get('#guide-interval').textContent = SAMPLE_TICKS / HZ + ' s'
  get('#guide-yellow').textContent = sim.settings.yellow + ' s'
  const warning = sim.settings.flashingGreen
  const threshold = greenTime(currentPhase(sim.signals[0]),sim.settings)
  get('#guide-example').textContent = spanish
    ? 'Si se solicita el cambio a los ' + threshold + ' s, ' + (warning ? 'el verde parpadea durante ' + warning + ' s y ' : '') +
      'el amarillo empieza a los ' + (threshold + warning) + ' s.'
    : 'If a change is requested at ' + threshold + ' s, ' + (warning ? 'green flashes for ' + warning + ' s and ' : '') +
      'yellow starts at ' + (threshold + warning) + ' s.'
  get<HTMLDialogElement>('#camera-guide').showModal()
  get('.camera-guide-body').scrollTop = 0
})
document.querySelectorAll<HTMLDialogElement>('dialog:not(#tour)').forEach(dialog => {
  dialog.querySelector('button')!.onclick = () => dialog.close()
  dialog.onclick = e => {
    const b = dialog.getBoundingClientRect()
    if (e.target === dialog && (e.clientX < b.x || e.clientX > b.right || e.clientY < b.y || e.clientY > b.bottom)) dialog.close()
  }
})
on('#apply', () => settings.close())

const openLibrary = sequenceLibrary({
  locked, custom: () => userPolicy?.name ?? '',
  start: run => { panel.playSequence(); void reuse(run) },
  compare: run => panel.compareSequence(run),
})
const chat = trafficChat({
  rotation: () => mapRotation,
  simulation: () => sim, phase: () => phase, library: () => void openLibrary(),
  apply(changes) {
    const effective = sim.demand.queue(changes)
    if (effective.length && !locked()) resetTrial()
    return effective
  },
})

function locked() { return phase === 'running' || phase === 'paused' }
function currentResult(stopped = false, includeTraffic = true) { return result(sim, policy, stopped, userPolicy?.name, includeTraffic) }

function setPhase(next: Phase) {
  phase = next
  const running = next === 'running'
  if (running) playbackStartTick = sim.ticks
  const inTrial = locked()
  document.body.classList.toggle('paused', next === 'paused')
  document.body.classList.toggle('in-trial', inTrial)
  get('#status').textContent = t({ ready: 'Ready', running: 'Simulating', paused: 'Paused', finished: 'Finished' }[next])
  const run = get('#run')
  run.replaceChildren(icon(running ? 'Pause' : 'Play'))
  if (!inTrial) run.append(t('Start'))
  run.title = t(!inTrial ? 'Start' : running ? 'Pause (Space)' : 'Play (Space)')
  run.setAttribute('aria-label', t(!inTrial ? 'Start' : running ? 'Pause simulation' : 'Play simulation'))
  get('#stop').hidden = get('#lock-note').hidden = !inTrial
  get('#progress').hidden = !inTrial || manual
  document.querySelectorAll<HTMLInputElement | HTMLButtonElement>(
    '.experiment input, .experiment button:not(#signal-plan,#camera-help,.open-fleet), #settings input, #scenario, #reset, #restart'
  ).forEach(control => control.disabled = inTrial)
  duration.disabled = manual || inTrial
  get<HTMLButtonElement>('#compare').disabled = inTrial || (manual && phase !== 'finished')
  get('#compare').title = t(manual && phase !== 'finished' ? 'Stop a manual run first' : 'Compare controllers')
  last = performance.now()
  lag = 0
  readout()
}

function configureDuration(seconds: number | null) {
  manual = seconds === null
  if (seconds !== null) lastDuration = seconds
  duration.value = manual ? '' : String(lastDuration)
  duration.placeholder = t('Manual')
  duration.disabled = manual
  get('#unlimited').setAttribute('aria-pressed', String(manual))
}

function updateURL(write = true) {
  const next = presetURL(url, road, sim.settings, policy, manual ? null : lastDuration)
  cameras.writeURL(next.searchParams)
  if (policy === 'custom' && userPolicy) next.searchParams.delete('controller')
  if (write && url.href !== next.href) {
    url = next
    history.replaceState(null, '', url)
  }
  const language = get<HTMLAnchorElement>('#language')
  const translated = new URL(next)
  language.hreflang = spanish ? 'en' : 'es'
  translated.searchParams.set('lang', language.hreflang)
  language.href = translated.href
}

function resetTrial(resetEngine = true, writeURL = true) {
  if (resetEngine) sim.reset()
  cameras.invalidate()
  panel.clear()
  records = []
  lastSample = -1
  seed.value = String(sim.settings.seed)
  get('#model span').textContent = t(profiles[sim.settings.model][0])
  selectOption('#models', sim.settings.model)
  updateURL(writeURL)
  setPhase('ready')
}

function fresh(config: Partial<Settings>, image?: HTMLImageElement) {
  if (policy === 'wave' && scenarios[road].site) policy = 'fixed'
  sim = new TrafficSimulation(road, config, controllers[policy])
  pickPolicy(policy)
  view.change(sim, image)
  cameras.change()
  locationInfo()
  for (const key of Object.keys(sliders) as SliderKey[]) updateSlider(key)
  resetTrial(false)
}

async function reuse(run: Result | Replay) {
  const version = ++request
  try {
    const image = scenarios[run.scenario].site ? await loadPhoto(run.scenario) : undefined
    if (version !== request || locked()) return
    policy = run.policy
    if (policy === 'custom' && run.customName !== (userPolicy?.name ?? '')) {
      policy = 'fixed'
      toast('Custom controller unavailable. Loaded traffic with fixed time.')
    }
    road = run.scenario
    configureDuration('seconds' in run ? run.seconds : run.metrics.time)
    fresh(run.settings, image)
    if (run.traffic || 'seconds' in run) begin(false,run.traffic)
    document.body.classList.remove('show-panel')
  } catch (error) {
    console.error(error)
    toast('Could not load the aerial photograph. Try again.')
  }
}

function validInputs() {
  if (!seed.validity.valid || (!manual && !duration.validity.valid)) {
    chat.showControls()
    document.body.classList.remove('expanded', 'hide-panel')
    if (innerWidth <= 970 || cameras.open) document.body.classList.add('show-panel')
    const bad = seed.validity.valid ? duration : seed
    bad.focus()
    bad.reportValidity()
    return false
  }
  sim.settings.seed = seed.valueAsNumber
  if (!manual) lastDuration = duration.valueAsNumber
  return true
}

seed.onchange = () => {
  if (!locked() && seed.validity.valid) {
    sim.settings.seed = seed.valueAsNumber
    resetTrial()
  }
}
duration.onchange = () => {
  if (locked() || !duration.validity.valid) return
  lastDuration = duration.valueAsNumber
  if (phase === 'finished') resetTrial()
  else updateURL()
  readout()
}
on('#unlimited', () => {
  configureDuration(manual ? lastDuration : null)
  resetTrial()
})
on('#randomize', () => {
  sim.settings.seed = crypto.getRandomValues(new Uint32Array(1))[0] & 0x7fffffff
  resetTrial()
})
on('#reset', () => {
  policy = 'fixed'
  configureDuration(300)
  get('[data-rate="1"]').click()
  if (!get('[data-mode=day]').matches('[aria-pressed=true]')) lighting('day')
  fresh({}, view.photo)
  toast('Default settings restored')
})
on('#restart', () => resetTrial())
on('#compare', () => {
  if (!validInputs()) return
  panel.compare(phase === 'finished' ? sim.time : lastDuration)
})

function sample() {
  if (sim.ticks === lastSample) return
  const {header, line} = csvRow(currentResult(false,false), sim.observe())
  if (!records.length) records.push(header)
  records.push(line)
  lastSample = sim.ticks
}

on('#download', () => {
  const data = records.slice()
  if (sim.ticks !== lastSample) {
    const {header, line} = csvRow(currentResult(false,false), sim.observe())
    if (!data.length) data.push(header)
    data.push(line)
  }
  download([road, sim.settings.model, sim.settings.seed, policy, 'timeline'].join('-'), data.join('\r\n'))
})

function begin(paused = false, traffic?:TrafficPlan) {
  if (locked() || !validInputs()) return false
  ++request
  closeMenus()
  endTick = manual ? Infinity : durationTicks(lastDuration)
  if (traffic) sim.reset(sim.settings.seed,48,traffic)
  resetTrial(!traffic)
  try {
    if (policy === 'custom') userPolicy?.reset?.()
  } catch (error) {
    controllerError(error)
    return false
  }
  sample()
  setPhase(paused ? 'paused' : 'running')
  document.body.classList.remove('show-panel')
  return true
}

function finish(stopped: boolean) {
  if (!locked()) return
  if (sim.ticks === 0) { resetTrial(); return }
  sample()
  if (sim.demand.remaining) sim.demand.continueLive()
  setPhase('finished')
  panel.finish(currentResult(stopped))
}

function controllerError(error: unknown) {
  console.error(error)
  pickPolicy('fixed')
  resetTrial()
  toast('Controller error. Run discarded and fixed time restored.')
}

function advance(ticks: number) {
  try {
    const done = advanceTrial(sim, endTick, ticks, () => { if (sim.ticks % HZ === 0) sample() })
    if (done) finish(false)
  } catch (error) {
    controllerError(error)
  }
}

function toggleRun() {
  if (!locked()) begin()
  else setPhase(phase === 'running' ? 'paused' : 'running')
}
on('#run', toggleRun)
on('#stop', () => finish(true))
on('#step', () => {
  if (!locked() && !begin(true)) return
  setPhase('paused')
  advance(HZ)
  readout()
})

const shortcuts: Record<string, () => void> = {
  ' ': toggleRun, r: () => get('#restart').click(), '.': () => get('#step').click(), f: expand,
  '+': () => view.zoom(1.3), '=': () => view.zoom(1.3), '-': () => view.zoom(1/1.3),
  '0': () => view.home(), c: togglePanel, v: () => cameras.toggle(), '?': () => get('#help').click(),
}
document.addEventListener('keydown', event => {
  if (event.ctrlKey || event.metaKey || event.altKey || document.querySelector('dialog[open]')) return
  if ((event.target as Element).closest('#traffic-chat,textarea,[contenteditable]')) return
  const key = event.key.toLowerCase()
  if (key === 'escape') {
    if (document.querySelector('[data-menu][aria-expanded=true]')) closeMenus()
    else if (document.body.classList.contains('show-panel')) togglePanel()
    else if (view.selected >= 0) view.select(-1)
    else if (cameras.open) cameras.escape()
    else if (document.body.classList.contains('expanded')) expand()
    return
  }
  if ((event.target as Element).matches('input, select') || (key === ' ' && (event.target as Element).matches('button:focus-visible'))) return
  if (key >= '1' && Number(key) <= sim.signals.length && key.length === 1) view.select(Number(key) - 1)
  if (!shortcuts[key]) return
  event.preventDefault()
  shortcuts[key]()
})

function readout() {
  chat.update()
  const m = sim.metrics()
  get('#active').textContent = String(m.active)
  get('#speed').textContent = m.meanSpeed.toFixed(1)
  get('#wait').textContent = m.meanWait.toFixed(1)
  if (sim.network.scenario.site) {
    updateSitePanel(sim, view.selected >= 0)
  } else if (view.selected >= 0) {
    const j = sim.observe()[view.selected], signal = sim.signals[j.id]
    const street = (axis: 'avenue' | 'cross') => t(axis === 'avenue' ? 'Avenue' : 'Cross street')
    for (const axis of ['avenue', 'cross'] as const) {
      const lamp = light(signal, axis)
      const color = { green: '#5aeaac', yellow: '#ffc34e', red: '#ff5a55' }[lamp]
      get('#' + axis + '-info').innerHTML = '<i style="background:' + color + '" title="' + t(lamp) + '"></i>' +
        street(axis) + '<b>' + j[axis].queued + ' ' + t('queued') + '</b>'
    }
    get('#phase').textContent = (j.stage === 'clearance' ? t('All red') : street(j.axis) + ' · ' + t(j.stage)) +
      ' · ' + j.elapsed.toFixed(1) + ' s'
  }
  get('#limit').textContent = manual ? ' / ∞' : ' / ' + clock(lastDuration, true)
  get('#progress').style.width = Math.min(100, 100 * sim.time / lastDuration) + '%'
  panel.live()
}

const mainCount = get('#main-count'), sideCount = get('#side-count')
function playbackFraction() {
  return phase === 'running' && sim.ticks > playbackStartTick ? lag / DT : 1
}

function frame(now: number) {
  if (phase === 'running' && !help.open()) {
    lag += Math.max(0, Math.min(0.25, (now - last) / 1000)) * rate
    const ticks = Math.floor(lag / DT)
    if (ticks > 0) {
      lag -= ticks * DT
      advance(ticks)
    }
  }
  last = now
  const stamp = clock(sim.time, phase === 'finished' || phase === 'paused')
  if (time.textContent !== stamp) time.textContent = stamp
  if (now - lastReadout > 150) {
    readout()
    lastReadout = now
  }
  // Pause and single-step show the completed tick. Don't replay that
  // tick backwards while waiting for the first physics step after resume.
  const fraction = playbackFraction()
  const {avenue, cross} = sim.visibleCounts(fraction)
  if (mainCount.textContent !== String(avenue)) mainCount.textContent = String(avenue)
  if (sideCount.textContent !== String(cross)) sideCount.textContent = String(cross)
  const traffic = view.draw(fraction)
  if (cameras.open) cameras.draw(fraction, stamp, traffic)
  requestAnimationFrame(frame)
}

const api = {
  scenario: () => road,
  registerController(fn: Controller, options: {reset?: () => void, name?: string} = {}) {
    if (typeof fn !== 'function') throw new TypeError('Supply a synchronous controller function.')
    if (locked() && sim.ticks) throw new Error('Stop or reset the current trial before replacing its controller.')
    userPolicy = {fn, name: options.name?.trim().slice(0, 64) || 'Custom', reset: options.reset}
    pickPolicy('custom')
    resetTrial()
  },
  observe: () => sim.observe(),
  cameraDetections: (junction?: number) => cameraDetections(sim, junction, playbackFraction()),
  metrics: () => sim.metrics(),
  history: panel.history,
  settings: () => ({...sim.settings}),
  reset: () => resetTrial(),
  pause: () => { if (phase === 'running') setPhase('paused') },
  resume: () => { if (phase === 'paused') setPhase('running'); else if (!locked()) begin() },
  stop: () => finish(true),
}
Object.assign(window, { smartTraffic: api })
configureDuration(preset.seconds)
cameras.restore(url.searchParams)
resetTrial(false, false)
if (url.searchParams.get('tour') === '1') help.start()
requestAnimationFrame(frame)
