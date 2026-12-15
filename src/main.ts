import { ArrowUpRight, Car, CarFront, ChevronDown, ChevronRight, CircleQuestionMark, Clock3, CodeXml,
  createElement, Download, Gauge, Languages, Layers, LocateFixed, MapPin, Maximize, Minimize, Minus, Moon, PanelRight, ScanEye,
  Pause, Play, Plus, RotateCcw, SlidersHorizontal, StepForward, Sun, Sunset, Timer, X } from 'lucide'
import { TrafficSimulation } from './sim/simulation.ts'
import type { Settings } from './sim/simulation.ts'
import { corridors, scenarios } from './sim/network.ts'
import { firstSite, flights, satellite, siteIds } from './sim/queretaro.ts'
import { loadPhoto } from './render/site.ts'
import type { ScenarioId } from './sim/network.ts'
import { actuated, DT, fixed, HZ, light, wave } from './sim/signals.ts'
import type { Controller } from './sim/signals.ts'
import { custom } from './sim/custom.ts'
import { loadImages, View } from './render/view.ts'
import type { Lighting } from './render/terrain.ts'
import { localizePage, spanish, t } from './locale.ts'

const icons = { ArrowUpRight, Car, CarFront, ChevronDown, ChevronRight, CircleQuestionMark, Clock3, CodeXml,
  Download, Gauge, Languages, Layers, LocateFixed, MapPin, Maximize, Minimize, Minus, Moon, PanelRight, Pause, Play, Plus, ScanEye,
  RotateCcw, SlidersHorizontal, StepForward, Sun, Sunset, Timer, X }
function icon(name: keyof typeof icons) {
  return createElement(icons[name], { class: 'lucide', 'aria-hidden': 'true' })
}
const get = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!
const all = (s: string) => document.querySelectorAll<HTMLElement>(s)
const on = (selector: string, fn: () => void) => { get(selector).onclick = fn }
localizePage()
all('[data-icon]').forEach(e => e.replaceWith(icon(e.dataset.icon as keyof typeof icons)))

const policies = {
  fixed: ['Fixed time', 'Preset green times for each street', fixed],
  wave: ['Green wave', 'Offset signals for eastbound traffic', wave],
  actuated: ['Vehicle actuated', 'Switch based on approaching vehicles', actuated],
  custom: ['Custom controller', 'Run your own signal policy', custom],
} as const
type Policy = keyof typeof policies
const url = new URL(location.href)
const requested = url.searchParams.get('site') as ScenarioId
let road: ScenarioId = Object.hasOwn(scenarios, requested) ? requested : firstSite
let policy: Policy = 'fixed'
let userPolicy: Controller = custom
let sim = new TrafficSimulation(road)
let runSeed = sim.settings.seed
let playing = true
let rate = 1
let lag = 0
let last = 0
let lastReadout = 0
let toastTimer = 0
const seed = get<HTMLInputElement>('.seed input')
const [images, photo] = await Promise.all([loadImages(), sim.network.scenario.site ? loadPhoto(road) : undefined]).catch(error => {
  get('#loading').textContent = t('Unable to load the scenery. Check your connection and reload.')
  throw error
})
const view = new View(get('canvas'), sim, images, photo)
get('#loading').remove()

function toast(message: string) {
  get('#toast').textContent = t(message)
  get('#toast').hidden = false
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => get('#toast').hidden = true, 2100)
}

type Slider = [string, number, number, number, string]
const sliders = {
  density: ['Traffic density', 0, 100, 1, '%'],
  speedLimit: ['Speed limit', 20, 80, 5, ' km/h'],
  avenueGreen: ['Avenue green', 6, 70, 1, ' s'],
  crossGreen: ['Cross street green', 6, 70, 1, ' s'],
  yellow: ['Yellow light', 2, 6, 1, ' s'],
  heavy: ['Buses and trucks', 0, 100, 1, '%'],
  turns: ['Right turns from curb lane', 0, 100, 1, '%'],
  variation: ['Speed variation', 0, 30, 1, '%'],
  headway: ['Following time', 0.8, 3, 0.1, ' s'],
  sideDemand: ['Side street demand relative to avenue', 0, 150, 5, '%'],
} satisfies Record<Exclude<keyof Settings, 'seed'>, Slider>
type SliderKey = keyof typeof sliders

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
  const caption = street ? (spanish ? 'Verde en ' + street.name : street.name + ' green') : t(label)
  get('label[for=' + name + ']').textContent = policy === 'actuated' && name.endsWith('Green')
    ? (spanish ? caption.replace('Verde', 'Verde máx.') : 'Max. ' + (street ? caption : caption.toLowerCase())) : caption
}
for (const field of all('[data-slider]')) {
  const name = field.dataset.slider as SliderKey
  const [, min, max, step] = sliders[name]
  field.innerHTML = '<label for="' + name + '"></label><output for="' + name +
    '"></output><input type="range" min="' + min + '" max="' + max + '" step="' + step + '" id="' + name + '">'
  const input = get<HTMLInputElement>('#' + name)
  input.oninput = () => {
    sim.settings[name] = input.valueAsNumber
    updateSlider(name)
  }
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
    if (menu.id === 'policies' && menu.getBoundingClientRect().bottom > innerHeight) {
      menu.classList.add('up')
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
  sim.controller = key === 'custom' ? userPolicy : policies[key][2]
  get('#algorithm span').textContent = t(policies[key][0])
  selectOption('#policies', key)
  updateSlider('avenueGreen')
  updateSlider('crossGreen')
  const info = get('#custom-info')
  info.hidden = key !== 'custom'
  info.textContent = t(userPolicy === custom
    ? 'Running the queue example. Edit src/sim/custom.ts or connect a function with the Controller API.'
    : 'Your registered controller is active.')
  get('[data-slider=avenueGreen]').hidden = get('[data-slider=crossGreen]').hidden = !info.hidden
}
for (const key of Object.keys(policies) as Policy[]) {
  const [name, description] = policies[key]
  option('#policies', key, name, description, () => pickPolicy(key))
}
let request = 0
async function changeScenario(key: ScenarioId) {
  const version = ++request
  if (road === key) return
  try {
    const image = scenarios[key].site ? await loadPhoto(key) : undefined
    if (version !== request) return
    road = key
    url.searchParams.set('site', key)
    history.replaceState(null, '', url)
    fresh(false, image)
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
  const language = get<HTMLAnchorElement>('#language')
  const translated = new URL(url)
  language.hreflang = spanish ? 'en' : 'es'
  translated.searchParams.set('lang', language.hreflang)
  language.href = translated.href
  selectOption('#roads', road)
  get('#scenario b').textContent = name
  get('#scenario small').textContent = site ? 'Querétaro, MX' : t('Test corridors')
  get('#credit').hidden = get('#aerial').hidden = !site
  get('[data-option=wave]').hidden = !!site
  document.body.classList.toggle('city', !!site)
  document.title = name + ' — Smart Traffic'
  get('canvas').setAttribute('aria-label', name + ' · ' + (site ? 'Querétaro' : t('Four signalized intersections')))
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
selectOption('#policies', policy)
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
view.changed = (scale, rotation) => {
  const meters = scale > 12 ? 5 : scale > 6 ? 10 : 20
  get('#scale').style.width = Math.round(meters * scale) + 'px'
  get('#scale').textContent = meters + ' m'
  get('.north svg').style.transform = rotation ? 'rotate(90deg)' : ''
}
view.home()
view.select = id => {
  view.selected = id
  get('#inspect').hidden = id < 0
  if (id >= 0) get('#junction').textContent = sim.network.scenario.site?.district ?? t('Junction') + ' ' + (id + 1)
  readout()
}
on('#dismiss', () => view.select(-1))
on('#zoom-in', () => view.zoom(1.3))
on('#zoom-out', () => view.zoom(1 / 1.3))
on('#center', () => view.home())
function togglePanel() {
  document.body.classList.toggle(matchMedia('(max-width: 970px)').matches ? 'show-panel' : 'hide-panel')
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
const analytics = get<HTMLDialogElement>('#analytics')
on('#vehicles', () => settings.showModal())
on('#help', () => get<HTMLDialogElement>('#guide').showModal())
on('#stats', () => { analytics.showModal(); readout() })
document.querySelectorAll('dialog').forEach(dialog => {
  const close = () => { if (seed.reportValidity()) dialog.close() }
  dialog.querySelector('button')!.onclick = close
  dialog.onclick = e => {
    const b = dialog.getBoundingClientRect()
    if (e.target === dialog && (e.clientX < b.x || e.clientX > b.right || e.clientY < b.y || e.clientY > b.bottom)) close()
  }
})
seed.required = true
seed.oninput = () => { if (seed.validity.valid) sim.settings.seed = seed.valueAsNumber }
settings.onclose = () => { seed.value = String(sim.settings.seed) }
on('#apply', () => { if (seed.reportValidity()) settings.close() })
on('#populate', () => {
  if (!seed.reportValidity()) return
  settings.close()
  restart()
})

function play(next: boolean) {
  playing = next
  document.body.classList.toggle('paused', !playing)
  const run = get('#run')
  run.replaceChildren(icon(playing ? 'Pause' : 'Play'))
  run.title = t(playing ? 'Pause (Space)' : 'Play (Space)')
  run.setAttribute('aria-label', t(playing ? 'Pause simulation' : 'Play simulation'))
  get('#status').textContent = t(playing ? 'Simulating' : 'Paused')
  last = performance.now()
  lag = 0
}

function clearRun() {
  runSeed = sim.settings.seed
  last = performance.now()
  lag = 0
  records = []
  sample()
  readout()
}
function restart() {
  sim.reset()
  clearRun()
  toast('Simulation restarted')
}
function fresh(reset: boolean, image = reset ? view.photo : undefined) {
  sim = new TrafficSimulation(road, reset ? {} : { ...sim.settings, speedLimit: scenarios[road].limit })
  if (reset) {
    policy = 'fixed'
    get('[data-rate="1"]').click()
    if (!get('[data-mode=day]').matches('[aria-pressed=true]')) lighting('day')
    toast('Default settings restored')
  }
  if (policy === 'wave' && sim.network.scenario.site) policy = 'fixed'
  pickPolicy(policy)
  view.change(sim, image)
  locationInfo()
  seed.value = String(sim.settings.seed)
  for (const key of Object.keys(sliders) as SliderKey[]) updateSlider(key)
  clearRun()
}
on('#reset', () => fresh(true))
on('#restart', restart)
on('#run', () => play(!playing))
on('#step', () => {
  play(false)
  for (let count = 0; count < HZ; count++) if (!tick()) break
  readout()
})

const shortcuts: Record<string, () => void> = {
  ' ': () => play(!playing), r: restart, '.': () => get('#step').click(), f: expand,
  '+': () => view.zoom(1.3), '=': () => view.zoom(1.3), '-': () => view.zoom(1/1.3),
  '0': () => view.home(), c: togglePanel, '?': () => get('#help').click(),
}
document.addEventListener('keydown', event => {
  if (event.ctrlKey || event.metaKey || event.altKey || document.querySelector('dialog[open]')) return
  const key = event.key.toLowerCase()
  if (key === 'escape') {
    if (document.querySelector('[aria-expanded=true]')) closeMenus()
    else if (document.body.classList.contains('show-panel')) togglePanel()
    else if (view.selected >= 0) view.select(-1)
    else if (document.body.classList.contains('expanded')) expand()
    return
  }
  if (key === ' ' && (event.target as Element).matches('button:focus-visible,input[type=checkbox]')) return
  if (key >= '1' && Number(key) <= sim.signals.length && key.length === 1) view.select(Number(key) - 1)
  if (!shortcuts[key]) return
  event.preventDefault()
  shortcuts[key]()
})

function clock(time: number) {
  return [Math.floor(time / 3600), Math.floor(time / 60) % 60, Math.floor(time) % 60]
    .map(value => String(value).padStart(2, '0')).join(':')
}

function readout() {
  const m = sim.metrics()
  get('time').textContent = clock(m.time)
  get('#active').textContent = String(m.active)
  get('#speed').textContent = m.meanSpeed.toFixed(1)
  get('#wait').textContent = m.meanWait.toFixed(1)
  if (view.selected >= 0) {
    const j = sim.observe()[view.selected], signal = sim.signals[j.id]
    const street = (axis: 'avenue' | 'cross') => sim.network.scenario.site?.[axis].name ?? t(axis === 'avenue' ? 'Avenue' : 'Cross street')
    for (const axis of ['avenue', 'cross'] as const) {
      const lamp = light(signal, axis)
      const color = { green: '#5aeaac', yellow: '#ffc34e', red: '#ff5a55' }[lamp]
      get('#' + axis + '-info').innerHTML = '<i style="background:' + color + '" title="' + t(lamp) + '"></i>' +
        street(axis) + '<b>' + j[axis].queued + ' ' + t('queued') + '</b>'
    }
    get('#phase').textContent = (j.stage === 'clearance' ? t('All red') : street(j.axis) + ' · ' + t(j.stage)) +
      ' · ' + j.elapsed.toFixed(1) + ' s'
  }
  if (analytics.open) {
    get('#summary').textContent = scenarios[road].name + ' · ' + t(policies[policy][0]) + ' · ' + clock(m.time)
    const rows = { 'Active vehicles': m.active, 'Stopped vehicles': m.stopped, 'Completed trips': m.completed,
      'Blocked arrivals': m.blocked, 'Total stopped time': m.stoppedSeconds.toFixed(1) + (spanish ? ' veh·s' : ' vehicle-s'),
      'Average speed': m.meanSpeed.toFixed(2) + ' km/h', 'Average wait': m.meanWait.toFixed(2) + ' s' }
    get('#report').innerHTML = Object.entries(rows).map(([k, v]) => '<div>' + t(k) + '<b>' + v + '</b></div>').join('')
  }
}

const columns = 'seconds,scenario,controller,seed,density,speed_limit_kmh,side_pct,heavy_pct,turn_pct,variation_pct,headway_s,avenue_s,cross_s,yellow_s,active,stopped,mean_speed_kmh,mean_wait_s,completed,admitted,blocked,stopped_vehicle_s'
let records: string[] = []
function sample() {
  const m = sim.metrics(), s = sim.settings
  records.push([m.time, road, policy, runSeed, s.density, s.speedLimit, s.sideDemand, s.heavy, s.turns, s.variation,
    s.headway, s.avenueGreen, s.crossGreen, s.yellow, m.active, m.stopped, m.meanSpeed.toFixed(3), m.meanWait.toFixed(3),
    m.completed, m.admitted, m.blocked, m.stoppedSeconds,
    ...sim.observe().map(j => j.avenue.queued + j.cross.queued)].join(','))
}
on('#download', () => {
  const a = document.createElement('a')
  const header = [columns, ...sim.signals.map((_, i) => 'j' + (i + 1) + '_queue')].join(',')
  a.href = URL.createObjectURL(new Blob([[header, ...records].join('\n')], {type: 'text/csv'}))
  a.download = 'smart-traffic-' + road + '-' + policy + '.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
})

function tick() {
  try {
    sim.step()
  } catch (error) {
    console.error(error)
    pickPolicy('fixed')
    play(false)
    toast('Controller error. Paused and restored fixed time.')
    return false
  }
  if (Number.isInteger(sim.time)) sample()
  return true
}

function frame(now: number) {
  if (playing) {
    lag += Math.max(0, Math.min(0.25, (now - last) / 1000)) * rate
    while (lag >= DT) {
      lag -= DT
      tick()
    }
  }
  last = now
  if (now - lastReadout > 150) {
    readout()
    lastReadout = now
  }
  view.draw(playing ? lag / DT : 1)
  requestAnimationFrame(frame)
}

const api = {
  scenario: () => road,
  registerController(fn: Controller) {
    if (typeof fn !== 'function') throw new TypeError('Supply a synchronous controller function.')
    userPolicy = fn
    pickPolicy('custom')
  },
  observe: () => sim.observe(),
  metrics: () => sim.metrics(),
  reset: restart,
  pause: () => play(false),
  resume: () => play(true),
}
Object.assign(window, { smartTraffic: api })
clearRun()
requestAnimationFrame(frame)
