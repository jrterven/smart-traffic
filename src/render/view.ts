import { AVENUE_END, CROSS_END } from '../sim/network.ts'
import type { Junction } from '../sim/network.ts'
import type { TrafficSimulation, Vehicle } from '../sim/simulation.ts'
import type { FleetPose } from './fleet/traffic.ts'
import { dimGreen, light } from '../sim/signals.ts'
import type { Lamp } from '../sim/signals.ts'
import { drawHeadlights, drawVehicle } from './vehicles.ts'
import { box, glow, terrain } from './terrain.ts'
import type { Lighting, Context, Images } from './terrain.ts'
import { siteTerrain } from './site.ts'
import { camerasAt, cameraTraffic, groundAt, H, W } from './cameras.ts'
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
const colors = { green: '#10ff91', yellow: '#ffbf13', red: '#ff3029', off: '#2a3034' }
const lenses = ['red', 'yellow', 'green'] as const

// Draw in the driver's frame (+x is forward). The arrow points toward
// the receiving side of the junction even when the approach is diagonal.
function turnHead(c: Context, y: number, state: Lamp | 'off', size: number, side: 'left' | 'right') {
  c.save()
  c.scale(size, size)
  c.translate(0, y)
  const color = colors[state]
  if (state !== 'off') glow(c, 0, 0, 18, color, 0.35)
  box(c, -10.5, -10, 21, 21.5, 5.8, '#060609bf')
  box(c, -10, -10, 20, 20, 5.5, '#747d84')
  box(c, -9.25, -9.25, 18.5, 18.5, 5, '#080c10')
  if (state !== 'off') glow(c, 0, 0, 10, color, 0.28)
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

function signalHead(c: Context, state: Lamp | 'off', size: number) {
  c.save()
  c.scale(size, size)
  if (state !== 'off') glow(c, (lenses.indexOf(state) - 1) * 11.7, 0, 26, colors[state], 0.36)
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
  mounts: Camera[][]
  cameras: Camera[] = []
  private heads: {x: number, y: number, radius: number, camera: Camera}[] = []
  openCamera?: (camera: Camera) => void
  openVehicle?: (vehicle: Vehicle) => void
  private traffic: FleetPose[] = []
  private ratio = 1
  private rotation = false
  private w = 0
  private h = 0
  private fit = 1
  private topSignal = Infinity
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
  changed: (scale: number, rotate: boolean, topSignal: number) => void = () => {}

  constructor(canvas: HTMLCanvasElement, sim: TrafficSimulation, images: Images, photo?: HTMLImageElement) {
    this.canvas = canvas
    this.c = canvas.getContext('2d', {alpha: false})!
    this.sim = sim
    this.mounts = sim.network.junctions.map(j => camerasAt(sim.network, j.id))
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
    this.mounts = sim.network.junctions.map(j => camerasAt(sim.network, j.id))
    this.heads.length = 0
    this.traffic = []
    this.cameras = []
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
    this.topSignal = bounds
      ? Math.min(this.h / 2, bounds[2] * this.fit) + Math.min(...this.mounts[0].map(cam => cam.y)) * this.fit
      : Infinity
    // A previous viewport may have clamped the center to an asymmetric
    // photo boundary. Re-fit the default view when the camera panel resizes it.
    if (bounds && Math.abs(zoom - 1) < 1e-6) this.x = this.y = 0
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
    this.changed(this.scale, this.rotation, this.topSignal)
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
    let best: Camera | undefined, nearest = Infinity
    for (const head of this.heads) {
      const distance = Math.hypot(head.x - x, head.y - y)
      if (distance <= head.radius && distance < nearest) {
        nearest = distance
        best = head.camera
      }
    }
    return best
  }

  private carAt(x: number, y: number) {
    const p = this.local(x,y)
    return this.traffic.find(pos => {
      const dx = p.x-pos.x, dy = p.y-pos.y
      const u = Math.cos(pos.angle), r = Math.sin(pos.angle)
      const {length,width} = pos.model
      return Math.abs(dx*u+dy*r) <= length/2 && Math.abs(dy*u-dx*r) <= width/2
    })?.vehicle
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
        canvas.style.cursor = this.hover >= 0 || this.signalAt(x, y) || this.carAt(x,y) ? 'pointer' : 'grab'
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
        const vehicle = this.carAt(e.offsetX, e.offsetY)
        if (head && this.openCamera) this.openCamera(head)
        else if (vehicle && this.openVehicle) this.openVehicle(vehicle)
        else this.select(this.pick(e.offsetX, e.offsetY))
      }
      this.pointers.delete(e.pointerId)
      canvas.style.cursor = 'grab'
    })
    canvas.addEventListener('pointercancel', e => this.pointers.delete(e.pointerId))
    canvas.addEventListener('pointerleave', () => { this.hover = -1 })
  }

  private screenPoint(p: {x: number, y: number}) {
    const x = (p.x - this.x) * this.scale, y = (p.y - this.y) * this.scale
    return {x: this.w / 2 + (this.rotation ? -y : x), y: this.h / 2 + (this.rotation ? x : y)}
  }

  private drawMount(camera: Camera, size: number) {
    const c = this.c
    const {axis, dir, through, left, right, junction} = camera
    const signal = this.sim.signals[junction]
    const display = (left = false) => {
      const color = light(signal,axis,dir,left)
      return color === 'green' && dimGreen(signal) ? 'off' : color
    }
    const lamp = display()
    const {x, y} = this.screenPoint(camera)
    const pole = this.screenPoint(camera.pole)
    const selected = this.cameras.length === 1 && this.cameras[0] === camera
    const compact = this.scale < 2.05
    // Draw the mast in map coordinates. The center of the signal, camera
    // origin and pointer target all refer to the same point on the arm.
    c.save()
    c.beginPath()
    c.moveTo(pole.x, pole.y)
    c.lineTo(x, y)
    c.strokeStyle = '#10161cda'
    c.lineWidth = 5 * size
    c.stroke()
    c.strokeStyle = selected ? '#62efc4' : '#c7cdd1'
    c.lineWidth = 2 * size
    c.stroke()
    box(c, pole.x - 3.5*size, pole.y - 3.5*size, 7*size, 7*size, 3*size, '#192029')
    box(c, pole.x - 2*size, pole.y - 2*size, 4*size, 4*size, 2*size, '#bdc5ca')
    this.heads.push({x, y, camera, radius: Math.max(14, 20 * size)})
    c.translate(x, y)
    const angle = Math.atan2(-camera.dy, -camera.dx) + (this.rotation ? Math.PI / 2 : 0)
    c.rotate(angle)
    if (selected) {
      c.beginPath()
      c.arc(0, 0, compact ? 10 : 23 * size, 0, Math.PI * 2)
      c.strokeStyle = '#62efc4'
      c.lineWidth = 2.5
      c.stroke()
    }
    if (compact) {
      box(c, -7, -7, 14, 14, 7, '#0b0d11')
      box(c, -4.6, -4.6, 9.2, 9.2, 4.6, colors[lamp])
    } else {
      const arrow = (offset: number, side: 'left' | 'right') => {
        const state = side === 'left' ? display(true) : lamp
        turnHead(c, offset, state, size, side)
        this.heads.push({x: x - offset*size*Math.sin(angle), y: y + offset*size*Math.cos(angle),
          camera, radius: Math.max(12, 12 * size)})
      }
      if (through) signalHead(c, lamp, size)
      else if (right) arrow(left ? 11 : 0, 'right')
      if (left) arrow(through ? -21 : right ? -11 : 0, 'left')
    }
    c.restore()
  }

  private intersection(j: Junction) {
    const {halfMain, paths} = this.sim.network
    const c = this.c
    const s = this.scale
    const size = paths ? clamp(s * 0.16, 0.73, 1.65) : clamp(s * 0.235, 0.66, 1.4)
    const {x: u, y: v} = this.screenPoint({x: j.x, y: 0})
    const offsetY = Math.max((halfMain + 6) * s, size * 29)
    if (this.layers.signals) {
      for (const cam of this.mounts[j.id]) this.drawMount(cam, size)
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

  private drawCoverage(cam: Camera) {
    const c = this.c
    const {x, y, dx, dy, lens, stop} = cam
    // The actual four corners of the rendered image intersect the ground
    // in a trapezoid. Dashed guides connect its near edge to the raised lens.
    const a = groundAt(cam, 0, H), b = groundAt(cam, W, H)
    const d = groundAt(cam, 0, 0), e = groundAt(cam, W, 0)
    const gradient = c.createLinearGradient(x, y, x + dx*lens.far, y + dy*lens.far)
    gradient.addColorStop(0, '#44efb452')
    gradient.addColorStop(1, '#44efb410')
    c.save()
    c.beginPath()
    c.moveTo(a.x, a.y)
    c.lineTo(d.x, d.y)
    c.lineTo(e.x, e.y)
    c.lineTo(b.x, b.y)
    c.closePath()
    c.fillStyle = gradient
    c.fill()
    c.strokeStyle = '#7dffd598'
    c.lineWidth = 1.5 / this.scale
    c.stroke()
    c.beginPath()
    c.moveTo(a.x, a.y)
    c.lineTo(x, y)
    c.lineTo(b.x, b.y)
    c.setLineDash([4 / this.scale, 4 / this.scale])
    c.stroke()
    c.translate(stop.x, stop.y)
    c.rotate(stop.angle)
    c.fillStyle = '#78ffdb'
    c.fillRect(0, -cam.span / 2, Math.max(0.45, 3 / this.scale), cam.span)
    c.restore()
  }

  draw(fraction: number) {
    this.traffic = cameraTraffic(this.sim, fraction)
    const c = this.c
    c.setTransform(this.ratio, 0, 0, this.ratio, 0, 0)
    c.save()
    c.translate(this.w / 2, this.h / 2)
    if (this.rotation) c.rotate(Math.PI / 2)
    c.scale(this.scale, this.scale)
    c.translate(-this.x, -this.y)
    const [west, east, north, south] = this.bounds
    c.drawImage(this.base, -west, -north, west + east, north + south)
    if (this.cameras.length === 1) this.drawCoverage(this.cameras[0])
    const dark = this.mode !== 'day', blink = this.sim.time % 0.8 < 0.4
    if (dark) {
      c.globalCompositeOperation = 'lighter'
      for (const car of this.traffic) drawHeadlights(c, car)
      c.globalCompositeOperation = 'source-over'
    }
    for (const car of this.traffic) {
      if (this.layers.queues && car.vehicle.speed < 0.5) {
        const w = car.model.length + 0.9
        const { x, y, angle } = car
        c.save()
        c.translate(x, y)
        c.rotate(angle)
        box(c, -w / 2, -1.56, w, 3.12, 0.58, '#ff9b12ea')
        c.restore()
      }
      drawVehicle(c, car, dark, blink)
    }
    c.restore()
    this.heads.length = 0
    for (const j of this.sim.network.junctions) this.intersection(j)
    return this.traffic
  }
}
