import { availablePolicies, durationTicks, type Result } from './sim/backtest.ts'
import { flowTargets, checkedPlan, type TrafficPlan } from './sim/traffic.ts'
import { network, scenarios, type ScenarioId } from './sim/network.ts'
import { HZ } from './sim/signals.ts'
import { sliders, readPreset, type SliderKey } from './preset.ts'

export type Replay = Pick<Result,'policy'|'settings'|'customName'|'scenario'|'traffic'> & {seconds:number}
export interface Sequence extends TrafficPlan {
  schemaVersion: 1
  engineVersion: 1
  name: string
  scenarioId: ScenarioId
  ticksPerSecond: number
  settings: Result['settings']
  policy: Result['policy']
  customName: string
  durationTicks: number
  warmupTicks: number
}
export const maxFileSize = 1024 * 1024

export function sequence(run: Result, name: string): Sequence {
  return validateSequence({schemaVersion:1,engineVersion:1,name,scenarioId:run.scenario,
    ticksPerSecond:HZ,settings:run.settings,policy:run.policy,customName:run.customName,
    durationTicks:durationTicks(run.metrics.time),warmupTicks:48*HZ,
    initialDemand:run.traffic?.initialDemand ?? [],events:run.traffic?.events ?? []})
}

export function validateSequence(file: unknown): Sequence {
  const data = file as Sequence
  if (!data || data.schemaVersion !== 1 || data.engineVersion !== 1 ||
    data.ticksPerSecond !== HZ || data.warmupTicks !== 48 * HZ) throw Error('Incompatible sequence version')
  if (!Number.isInteger(data.durationTicks) || data.durationTicks < 1 || data.durationTicks > 86400 * HZ)
    throw Error('Invalid duration')
  const {scenarioId, policy, customName, name, settings} = data
  if (typeof name !== 'string' || !name.trim() || name.length > 80) throw Error('Invalid sequence name')
  if (typeof scenarioId !== 'string' || !Object.hasOwn(scenarios,scenarioId)) throw Error('Unknown scenario')
  if (!availablePolicies(scenarioId).includes(policy) || typeof customName !== 'string' || customName.length > 64 ||
    (policy !== 'custom' && customName)) throw Error('Invalid controller')
  if (!settings || typeof settings !== 'object') throw Error('Invalid settings')
  const params = new URLSearchParams()
  for (const key of Object.keys(settings)) {
    if (!Object.hasOwn(sliders,key) && !['seed','model','schedule'].includes(key)) throw Error('Unknown setting')
    const val = settings[key as keyof typeof settings]
    if (val !== undefined) params.set(key,String(val))
  }
  // Reuse the simulator's URL validator, rejecting any fallback or conversion.
  const parsed = readPreset(params,scenarioId).settings
  for (const key of [...Object.keys(sliders) as SliderKey[], 'model','seed','schedule'] as const) {
    if (parsed[key] !== settings[key]) throw Error('Invalid setting · ' + key)
  }
  const traffic = checkedPlan(data,flowTargets(network(scenarioId)),data.durationTicks)
  const clean = {schemaVersion:1,engineVersion:1,name:name.trim(),scenarioId,policy,customName,
    durationTicks:data.durationTicks,warmupTicks:48*HZ,ticksPerSecond:HZ,settings:parsed,...traffic} as const
  if (new TextEncoder().encode(JSON.stringify(clean)).length > maxFileSize) throw Error('File exceeds 1 MB')
  return clean
}

export function replay(data: Sequence): Replay {
  const {scenarioId,policy,customName,settings,durationTicks,initialDemand,events} = validateSequence(data)
  const traffic = initialDemand.length || events.length ? {initialDemand,events} : undefined
  return {scenario:scenarioId,policy,customName,settings,seconds:durationTicks/HZ,traffic}
}

export interface Stored {id:string, data:Sequence}
const storeName = 'sequences'

async function transact<T>(mode: IDBTransactionMode, run: (store:IDBObjectStore) => IDBRequest<T>) {
  const db = await new Promise<IDBDatabase>((resolve,reject) => {
    const open = indexedDB.open('smart-traffic.library',1)
    open.onupgradeneeded = () => {
      const store = open.result.createObjectStore(storeName,{keyPath:'id'})
      store.createIndex('name','data.name',{unique:true})
    }
    open.onsuccess = () => resolve(open.result)
    open.onerror = () => reject(open.error)
  })
  try {
    return await new Promise<T>((resolve,reject) => {
      const tx = db.transaction(storeName,mode)
      const request = run(tx.objectStore(storeName))
      tx.oncomplete = () => resolve(request.result)
      tx.onabort = () => reject(tx.error)
    })
  } finally { db.close() }
}

export const library = {
  all: () => transact<Stored[]>('readonly', store => store.getAll()),
  put: (data:Sequence,id = crypto.getRandomValues(new Uint32Array(4)).join('-')) =>
    transact('readwrite',store => store.put({id,data:validateSequence(data)})),
  remove: (id:string) => transact('readwrite',store => store.delete(id)),
}
