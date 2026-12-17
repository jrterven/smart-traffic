import { ArrowUp, ChevronDown, ChevronUp, CornerUpLeft, CornerUpRight, createElement } from 'lucide'
import type { ScenarioId } from './sim/network.ts'
import type { SiteId } from './sim/queretaro.ts'
import { usesGreenLimit, type Policy } from './sim/backtest.ts'
import { ALL_RED, greenTime } from './sim/signals.ts'
import { scheduledPhases } from './sim/phases.ts'
import type { JunctionState, Lamp } from './sim/signals.ts'
import type { TrafficSimulation } from './sim/simulation.ts'
import { approachLabel } from './labels.ts'
import { t } from './locale.ts'

const notes: Partial<Record<SiteId, string>> = {
  'cerro-blanco-fray-luis': 'Field observation · 17 s green and 3 s yellow. The default plan uses these times for each approach, including turns. The order is provisional.',
  'constituyentes-pasteur': 'Historical reference · The four vehicle phases follow the 2008 UAQ study.',
  'constituyentes-corregidora': 'Estimated plan · A mapped left turn from the west has its own interval.',
  'constituyentes-20-noviembre': 'Historical reference · The side approaches alternate as in the 2008 UAQ study. Left turns from Constituyentes are excluded under mapped restrictions.',
  'constituyentes-plateros': 'Historical reference · The side street has two turn phases from the 2008 UAQ study. The mapped restrictions exclude left turns from Constituyentes.',
  'zaragoza-corregidora': 'Estimated plan · Corregidora carries northbound traffic only.',
  'zaragoza-pasteur': 'Estimated plan · Vehicles from the south must turn. Traffic from the northwest continues straight.',
  'ejercito-acordada': 'Estimated plan · The side street ends at a T. Only the right turn is modeled from that approach.',
}
const get = (id: string) => document.getElementById(id)!
const dialog = get('plan-dialog') as HTMLDialogElement
const status = get('phase-status')
const phases = get('phase-list')
const arrows = {Left: CornerUpLeft, Through: ArrowUp, Right: CornerUpRight}
const colors = {green: '#5aeaac', yellow: '#ffc34e', red: '#ff6963'}

function arrow(side: keyof typeof arrows, lamp?: Lamp) {
  const label = t(side) + (lamp ? ' · ' + t(lamp) : '')
  const svg = createElement(arrows[side], {role: 'img', 'aria-label': label})
  if (lamp) svg.style.color = colors[lamp]
  return svg
}

export function setSitePanel(id: ScenarioId, city: boolean) {
  for (const name of ['avenue-info', 'cross-info']) get(name).hidden = city
  for (const name of ['phase-status','signal-plan','show-plan','approach-list']) get(name).hidden = !city
  if (city) get('plan-source').textContent = t(notes[id as SiteId] ??
    'Estimated plan · Two alternating streets. There is no confirmed sequence for this site.')
}

function editPhases(adaptive: boolean) {
  phases.classList.add('editing')
  get('plan-timing').textContent = t(adaptive
    ? 'Set change thresholds before flashing (5–180 s). Closing discards edits.'
    : 'Reorder phases and set green intervals in seconds (5–180). Closing discards edits.')
  get('edit-phases').hidden = true
  get('save-phases').hidden = false
  function numberRows() {
    Array.from(phases.children).forEach((li, i) => {
      li.querySelector('b')!.textContent = String(i + 1)
      const [up, down] = li.querySelectorAll('button')
      up.disabled = !i
      down.disabled = i === phases.children.length - 1
    })
  }
  for (const li of phases.querySelectorAll('li')) {
    li.classList.remove('current')
    const label = li.querySelector('span')!.innerText.replace(/\n/g, ' ')
    const seconds = document.createElement('input')
    seconds.type = 'number'
    seconds.min = '5'
    seconds.max = '180'
    seconds.required = true
    seconds.value = li.dataset.seconds!
    seconds.setAttribute('aria-label', label + ' · ' + t(adaptive ? 'Change threshold' : 'Green') + ' (s)')
    li.append(seconds, 's')
    for (const up of [true, false]) {
      const move = document.createElement('button')
      move.setAttribute('aria-label', t(up ? 'Move up' : 'Move down') + ' · ' + label)
      move.append(createElement(up ? ChevronUp : ChevronDown))
      move.onclick = () => {
        if (up) li.previousElementSibling?.before(li)
        else li.nextElementSibling?.after(li)
        numberRows()
        move.focus()
      }
      li.append(move)
    }
  }
  numberRows()
}

export function showPlan(sim: TrafficSimulation, policy: Policy, locked: boolean, apply: (code?: string) => void) {
  const {scenario, approaches} = sim.network
  const code = sim.settings.schedule
  const custom = code ? scheduledPhases(code, sim.network.plan) : undefined
  const plan = custom?.phases ?? sim.network.plan
  const site = scenario.site!
  get('plan-site').textContent = scenario.name + (custom ? ' · ' + t('Custom plan') : '')
  const timed = policy === 'fixed' || usesGreenLimit(policy)
  get('plan-actions').hidden = locked || !timed
  get('default-phases').hidden = !custom
  get('edit-phases').hidden = false
  get('save-phases').hidden = true
  get('edit-phases').onclick = () => editPhases(usesGreenLimit(policy))
  get('default-phases').onclick = () => { dialog.close(); apply() }
  get('save-phases').onclick = () => {
    const rows = []
    for (const li of phases.querySelectorAll('li')) {
      const input = li.querySelector('input')!
      if (!input.reportValidity()) return
      rows.push(li.dataset.id + '-' + input.valueAsNumber)
    }
    dialog.close()
    apply(rows.join('_'))
  }
  phases.classList.remove('editing')
  phases.replaceChildren(...plan.map((phase, i) => {
    const {axis, dir, left} = phase
    const a = approaches.find(a => a.axis === axis && (!dir || a.dir === dir))!
    const li = document.createElement('li')
    li.dataset.id = String(custom?.order[i] ?? i + 1)
    li.dataset.seconds = String(greenTime(phase, sim.settings))
    const index = document.createElement('b')
    index.textContent = String(i + 1)
    const label = document.createElement('span')
    label.textContent = site[axis].name
    const from = document.createElement('small')
    from.textContent = dir ? t('From') + ' ' + t(a.from) : t('Both directions')
    label.append(from)
    const moves = document.createElement('span')
    if (left) moves.append(arrow('Left'))
    if (a.through) moves.append(arrow('Through'))
    if (a.right) moves.append(arrow('Right'))
    const duration = document.createElement('strong')
    duration.textContent = timed ? li.dataset.seconds + ' s' : t('Adaptive')
    li.append(index, label, moves, duration)
    return li
  }))
  get('plan-timing').textContent = (timed ? t(policy === 'fixed' ? 'Green time per phase.' : 'With demand on red, these thresholds trigger a change request before flashing.') + ' ' : '') +
    t('Flashing green') + ' ' + sim.settings.flashingGreen + ' s · ' +
    t('Yellow light') + ' ' + sim.settings.yellow + ' s · ' + t('All red until clear') + ' (≥ ' + ALL_RED + ' s)'
  dialog.showModal()
  updateSitePanel(sim, !get('inspect').hidden)
}

function approachRow(a: JunctionState['approaches'][number], name: string) {
  const row = document.createElement('div')
  const lights = document.createElement('span')
  if (a.leftLamp) lights.append(arrow('Left', a.leftLamp))
  if (a.through) lights.append(arrow('Through', a.lamp))
  if (a.right) lights.append(arrow('Right', a.lamp))
  const queued = document.createElement('b')
  queued.textContent = a.queued + ' ' + t('queued')
  row.append(lights, approachLabel(name, a.from), queued)
  return row
}

export function updateSitePanel(sim: TrafficSimulation, expanded: boolean) {
  const site = sim.network.scenario.site!
  const {stage, phaseIndex, phases: plan, approaches, elapsed, flashingRemaining} = sim.observe()[0]
  const {axis, dir} = plan[phaseIndex]
  const from = approaches.find(a => a.axis === axis && a.dir === dir)?.from
  const street = site[axis].name
  const name = from ? approachLabel(street, from) : street + ' · ' + t('Both directions').toLowerCase()
  const color = colors[stage === 'clearance' ? 'red' : stage]
  const phase = t('Phase') + ' ' + (phaseIndex + 1) + '/' + plan.length
  status.hidden = expanded
  status.setAttribute('aria-expanded', String(expanded))
  status.style.setProperty('--lamp', color)
  status.querySelector('b')!.textContent = phase
  const label = flashingRemaining ? t('Flashing green') : stage === 'clearance' ? t('All red') : t(stage)
  status.querySelector('span')!.textContent = flashingRemaining || stage === 'clearance' ? label : name
  if (expanded) {
    get('approach-list').replaceChildren(...approaches.map(a => approachRow(a, site[a.axis].name)))
    get('phase').textContent = [phase, label, elapsed.toFixed(1) + ' s'].join(' · ')
  }
  if (dialog.open && !phases.classList.contains('editing')) {
    phases.style.setProperty('--lamp', color)
    Array.from(phases.children).forEach((li, i) => li.classList.toggle('current', i === phaseIndex))
  }
}
