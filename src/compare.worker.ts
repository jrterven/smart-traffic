import { compare, type Policy, type Result } from './sim/backtest.ts'

export type Trial = Pick<Result,'scenario' | 'settings' | 'traffic'> & {seconds: number, policies: Policy[]}
export type Update = {progress: number} | {runs: Result[]}

// One worker per comparison. Closing the results dialog terminates it even
// during a mesh projection, without committing any partial history.
self.onmessage = ({data}: MessageEvent<Trial>) => {
  const {scenario, settings, seconds, policies} = data
  const job = compare(scenario,settings,seconds,undefined,policies,data.traffic)
  let last = -Infinity
  for (;;) {
    const step = job.next()
    if (step.done) {
      self.postMessage({runs:step.value} satisfies Update)
      return
    }
    const now = performance.now()
    if (now - last >= 50) {
      self.postMessage({progress:step.value} satisfies Update)
      last = now
    }
  }
}
