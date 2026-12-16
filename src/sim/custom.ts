import type { Controller } from './signals.ts'

// Edit this function and select "Custom controller" in the simulator.
// Include vehicles held by a turn arrow or the red on the opposite approach.
export const custom: Controller = ({ served, waiting, axis, elapsed }) => {
  const switchNow = waiting.queued > served.queued + 2 || (elapsed >= 20 && waiting.approaching > 0)
  return switchNow ? 'next' : axis
}
