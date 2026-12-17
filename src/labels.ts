import type { Policy, Result } from './sim/backtest.ts'
import type { TrafficModel } from './sim/demand.ts'
import { t } from './locale.ts'

export const policies = {
  fixed: ['Fixed time', 'Preset green times for each street'],
  camera: ['Camera counts', 'End an empty green when another approach has a stopped vehicle'],
  actuated: ['Vehicle actuated', 'Switch based on approaching vehicles'],
  wait: ['Wait priority', 'Prioritize accumulated wait and request a change after 35 s with competing demand'],
  wave: ['Green wave', 'Offset signals for eastbound traffic'],
  custom: ['Custom controller', 'Run your own signal policy'],
} satisfies Record<Policy, [string, string]>

export const profiles = {
  urban: ['Mixed urban', 'Variable gaps with a minimum separation'],
  regular: ['Uniform', 'Even gaps with a seeded start for each lane'],
  poisson: ['Poisson', 'Independent arrivals with exponential gaps'],
  platoons: ['Platoons', '15-second waves every minute, offset by road'],
  rush: ['Rush hour', 'Main road demand rises and falls every 5 minutes'],
  event: ['Event traffic', 'Side street demand triples from 30 to 90 s every 3 minutes'],
} satisfies Record<TrafficModel, [string, string]>

export function roadLabel(name: string) {
  return name.replace(/^Cross street J/, t('Cross street') + ' J')
}

export function approachLabel(name: string, from: string) {
  return name + ' · ' + t('From').toLowerCase() + ' ' + t(from)
}

export function policyLabel(run: Result) {
  return run.policy === 'custom' ? run.customName || t('Queue example') : t(policies[run.policy][0])
}

export function clock(time: number, precise = false) {
  const seconds = [Math.floor(time / 3600), Math.floor(time / 60) % 60, Math.floor(time) % 60]
    .map(value => String(value).padStart(2, '0')).join(':')
  return precise && !Number.isInteger(time) ? seconds + time.toFixed(2).slice(-3) : seconds
}
