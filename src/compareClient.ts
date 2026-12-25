import { availablePolicies, compare, sameDemand, type CustomPolicy, type Result } from './sim/backtest.ts'
import type { Trial, Update } from './compare.worker.ts'

type Report = (progress: number) => void

async function runWorker(trial: Trial, signal: AbortSignal, report: Report) {
  signal.throwIfAborted()
  const worker = new Worker(new URL('./compare.worker.ts', import.meta.url), {type:'module'})
  let cancel: (() => void) | undefined
  try {
    return await new Promise<Result[]>((resolve,reject) => {
      worker.onmessage = ({data}: MessageEvent<Update>) => {
        if ('progress' in data) report(data.progress)
        else resolve(data.runs)
      }
      worker.onerror = worker.onmessageerror = reject
      cancel = () => reject(signal.reason)
      signal.addEventListener('abort',cancel,{once:true})
      worker.postMessage(trial)
    })
  } finally {
    if (cancel) signal.removeEventListener('abort',cancel)
    worker.terminate()
  }
}

export async function runComparison(source: Pick<Result,'scenario'|'traffic'|'settings'>, seconds: number, registered: CustomPolicy | undefined,
    signal: AbortSignal, report: Report) {
  const {scenario, settings, traffic} = source
  const all = availablePolicies(scenario)
  const policies = all.filter(p => !registered || p !== 'custom')
  const runs = await runWorker({scenario,settings,seconds,policies,traffic},signal,
    progress => report(progress * policies.length / all.length))
  if (!registered) return runs

  // Registered functions can close over page state and cannot be cloned into
  // a worker. Only this one policy runs cooperatively on the page.
  const job = compare(scenario,settings,seconds,registered,['custom'],traffic)
  for (;;) {
    await new Promise(done => setTimeout(done,0))
    signal.throwIfAborted()
    const step = job.next()
    if (step.done) {
      const custom = step.value[0]
      if (!sameDemand(runs[0],custom)) throw new Error('Inconsistent custom demand')
      return [...runs,custom]
    }
    report((policies.length + step.value) / all.length)
  }
}
