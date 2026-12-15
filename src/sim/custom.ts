import type { Controller } from './signals.ts'

// Edit this function and select "Custom controller" in the simulator.
// Each junction requests its next green independently, once per simulation tick.
export const custom: Controller = ({ avenue, cross, axis, elapsed }) => {
  const current = axis === 'avenue' ? avenue : cross
  const other = axis === 'avenue' ? cross : avenue
  const switchNow = other.queued > current.queued + 2 || (elapsed >= 20 && other.approaching > 0)
  if (!switchNow) return axis
  return axis === 'avenue' ? 'cross' : 'avenue'
}
