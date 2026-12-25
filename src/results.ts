import { runComparison } from './compareClient.ts'
import { comparableRuns, comparisonRows, planKey, sameDemand, usesGreenLimit } from './sim/backtest.ts'
import type { CustomPolicy, Result } from './sim/backtest.ts'
import { scenarios } from './sim/network.ts'
import { comparisonCSV } from './sim/export.ts'
import { approachLabel, clock, policyLabel, profiles, roadLabel } from './labels.ts'
import { scheduledPhases, sitePlans } from './sim/phases.ts'
import type { SiteId } from './sim/queretaro.ts'
import { t, spanish } from './locale.ts'
import { presetURL } from './preset.ts'
import { exportJSON } from './library.ts'
import { sequence, type Replay } from './sequences.ts'

const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const dialog = get<HTMLDialogElement>('analytics')
const history = get<HTMLSelectElement>('history')
const storageKey = 'smart-traffic.trials.v1'
const keep = 50
const saved: Result[] = []
let shown: Result | undefined
let latest: Result | undefined
let active = false
const reference = get<HTMLSelectElement>('delta-reference')
let batch: AbortController | undefined
let busy = false

try {
  const list: Result[] = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
  for (const item of list.slice(0, keep)) {
    // Historical runs had no transition delay, including in Querétaro.
    item.settings.flashingGreen ??= 0
    if (Object.hasOwn(scenarios, item.scenario) && Object.hasOwn(profiles, item.settings.model) &&
      Array.isArray(item.metrics.byRoad) && Array.isArray(item.metrics.byJunction) && item.metrics.time > 0) saved.push(item)
  }
} catch {
  get('storage-note').hidden = false
}

function save(...runs: Result[]) {
  saved.unshift(...runs)
  saved.splice(keep)
  try { localStorage.setItem(storageKey, JSON.stringify(saved)) } catch { get('storage-note').hidden = false }
}

export function download(name: string, contents: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob(['\uFEFF', contents], {type: 'text/csv;charset=utf-8'}))
  link.download = 'smart-traffic-' + name + '.csv'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

function label(run: Result) {
  const s = run.settings
  return [scenarios[run.scenario].name, policyLabel(run), t(profiles[s.model][0]), s.density + '%',
    t('Seed') + ' ' + run.settings.seed, clock(run.metrics.time, true),
    run.traffic ? t('Dynamic') : ''].filter(Boolean).join(' · ')
}

function element(tag: string, text = '') {
  const node = document.createElement(tag)
  node.textContent = text
  return node
}

function table(id: string, headers: string[], rows: (string | number | HTMLElement)[][], highlight = -1) {
  const root = get(id)
  root.replaceChildren()
  const head = element('thead'), row = element('tr')
  for (const header of headers) row.append(element('th', header))
  head.append(row)
  const body = element('tbody')
  for (const [index, values] of rows.entries()) {
    const tr = element('tr')
    if (index === highlight) tr.className = 'selected'
    for (const value of values) {
      const td = element('td')
      if (value instanceof HTMLElement) td.append(value)
      else td.textContent = String(value)
      tr.append(td)
    }
    body.append(tr)
  }
  root.append(head, body)
}

function render(run: Result) {
  const {settings: s, metrics: m} = run
  const site = scenarios[run.scenario].site
  const legacy = !m.byApproach
  const plan = site ? sitePlans[run.scenario as SiteId] : []
  const extraGreen = !legacy && plan.some(p => p.extension)
  const times = (entry: Result, showPlan = false) => {
    const {schedule, avenueGreen, crossGreen, turnGreen, yellow} = entry.settings
    const timed = showPlan || entry.policy === 'fixed' || usesGreenLimit(entry.policy) || entry.policy === 'wave'
    const custom = schedule && scheduledPhases(schedule, plan)
    if (custom) {
      const groups = custom.order.map((id, i) => 'P' + id + (timed ? ' ' + custom.phases[i].seconds + 's' : ''))
      return groups.join(' → ') + ' · ' + t('Yellow light') + ' ' + yellow + ' s'
    }
    if (!timed) return t('Yellow light') + ' ' + yellow + ' s'
    return [avenueGreen, crossGreen, ...(extraGreen ? [turnGreen] : []), yellow].join(' / ') + ' s'
  }
  const planLabel = (entry: Result) =>
    (entry.policy === 'wait' || entry.policy === 'custom' ? t('Plan') + ' · ' : '') + times(entry,true) +
    (site ? ' · ' + t('Flashing green') + ' ' + entry.settings.flashingGreen + ' s' : '')
  const replay = get<HTMLAnchorElement>('replay')
  replay.hidden = legacy || !!run.traffic || !!run.customName || !shown || m.time > 86400
  get('reuse').querySelector('span')!.textContent = t(run.traffic ? 'Replay sequence' : 'Use settings')
  get('save-sequence').hidden = get('export-sequence').hidden = legacy || !shown || m.time > 86400
  if (!replay.hidden) replay.href = presetURL(new URL(location.href), run.scenario, s, run.policy, m.time).href
  get('summary').textContent = [t(profiles[s.model][0]), t('Seed') + ' ' + s.seed,
    t('Density') + ' ' + s.density + '%', clock(m.time, true), policyLabel(run),
    run.stopped ? t('Stopped manually') : '', legacy ? t('Previous simulation version') : '',
    run.traffic ? t('Dynamic') + ' · ' + run.traffic.events.length + (spanish ? ' cambios' : ' changes') : ''].filter(Boolean).join(' · ')
  get('headline').replaceChildren(...[
    [t('Vehicles passed'), m.passed], m.byRoad.length > 2 ? [t('Crossings'), m.crossings] : [t('Completed trips'), m.completed],
    [t('Offered arrivals'), m.offered], [t('Blocked arrivals'), m.blocked],
  ].map(([name, value]) => {
    const block = element('div', String(name))
    block.append(element('b', String(value)))
    return block
  }))

  const rows = active || !m.time ? [run] : comparableRuns(run, saved)
  get('comparison').hidden = rows.length < 2
  if (rows.length > 1) {
    const previous = reference.value
    reference.replaceChildren(new Option(t('Fixed time for each matching plan'), ''),
      ...rows.map(entry => new Option(policyLabel(entry) + ' · ' + planLabel(entry), planKey(entry))))
    if (rows.some(entry => planKey(entry) === previous)) reference.value = previous
    reference.onchange = () => render(run)
    const comparisons = comparisonRows(rows, reference.value)
    const missing = comparisons.some(row => !row.baseline)
    get('baseline').textContent = t('Δ in unique vehicles') + ' · ' + t('Same demand') + ' ' + m.demandId +
      (missing ? ' · ' + t('N/A means there is no fixed run for that plan.') : '')
    table('ranking', [t('Controller'), t('Unique'), 'Δ', ...m.byRoad.map(r => roadLabel(r.name)), t('Blocked'), t('Stopped (veh·s)')],
      comparisons.map(({run:entry, baseline, delta}) => {
        const button = element('button', policyLabel(entry))
        button.append(element('small', planLabel(entry)))
        button.onclick = () => {
          select(entry)
          get('comparison').scrollIntoView({block:'nearest'})
        }
        const change = element('b', delta === undefined ? t('N/A') : entry === baseline ? '—' : (delta > 0 ? '+' : '') + delta)
        change.className = !delta ? '' : delta > 0 ? 'gain' : 'loss'
        return [button, entry.metrics.passed, change, ...entry.metrics.byRoad.map(r => r.vehicles), entry.metrics.blocked,
          Math.round(entry.metrics.stoppedSeconds)]
      }), rows.indexOf(run))
  }

  const max = Math.max(1, ...m.byRoad.map(r => r.vehicles))
  get('roads-report').replaceChildren(...m.byRoad.map(road => {
    const row = element('div')
    const track = element('span'), bar = element('i')
    bar.style.width = road.vehicles * 100 / max + '%'
    track.append(bar)
    row.append(element('span', roadLabel(road.name)), track, element('b', String(road.vehicles)))
    return row
  }))
  get('count-note').textContent = t('Counted when the front of a vehicle crosses the stop line, including turns on the incoming road.') +
    (m.byJunction.length > 1 ? ' ' + t('Each vehicle counts once per road and once overall. A vehicle can cross several stop lines.') : '')
  get('junction-report').hidden = m.byJunction.length < 2
  if (m.byJunction.length > 1) {
    table('junction-report', [t('Junction'), m.byRoad[0].name, t('Cross street'), t('Crossings')],
      m.byJunction.map(j => ['J' + (j.id + 1), j.avenue, j.cross, j.avenue + j.cross]))
  }
  get('movements').hidden = !m.byApproach?.length
  if (site && m.byApproach?.length) {
    table('movement-report', [t('From'), t('Left'), t('Through'), t('Right'), 'Total'],
      m.byApproach.map(a => [approachLabel(site[a.axis].name, a.from), a.left, a.through, a.right,
        a.left + a.through + a.right]))
  }

  const details = {
    'Active vehicles': m.active, 'Stopped vehicles': m.stopped, 'Completed trips': m.completed,
    'Admitted arrivals': m.admitted, 'Total stopped time': m.stoppedSeconds.toFixed(1) + (spanish ? ' veh·s' : ' vehicle-s'),
    'Average speed': m.meanSpeed.toFixed(2) + ' km/h', 'Average wait': m.meanWait.toFixed(2) + ' s',
    'Speed limit': s.speedLimit + ' km/h', 'Buses and trucks': s.heavy + '%', 'Side street demand': s.sideDemand + '%',
    'Right turns from curb lane': s.turns + '%', 'Speed variation': s.variation + '%', 'Following time': s.headway + ' s',
    ...(!legacy && plan.some(p => p.left) ? {[site?.northEntryOnly ? 'Left turns from south Pasteur' : 'Left turns from inner lane']: s.leftTurns + '%'} : {}),
    ...(extraGreen && !s.schedule ? {'Green with turn arrow': s.turnGreen + ' s'} : {}),
    ...(site ? {'Flashing green': s.flashingGreen + ' s'} : {}),
    [s.schedule ? 'Custom plan' : usesGreenLimit(run.policy) ? 'Change thresholds / yellow' : 'Green times / yellow']: times(run),
    'Demand checksum': m.demandId,
  }
  get('report').replaceChildren(...Object.entries(details).map(([name, value]) => {
    const line = element('div', t(name))
    line.append(element('b', String(value)))
    return line
  }))
  get('download').hidden = !m.time || (!!shown && (!latest || !sameDemand(latest, run) ||
    planKey(latest) !== planKey(run) || JSON.stringify(latest.metrics) !== JSON.stringify(m)))
  get('batch').hidden = active || !m.time
  get('reuse').hidden = active || !shown
  get('export').hidden = !m.time
  get('export').onclick = () => download(run.scenario + '-' + s.model + '-' + s.seed + '-results', comparisonCSV(rows))
}

function select(chosen?: Result) {
  shown = chosen
  history.value = String(chosen ? saved.indexOf(chosen) : -1)
  if (chosen) render(chosen)
}

function setBusy(value: boolean) {
  busy = value
  get('calculating').hidden = !value
  get('analysis').hidden = value
}

export function resultsPanel(options: {
  current: (stopped?:boolean, includeTraffic?:boolean) => Result
  library: (run?:Result) => void
  locked: () => boolean
  reuse: (run: Result) => void
  custom: () => CustomPolicy | undefined
  notify: (message: string) => void
}) {
  function open(chosen?: Result) {
    setBusy(false)
    active = options.locked()
    history.replaceChildren(...saved.map((run, i) => new Option((i + 1) + ' · ' + label(run), String(i))))
    if (!latest) history.prepend(new Option(t('Current run') + ' · ' + scenarios[options.current().scenario].name, '-1'))
    reference.value = ''
    select(chosen ?? latest)
    if (!shown) render(options.current())
    if (!dialog.open) dialog.showModal()
    dialog.scrollTop = 0
  }

  async function compareAll(source: Pick<Result,'scenario'|'settings'|'policy'|'traffic'>, seconds: number) {
    batch?.abort()
    const request = new AbortController()
    batch = request
    if (!dialog.open) dialog.showModal()
    setBusy(true)
    const progress = get('calculating').querySelector('progress')!
    progress.value = 0
    try {
      const runs = await runComparison(source,seconds,options.custom(),request.signal,
        value => { progress.value = value })
      if (request.signal.aborted || !dialog.open) return
      save(...runs)
      open(runs.find(r => r.policy === source.policy) ?? runs[0])
    } catch (error) {
      if (request.signal.aborted) return
      console.error(error)
      dialog.close()
      options.notify('Comparison stopped. No partial results were saved.')
    } finally {
      if (batch === request) batch = undefined
    }
  }

  dialog.addEventListener('close', () => {
    if (dialog.open) return
    batch?.abort()
    setBusy(false)
  })
  get('cancel').onclick = () => dialog.close()
  get('sequences').onclick = () => options.library()
  get('save-sequence').onclick = () => { if (shown) options.library(shown) }
  get('export-sequence').onclick = () => {
    if (!shown) return
    try { exportJSON(sequence(shown,scenarios[shown.scenario].name)) }
    catch { options.library(shown) }
  }
  history.onchange = () => {
    reference.value = ''
    select(saved[Number(history.value)])
    if (!shown) render(options.current())
  }
  get('reuse').onclick = () => {
    if (!shown || options.locked()) return
    dialog.close()
    options.reuse(shown)
  }
  get('batch').onclick = () => {
    if (shown && !options.locked()) void compareAll(shown, shown.metrics.time)
  }
  get('results').onclick = () => open(options.locked() ? undefined : saved[0])
  get('stats').onclick = () => open()
  return {
    playSequence() { dialog.close() },
    compareSequence(run:Replay) { if (!busy && !options.locked()) void compareAll(run,run.seconds) },
    clear() { latest = undefined },
    live() {
      if (dialog.open && !busy && !shown) render(options.current(false,false))
    },
    finish(run: Result) {
      latest = run
      save(run)
      open(run)
    },
    compare(seconds: number) {
      if (!busy && !options.locked()) void compareAll(options.current(), seconds)
    },
    history: () => structuredClone(saved),
  }
}
