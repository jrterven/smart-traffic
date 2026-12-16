import { AVENUE_END, CROSS_END } from '../sim/network.ts'
import { vehiclePose } from '../sim/simulation.ts'
import type { Axis, Direction, Junction } from '../sim/network.ts'
import type { TrafficSimulation } from '../sim/simulation.ts'
import { light } from '../sim/signals.ts'
import type { Lamp } from '../sim/signals.ts'
import { drawHeadlights, drawVehicle } from './vehicles.ts'
import { box, glow, terrain } from './terrain.ts'
import type { Lighting, Context, Images } from './terrain.ts'
import { siteTerrain } from './site.ts'
import { groundAt, H, W } from './cameras.ts'
import type { Camera } from './cameras.ts'

export async function loadImages(): Promise<Images> {
  async function load(file: string) {
    const image = new Image()
    image.src = './terrain/' + file + '.webp'
    await image.decode()
    return image
  }
  const [blocks, trees, neighborhood] = await Promise.all([load('blocks'), load('trees'), load('neighborhood')])
  return {blocks, trees, neighborhood}
}

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max))
const colors = { green: '#10ff91', yellow: '#ffbf13', red: '#ff3029' }
const lenses = ['red', 'yellow', 'green'] as const

// Draw in the driver's frame (+x is forward). The arrow points toward
// the receiving side of the junction even when the approach is diagonal.
function turnHead(c: Context, x: number, state: Lamp, size: number, side: 'left' | 'right') {
  c.save()
  c.scale(size, size)
  c.translate(x, 0)
  const color = colors[state]
  glow(c, 0, 0, 18, color, 0.35)
  box(c, -10.5, -10, 21, 21.5, 5.8, '#060609bf')
  box(c, -10, -10, 20, 20, 5.5, '#747d84')
  box(c, -9.25, -9.25, 18.5, 18.5, 5, '#080c10')
  glow(c, 0, 0, 10, color, 0.28)
  if (side === 'right') c.scale(1, -1)
  c.beginPath()
  c.moveTo(-5.8, 4.5)
  c.lineTo(-1, 4.5)
  c.quadraticCurveTo(2, 4.5, 2, 1.5)
  c.lineTo(2, -5.6)
  c.moveTo(-2.1, -1.5)
  c.lineTo(2, -5.6)
  c.lineTo(6.1, -1.5)
  c.strokeStyle = color
  c.lineWidth = 2.7
  c.lineCap = c.lineJoin = 'round'
  c.stroke()
  c.restore()
}

function signalHead(c: Context, x: number, y: number, state: keyof typeof colors,
  size: number, vertical: boolean) {
  c.save()
  c.translate(x, y)
  if (vertical) c.rotate(Math.PI / 2)
  c.scale(size, size)
  const lit = (lenses.indexOf(state) - 1) * 11.7
  glow(c, lit, 0, 26, colors[state], 0.36)
  box(c, -20, -7, 41, 18, 5.6, '#06060966')
  box(c, -20, -8.5, 40, 17, 5.2, '#030509')
  box(c, -19.4, -8, 38.8, 16, 4.7, '#5b6164')
  box(c, -18.7, -7.25, 37.4, 14.5, 4.1, '#0b0d11')
  for (const [i, lens] of lenses.entries()) {
    const k = (i - 1) * 11.7
    box(c, k - 5, -5, 10, 10, 5, '#030507')
    if (state === lens) {
      glow(c, k, 0, 12, colors[state], 0.96)
      box(c, k - 4.48, -4.48, 8.96, 8.96, 5, colors[state])
      box(c, k - 2.82, -3.41, 5.64, 3.81, 3, '#ffffff50')
    } else {
      box(c, k - 4.12, -4.12, 8.24, 8.24, 4.2, '#2a3034')
      box(c, k - 2.71, -3.14, 5.42, 1.6, 1, '#ffffff13')
    }
  }
  c.restore()
}

export class View {
  canvas: HTMLCanvasElement
  sim: TrafficSimulation
  images: Images
  photo?: HTMLImageElement
  private c: Context
  private base!: HTMLCanvasElement
  mode: Lighting = 'day'
  cameras: Camera[] = []
  private heads: {x: number, y: number, radius: number, junction: number, axis: Axis, dir: Direction}[] = []
  openCamera?: (junction: number, axis: Axis, dir: Direction) => void
  private ratio = 1
  private rotation = false
  private w = 0
  private h = 0
  private fit = 1
  private scale = 1
  private x = 0
  private y = 0
  private hover = -1
  private pointers = new Map<number, {x: number, y: number}>()
  private dragged = false
  private dragLength = 0
  selected = -1
  layers = { signals: true, names: false, queues: false }
  select: (n: number) => void = () => {}
  changed: (scale: number, rotate: boolean) => void = () => {}

  constructor(canvas: HTMLCanvasElement, sim: TrafficSimulation, images: Images, photo?: HTMLImageElement) {
    this.canvas = canvas
    this.c = canvas.getContext('2d', {alpha: false})!
    this.sim = sim
    this.images = images
    this.photo = photo
    this.resize()
    this.setLighting('day')
    this.listen()
    new ResizeObserver(() => this.resize()).observe(canvas)
  }

  setLighting(mode: Lighting) {
    this.mode = mode
    const density = innerWidth < 720 ? 7 : 11
    this.base = this.photo
      ? siteTerrain(this.sim.network, this.photo, this.images, mode, density + 3)
      : terrain(this.sim.network, this.images, mode, density)
  }

  change(sim: TrafficSimulation, photo?: HTMLImageElement) {
    this.sim = sim
    this.photo = photo
    this.hover = -1
    this.select(-1)
    this.resize()
    this.setLighting(this.mode)
    this.home()
  }

  private resize() {
    const zoom = this.scale / this.fit
    this.ratio = Math.min(devicePixelRatio || 1, 2)
    this.w = this.canvas.clientWidth
    this.h = this.canvas.clientHeight
    if (this.w === 0 || this.h === 0) return
    this.canvas.width = this.w * this.ratio
    this.canvas.height = this.h * this.ratio
    const bounds = this.sim.network.scenario.site?.bounds
    this.rotation = !bounds && this.w < this.h * 0.86
    const length = this.rotation ? this.h : this.w
    const breadth = this.rotation ? this.w : this.h
    this.fit = bounds
      ? (this.w < this.h ? 1 : 1.12) * Math.max(this.w / (bounds[0] + bounds[1]), this.h / (bounds[2] + bounds[3]))
      : Math.max(length / (4 * this.sim.network.scenario.spacing + (this.rotation ? 28 : 0)), breadth / (CROSS_END * 2))
    this.scale = zoom * this.fit
    this.constrain()
  }

  private constrain() {
    const w = this.rotation ? this.h : this.w
    const h = this.rotation ? this.w : this.h
    const [left, right, top, bottom] = this.bounds
    this.scale = clamp(this.scale, Math.max(w / (left + right), h / (top + bottom)), this.fit * 5)
    const dx = w / (2 * this.scale), dy = h / (2 * this.scale)
    this.x = clamp(this.x, -left + dx, right - dx)
    this.y = clamp(this.y, -top + dy, bottom - dy)
    this.changed(this.scale, this.rotation)
  }

  private get bounds() {
    return this.sim.network.scenario.site?.bounds ?? [AVENUE_END, AVENUE_END, CROSS_END, CROSS_END]
  }

  home() {
    this.scale = this.fit
    this.x = this.y = 0
    this.constrain()
  }

  centerJunction(id: number) {
    this.x = this.sim.network.junctions[id].x
    this.y = 0
    this.constrain()
  }

  private local(x: number, y: number) {
    const dx = (x - this.w / 2) / this.scale, dy = (y - this.h / 2) / this.scale
    return this.rotation ? { x: this.x + dy, y: this.y - dx } : { x: this.x + dx, y: this.y + dy }
  }

  zoom(factor: number, x = this.w / 2, y = this.h / 2) {
    const before = this.local(x, y)
    this.scale *= factor
    this.constrain()
    const after = this.local(x, y)
    this.x += before.x - after.x
    this.y += before.y - after.y
    this.constrain()
  }

  private pick(x: number, y: number) {
    const p = this.local(x, y)
    const net = this.sim.network
    if (net.paths) return Math.hypot(p.x,p.y) <= Math.max(net.halfCross, net.halfMain) * 1.7 + 9 ? 0 : -1
    if (Math.abs(p.y) > net.halfMain + 10) return -1
    return net.junctions.find(j => Math.abs(p.x - j.x) <= net.halfCross + 10)?.id ?? -1
  }

  private signalAt(x: number, y: number) {
    return this.heads.find(h => Math.hypot(h.x - x, h.y - y) <= h.radius)
  }

  private listen() {
    const canvas = this.canvas
    canvas.addEventListener('wheel', e => {
      e.preventDefault()
      this.zoom(Math.exp(-clamp(e.deltaY, -120, 120) * 0.0025), e.offsetX, e.offsetY)
    }, {passive: false})
    canvas.addEventListener('pointerdown', e => {
      if (e.button !== 0) return
      canvas.setPointerCapture(e.pointerId)
      this.pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY })
      this.dragged = this.pointers.size > 1
      this.dragLength = 0
    })
    canvas.addEventListener('pointermove', e => {
      const prev = this.pointers.get(e.pointerId)
      const x = e.offsetX, y = e.offsetY
      if (!prev) {
        this.hover = this.pick(x, y)
        canvas.style.cursor = this.hover >= 0 || this.signalAt(x, y) ? 'pointer' : 'grab'
        return
      }
      const dx = x - prev.x, dy = y - prev.y
      this.dragLength += Math.hypot(dx, dy)
      this.dragged ||= this.dragLength > 5
      if (!this.dragged) return
      this.hover = -1
      canvas.style.cursor = 'grabbing'
      const other = [...this.pointers.values()].find(p => p !== prev)
      if (other) {
        const distance = Math.max(1, Math.hypot(prev.x - other.x, prev.y - other.y))
        this.zoom(Math.hypot(x - other.x, y - other.y) / distance, (x + other.x) / 2, (y + other.y) / 2)
      } else {
        this.x -= (this.rotation ? dy : dx) / this.scale
        this.y -= (this.rotation ? -dx : dy) / this.scale
        this.constrain()
      }
      this.pointers.set(e.pointerId, {x, y})
    })
    canvas.addEventListener('pointerup', e => {
      if (!this.dragged) {
        const head = this.signalAt(e.offsetX, e.offsetY)
        if (head && this.openCamera) this.openCamera(head.junction, head.axis, head.dir)
        else this.select(this.pick(e.offsetX, e.offsetY))
      }
      this.pointers.delete(e.pointerId)
      canvas.style.cursor = 'grab'
    })
    canvas.addEventListener('pointercancel', e => this.pointers.delete(e.pointerId))
    canvas.addEventListener('pointerleave', () => { this.hover = -1 })
  }

  private intersection(j: Junction) {
    const { halfMain: m, halfCross: r } = this.sim.network
    const c = this.c
    const s = this.scale
    const area = Math.min(this.w, this.h)
    const paths = this.sim.network.paths
    const size = paths ? clamp(s * 0.16, 0.93, 1.75) : clamp(s * 0.24, area < 520 ? 0.76 : 0.94, 1.48)
    const u = this.rotation ? this.w / 2 + this.y * s : this.w / 2 + (j.x - this.x) * s
    const v = this.rotation ? this.h / 2 + (j.x - this.x) * s : this.h / 2 - this.y * s
    const signal = this.sim.signals[j.id]
    const offsetX = Math.max((r + 5) * s, size * 29)
    const offsetY = Math.max((m + 5) * s, size * 29)
    const target = (x: number, y: number, axis: Axis, dir: Direction) => {
      this.heads.push({x, y, axis, dir, radius: Math.max(17, 20 * size), junction: j.id})
      const camera = this.cameras.length === 1 ? this.cameras[0] : undefined
      if (camera?.junction === j.id && camera.axis === axis && camera.dir === dir) {
        c.beginPath()
        c.arc(x, y, 23 * size, 0, Math.PI * 2)
        c.strokeStyle = '#62efc4'
        c.lineWidth = 2.5
        c.stroke()
      }
    }
    const head = (x: number, y: number, axis: Axis, dir: Direction) => {
      const a = u + (this.rotation ? -y : x), b = v + (this.rotation ? x : y)
      target(a, b, axis, dir)
      signalHead(c, a, b, light(signal, axis, dir), size, (axis === 'cross') !== this.rotation)
    }
    if (paths && this.layers.signals) {
      for (const {axis, dir, left, right, through} of this.sim.network.approaches) {
        const side = axis === 'avenue' ? m : r
        const stop = this.sim.network.setbacks[axis]
        const p = paths[axis](-dir * (stop + 1.5), dir * (side + Math.max(1.5, 9 * size / s)))
        const lamp = light(signal, axis, dir)
        target(u + p.x*s, v + p.y*s, axis, dir)
        if (left && through) {
          this.heads.push({x: u + p.x*s - 31*size*Math.cos(p.angle)*dir,
            y: v + p.y*s - 31*size*Math.sin(p.angle)*dir, radius: 12*size, junction: j.id, axis, dir})
        }
        c.save()
        c.translate(u + p.x*s, v + p.y*s)
        c.rotate(p.angle + (dir === -1 ? Math.PI : 0))
        if (through) signalHead(c, 0, 0, lamp, size, false)
        else if (right) turnHead(c, left ? 11 : 0, lamp, size, 'right')
        if (left) turnHead(c, through ? -31 : -11, light(signal, axis, dir, true), size, 'left')
        c.restore()
      }
    } else if (this.layers.signals) {
      for (const dir of [-1, 1] as const) {
        head(-dir * offsetX, dir * (m + 0.7) * s, 'avenue', dir)
        if ((dir > 0 ? j.north : j.south) && (!j.oneWay || j.oneWay === dir)) {
          head(-dir * (r + 0.7) * s, -dir * offsetY, 'cross', dir)
        }
      }
    }
    const active = j.id === this.selected || j.id === this.hover || j.id === this.cameras[0]?.junction
    if ((active && !paths) || this.layers.names) {
      const x = this.rotation ? u + offsetY + 26 : u
      const y = this.rotation ? v : v - offsetY - 26
      box(c, x - 19, y - 12, 38, 24, 7, active ? '#64efbf' : '#0e1319ed')
      c.fillStyle = active ? '#111719' : '#fff'
      c.textAlign = 'center'
      c.font = '600 12px Inter Variable,sans-serif'
      c.fillText('J' + (j.id + 1), x, y + 4)
    }
  }

  draw(fraction: number) {
    const c = this.c
    c.setTransform(this.ratio, 0, 0, this.ratio, 0, 0)
    c.save()
    c.translate(this.w / 2, this.h / 2)
    if (this.rotation) c.rotate(Math.PI / 2)
    c.scale(this.scale, this.scale)
    c.translate(-this.x, -this.y)
    const [west, east, north, south] = this.bounds
    c.drawImage(this.base, -west, -north, west + east, north + south)
    if (this.cameras.length === 1) {
      const cam = this.cameras[0]
      const fade = c.createLinearGradient(cam.x, cam.y, cam.x + cam.dx*44, cam.y + cam.dy*44)
      fade.addColorStop(0, '#44efb456')
      fade.addColorStop(1, '#44efb400')
      c.beginPath()
      for (const [x,y] of [[0,H],[0,120],[W,120],[W,H]]) {
        const p = groundAt(cam,x,y)
        c.lineTo(p.x,p.y)
      }
      c.closePath()
      c.fillStyle = fade
      c.fill()
      c.strokeStyle = fade
      c.lineWidth = 2 / this.scale
      c.stroke()
    }
    const dark = this.mode !== 'day', blink = this.sim.time % 0.8 < 0.4
    if (dark) {
      c.globalCompositeOperation = 'lighter'
      for (const v of this.sim.vehicles) drawHeadlights(c, v, fraction)
      c.globalCompositeOperation = 'source-over'
    }
    for (const v of this.sim.vehicles) {
      if (this.layers.queues && v.speed < 0.5) {
        const w = v.length + 0.9
        const { x, y, angle } = vehiclePose(v, fraction)
        c.save()
        c.translate(x, y)
        c.rotate(angle)
        box(c, -w / 2, -1.56, w, 3.12, 0.58, '#ff9b12ea')
        c.restore()
      }
      drawVehicle(c, v, fraction, dark, blink)
    }
    c.restore()
    this.heads.length = 0
    for (const j of this.sim.network.junctions) this.intersection(j)
  }
}
