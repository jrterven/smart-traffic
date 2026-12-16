import { models, vehiclePose } from '../sim/simulation.ts'
import type { Kind, Vehicle } from '../sim/simulation.ts'
import { box, glow, surface } from './terrain.ts'
import type { Context } from './terrain.ts'

const colors = ['#f4f4ef', '#edece7', '#f9f8ee', '#c1c6c8', '#a9b3b9', '#646d78',
  '#282d31', '#383d45', '#195585', '#207ada', '#ca3229', '#a92627', '#ed961f', '#3b6b69']
const sprites = new Map<string, HTMLCanvasElement>()

function material(c: Context, y: number, h: number, colors: string[]) {
  const gradient = c.createLinearGradient(0, y, 0, y + h)
  colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color))
  return gradient
}

function paintBody(c: Context, color: string, x: number, y: number, w: number, h: number, r: number) {
  box(c, x, y, w, h, r, color)
  c.fillStyle = material(c, y, h, ['#070814af', '#ffffff6c', '#ffffff15', '#ffffff04', '#13171909', '#18182540', '#050609bc'])
  c.fill()
}

export function paintColor(kind: Kind, paint: number) {
  const palette = kind === 'bus' ? ['#ffb022', '#e3e3de', '#74bece'] :
    kind === 'van' || kind === 'truck' ? ['#faf8ef', '#c7ccd0', '#faf9f7', '#b4b7ba'] : colors
  return palette[Math.floor(paint * palette.length)]
}

function sprite(kind: Kind, paint: number) {
  const color = paintColor(kind, paint)
  const key = kind + color
  if (sprites.has(key)) return sprites.get(key)!
  const { length: w, width: h } = models[kind]
  const c = surface((w + 1) * 26, (h + 1) * 26)
  c.scale(26, 26)
  c.translate(0.5, 0.5)
  const truck = kind === 'truck', bus = kind === 'bus', van = kind === 'van'
  const r = truck || bus ? 0.23 : 0.48
  const glass = material(c, 0, h, ['#090f15', '#19242e', '#384555', '#0d121a', '#050912'])
  for (const side of [-1, 1]) {
    const y = side < 0 ? -0.035 : h - 0.145
    for (const x of [0.55, w - 1.14]) box(c, x, y, 0.62, 0.2, 0.08, '#0d1013')
    box(c, w - (bus || truck ? 0.3 : 1.56), side < 0 ? -0.16 : h - 0.07, 0.16, 0.23, 0.06, '#22252a')
  }
  box(c, -0.03, -0.02, w + 0.06, h + 0.04, r, '#161819')
  paintBody(c, color, 0, 0, w, h, r)
  if (truck) {
    paintBody(c, paint > 0.5 ? '#c93b33' : '#d3d8db', w - 2.04, 0, 2.04, h, 0.21)
    box(c, w - 0.56, 0.11, 0.42, h - 0.22, 0.16, '#15212c')
    box(c, w - 2.15, 0, 0.2, h, 0.03, '#24262a')
    box(c, 0.16, 0.14, w - 2.43, h - 0.28, 0.04, '#f8f7ef77')
    for (let x = 0.32; x < w - 2.38; x += 0.34) box(c, x, 0.18, 0.04, h - 0.36, 0, '#25282b30')
  } else if (bus) {
    box(c, w - 0.53, 0.05, 0.48, h - 0.1, 0.17, '#151e28')
    box(c, 0.42, 0.24, w - 1.22, h - 0.48, 0.14, '#fffcf0d5')
    for (const x of [1, 4.2, 7.7]) {
      box(c, x, 0.64, 1.5, 1.27, 0.13, '#8d9395')
      box(c, x + 0.05, 0.69, 1.4, 1.12, 0.1, '#d1d0c9')
      for (let j = 0; j < 6; j++) box(c, x + 0.18 + 0.21 * j, 0.91, 0.09, 0.69, 0, '#515860')
    }
  } else {
    const tail = kind === 'car' ? 0.53 : 0.18
    const glassEnd = w - (van ? 0.54 : 0.98)
    const roofEnd = glassEnd - (van ? 0.72 : 0.91)
    const roofStart = tail + (van ? 0 : kind === 'car' ? 0.68 : 0.5)
    box(c, tail, 0.105, glassEnd - tail, h - 0.21, 0.36, '#05080c')
    c.fillStyle = glass
    c.fill()
    c.beginPath()
    c.moveTo(roofEnd - 0.06, 0.31)
    c.lineTo(glassEnd - 0.2, 0.15)
    c.lineTo(glassEnd - 0.46, h - 0.22)
    c.lineTo(roofEnd, h - 0.32)
    c.fillStyle = '#9db4ce25'
    c.fill()
    for (const y of [0.11, h - 0.24]) {
      box(c, roofEnd - 0.84, y, 0.085, 0.13, 0.03, color)
      box(c, roofEnd - 0.02, y, 0.12, 0.14, 0.02, color)
      box(c, glassEnd + 0.04, y + 0.05, w - glassEnd - 0.39, 0.055, 0.02, '#fff6')
    }
    paintBody(c, color, roofStart, 0.22, roofEnd - roofStart, h - 0.44, 0.21)
    if (kind === 'suv') {
      box(c, roofEnd - 1.28, 0.33, 1.13, h - 0.66, 0.1, '#28323c')
      for (const y of [0.18, h - 0.25]) box(c, 0.69, y, 1.9, 0.069, 0.02, '#c3c6c7')
    }
    box(c, w - 0.16, h / 2 - 0.43, 0.13, 0.86, 0.05, '#202124')
  }
  for (const y of [0.19, h - 0.61]) {
    box(c, 0, y, 0.18, 0.42, 0.08, '#ae1715')
    box(c, w - 0.19, y, 0.18, 0.42, 0.08, '#fffceb')
  }
  sprites.set(key, c.canvas)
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
  c.drawImage(beam, v.length / 2 - 0.1, -3, 4.5 + Math.min(10, v.speed), 6)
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
  const { width: h, length: w } = models[v.kind]
  const {x, y, angle} = vehiclePose(v, fraction)
  c.save()
  c.translate(x + 0.39, y + 0.43)
  c.rotate(angle)
  box(c, -w / 2 - 0.09, -h / 2 - 0.1, w + 0.24, h + 0.22, 0.49, '#0707096c')
  c.restore()
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  if (dark) c.globalAlpha = 0.88
  c.drawImage(sprite(v.kind, v.paint), -(w + 1) / 2, -(h + 1) / 2, w + 1, h + 1)
  c.globalAlpha = 1
  if (dark || v.braking) {
    for (const y of [0.33 - h / 2, h / 2 - 0.33]) {
      glow(c, -w / 2, y, v.braking ? 0.92 : 0.49, '#ff1500', v.braking ? 0.82 : 0.45)
      box(c, -w / 2 - 0.05, y - 0.25, 0.24, 0.5, 0.07, v.braking ? '#ff4a30' : '#df2620')
      if (dark) glow(c, w / 2, y, 0.71, '#fffee7', 1)
    }
  }
  const side = turnIndicator(v, blink)
  if (side) {
    for (const k of [-1, 1]) glow(c, k * (w / 2 - 0.15), side * (h / 2 - 0.15), 0.66, '#ffb60a', 1)
  }
  c.restore()
}
