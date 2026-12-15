export function randomStream(seed: number) {
  let value = seed | 0
  return () => {
    value = (Math.imul(1664525, value) + 1013904223) | 0
    return (value >>> 0) / 4294967296
  }
}
