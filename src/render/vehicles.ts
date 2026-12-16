import { vehiclePose } from '../sim/simulation.ts'
import type { Vehicle } from '../sim/simulation.ts'
import { box, glow, surface } from './terrain.ts'
import type { Context } from './terrain.ts'
import { appearance } from './fleet/catalog.ts'
import { renderFleet } from './fleet/renderer.ts'

const sprites = new Map<string, HTMLCanvasElement>()

// Bake an orthographic view of the same mesh used in the camera feeds.
// The cache is bounded even when a long trial sees every paint combination.
function sprite(car: ReturnType<typeof appearance>) {
  const key = car.model.name + car.color
  const cached = sprites.get(key)
  if (cached) return cached
  if (sprites.size >= 384) sprites.delete(sprites.keys().next().value!)
  const {length,width} = car.model
  const c = surface((length + 1)*34,(width + 1)*34)
  renderFleet(c,[{...car,x:0,y:0,angle:0,roll:0,braking:false,indicator:0}],'day')
  sprites.set(key,c.canvas)
  return c.canvas
}

// Bake two overlapping beams with a soft falloff. Draw the light pass before
// the bodies, so a following vehicle cannot illuminate the roof ahead of it.
function beams() {
  const c = surface(200, 120)
  const pixels = c.createImageData(200, 120)
  for (let i = 0; i < pixels.data.length; i += 4) {
    const x = (i / 4 % 200) / 200
    const y = Math.abs(Math.floor(i / 800) - 60) / 20
    const edge = (y - 0.58 - x * 0.52) / (0.24 + 1.75 * x)
    const alpha = Math.exp(-edge * edge) * (1 - x) ** 1.65
    pixels.data.set([255, 245, 223, alpha * 108], i)
  }
  c.putImageData(pixels, 0, 0)
  return c.canvas
}
const beam = beams()

export function drawHeadlights(c: Context, v: Vehicle, fraction: number) {
  const {x, y, angle} = vehiclePose(v, fraction)
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  c.drawImage(beam, appearance(v).model.length / 2 - 0.1, -3, 4.5 + Math.min(10, v.speed), 6)
  c.restore()
}

export function turnIndicator(v: Vehicle, blink: boolean) {
  const stop = v.lane.stops[v.next]
  if (blink && (v.turn || v.clearing || (v.next === v.turnAt && stop && stop.at - v.position < 20))) {
    return (v.intent ?? v.clearing?.turn)?.side === 'left' ? -1 : 1
  }
  return 0
}

export function drawVehicle(c: Context, v: Vehicle, fraction: number, dark: boolean, blink: boolean) {
  const car = appearance(v)
  const { width: h, length: w } = car.model
  const {x, y, angle} = vehiclePose(v, fraction)
  c.save()
  c.translate(x + 0.39, y + 0.43)
  c.rotate(angle)
  box(c, -w / 2, -h / 2, w, h, 0.49, '#0707096c')
  c.restore()
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  box(c, -w / 2, -h / 2, w, h, 0.48, '#08090bca')
  if (dark) c.globalAlpha = 0.88
  c.drawImage(sprite(car), -(w + 1) / 2, -(h + 1) / 2, w + 1, h + 1)
  c.globalAlpha = 1
  if (dark || v.braking) {
    for (const y of [0.33 - h / 2, h / 2 - 0.33]) {
      glow(c, -w / 2, y, v.braking ? 0.92 : 0.49, '#ff1500', v.braking ? 0.82 : 0.45)
      box(c, -w / 2 + 0.04, y - 0.19, 0.14, 0.38, 0.07, v.braking ? '#ff4a30' : '#df2620')
      if (dark) glow(c, w / 2, y, 0.71, '#fffee7', 1)
    }
  }
  const side = turnIndicator(v, blink)
  if (side) {
    for (const k of [-1, 1]) glow(c, k * (w / 2 - 0.15), side * (h / 2 - 0.15), 0.66, '#ffb60a', 1)
  }
  c.restore()
}
