import type { Result } from './backtest.ts'
import type { JunctionState } from './signals.ts'

// Keep string cells safe to open in spreadsheet programs, including custom names.
function cell(value: string | number) {
  if (typeof value === 'number') return String(value)
  const text = /^[\s]*[=+@-]/.test(value) ? "'" + value : value
  return /[",\r\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text
}

function fields(run: Result, states?: JunctionState[]) {
  const { metrics: m, settings: s } = run
  const data: Record<string, string | number> = {
    seconds: m.time, scenario: run.scenario, controller: run.policy, custom_name: run.customName,
    seed: s.seed, model: s.model, density: s.density, speed_limit_kmh: s.speedLimit,
    side_pct: s.sideDemand, heavy_pct: s.heavy, turn_pct: s.turns, left_turn_pct: s.leftTurns ?? '',
    turn_green_s: s.turnGreen ?? '', phase_schedule: s.schedule ?? '', variation_pct: s.variation,
    headway_s: s.headway, avenue_s: s.avenueGreen, cross_s: s.crossGreen, yellow_s: s.yellow,
    flashing_green_s: s.flashingGreen ?? 0,
    active: m.active, stopped: m.stopped, mean_speed_kmh: m.meanSpeed.toFixed(3),
    mean_wait_s: m.meanWait.toFixed(3), completed: m.completed, admitted: m.admitted,
    blocked: m.blocked, stopped_vehicle_s: m.stoppedSeconds, offered: m.offered,
    demand_id: m.demandId, unique_vehicles_passed: m.passed, stop_line_crossings: m.crossings,
  }
  for (const [index, road] of m.byRoad.entries()) {
    const prefix = 'road' + (index + 1)
    data[prefix + '_name'] = road.name
    data[prefix + '_vehicles'] = road.vehicles
    data[prefix + '_crossings'] = road.crossings
  }
  for (const { id, avenue, cross } of m.byJunction) {
    const prefix = 'j' + (id + 1)
    data[prefix + '_avenue'] = avenue
    data[prefix + '_cross'] = cross
    if (states) {
      const state = states[id]
      data[prefix + '_queue'] = state.avenue.queued + state.cross.queued
      data[prefix + '_phase'] = state.phaseIndex + 1
      data[prefix + '_stage'] = state.stage
      data[prefix + '_flashing_remaining_s'] = state.flashingRemaining
    }
  }
  for (const a of m.byApproach ?? []) {
    const key = a.axis + '_from_' + a.from.toLowerCase()
    data[key + '_left'] = a.left
    data[key + '_through'] = a.through
    data[key + '_right'] = a.right
    const state = states?.[0].approaches.find(d => d.axis === a.axis && d.dir === a.dir)
    if (state) {
      data[key + '_lamp'] = state.lamp
      data[key + '_left_lamp'] = state.leftLamp ?? ''
    }
  }
  return data
}

export function csvRow(run: Result, states?: JunctionState[]) {
  const data = fields(run, states)
  return { header: Object.keys(data).join(','), line: Object.values(data).map(cell).join(',') }
}

export function comparisonCSV(runs: Result[]) {
  // A city-wide batch spans different bearings and three- and four-arm sites.
  // Leave absent approaches blank so a measured zero remains distinguishable.
  const rows = runs.map(run => fields(run))
  const columns = [...new Set(rows.flatMap(row => Object.keys(row)))]
  return [columns.join(','), ...rows.map(row => columns.map(c => cell(row[c] ?? '')).join(','))].join('\r\n')
}
