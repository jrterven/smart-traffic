import type { Network } from '../sim/network.ts'
import { randomStream } from '../sim/random.ts'
import { glow, surface, terrain } from './terrain.ts'
import type { Context, Images, Lighting } from './terrain.ts'
import { siteTerrain } from './site.ts'
import { groundAt, H, project, W } from './cameras.ts'
import type { Camera, Pixel } from './cameras.ts'

export function face(c: Context, color: string | CanvasGradient, ...points: Pixel[]) {
  c.beginPath()
  for (const [x, y] of points) c.lineTo(x, y)
  c.closePath()
  c.fillStyle = color
  c.fill()
}

function line(c: Context, a: Pixel, b: Pixel, width: number, color: string) {
  c.beginPath()
  c.moveTo(...a)
  c.lineTo(...b)
  c.lineWidth = width
  c.strokeStyle = color
  c.stroke()
}

// Reuse the map's actual curved roads, lane arrows and stop bars. Project
// only static pavement here. Moving objects are rendered in 3D separately.
const density = 9
export function pavement(net: Network, images: Images, mode: Lighting) {
  const ground = net.paths ? siteTerrain(net, undefined, images, mode, density)
    : terrain(net, images, mode, density, true)
  const pixels = ground.getContext('2d')!.getImageData(0, 0, ground.width, ground.height)
  ground.width = 0
  return pixels
}

function projectGround(c: Context, cam: Camera, road: ImageData) {
  const {data, width, height} = road
  const frame = c.createImageData(W, H)
  const pixels = frame.data
  const grain = randomStream(813)
  for (let y = 0, i = 0; y < H; y++) {
    const a = groundAt(cam, 0, y), b = groundAt(cam, W, y)
    const dx = (b.x - a.x) * density / W, dy = (b.y - a.y) * density / W
    let u = width / 2 + density * a.x, v = height / 2 + density * a.y
    for (let x = 0; x < W; x++, u += dx, v += dy) {
      const px = Math.max(0, Math.min(width - 2, u))
      const py = Math.max(0, Math.min(height - 2, v))
      const j = 4 * ((px | 0) + (py | 0) * width)
      const s = px % 1, t = py % 1
      const noise = (grain() - 0.5) * 12
      for (let k = j; k < j + 3; k++) {
        const l = k + width * 4
        pixels[i++] = noise + (1 - t) * ((1 - s) * data[k] + s * data[k + 4]) +
          t * ((1 - s) * data[l] + s * data[l + 4])
      }
      pixels[i++] = 255
    }
  }
  c.putImageData(frame, 0, 0)
}

export function cameraScene(net: Network, cam: Camera, road: ImageData, images: Images, mode: Lighting) {
  const c = surface(W, H)
  projectGround(c, cam, road)
  const rand = randomStream(113 + cam.number + cam.junction * 41)
  const night = mode === 'night'
  const edge = cam.axis === 'avenue' ? net.halfMain : net.halfCross
  const stop = net.setbacks[cam.axis]
  const path = net.paths?.[cam.axis]
  const j = net.junctions[cam.junction]
  const point = (d: number, offset: number) => {
    if (path) return path(-cam.dir * (stop + d), offset * cam.dir)
    return cam.axis === 'avenue' ? {x: j.x - cam.dir * (stop + d), y: offset * cam.dir}
      : {x: j.x - offset * cam.dir, y: -cam.dir * (stop + d)}
  }
  const p = (d: number, lateral: number, z = 0) => {
    const {x, y} = point(d, lateral)
    return project(cam, x, y, z)
  }
  const building = ['#c0b19b','#dbd4c4','#a77258','#b2a79d','#deded6','#929ca6']
  const clear = (d: number, margin: number) => {
    if (path || cam.axis === 'cross') return true
    const x = point(d, 0).x
    return net.junctions.every(k => Math.abs(k.x - x) > net.halfCross + margin)
  }
  // Facades, pavement joints and planting are illustrative street furniture.
  for (let d = 96; d >= 0; d -= 2) {
    if (!clear(d, 1)) continue
    for (const side of [-1, 1]) {
      line(c, p(d, side * (edge + 0.7)), p(d, side * (edge + 6)), 0.8, '#4c483e5e')
      if (d % 12 || !clear(d + 6, 6)) continue
      const wall = side * (edge + 5 + rand() * 2)
      const h = 3.7 + rand() * 6
      const front = (u: number, z: number) => p(d + u, wall, z)
      const rect = (x: number, y: number, w: number, h: number, color: string) =>
        face(c, color, front(x,y), front(x+w,y), front(x+w,y+h), front(x,y+h))
      face(c, '#16172245', front(0,0), front(12,0), p(d+10,wall-side*3), p(d-2,wall-side*3))
      face(c, '#736e66', front(0,0), p(d,wall+side*12), p(d,wall+side*12,h), front(0,h))
      rect(0, 0, 12, h, building[Math.floor(rand() * building.length)])
      rect(0, h-0.23, 12, 0.23, '#ede9db')
      rect(0, 0, 12, 0.33, '#736d61')
      for (let z = 0.45; z + 2.3 < h; z += 3.2) {
        for (let u = 0.6; u < 11; u += 2.7) {
          rect(u, z, 2.3, 2.25, '#41403c')
          rect(u + 0.12, z + 0.1, 2.06, 2, rand() > 0.62 && night ? '#ffd494' : '#364651')
          rect(u + 0.15, z + 1.3, 2, 0.7, '#bbd4eb42')
          rect(u + 1.14, z, 0.065, 2.2, '#24292b')
        }
      }
      rect(0, 2.9, 12, 0.52, rand() > 0.5 ? '#595e62' : '#915240')
    }
  }
  for (let d = 86; d >= 2; d -= 7) {
    if (!clear(d, 3)) continue
    for (const side of [-1, 1]) {
      const offset = side * (edge + 2.5)
      const [x,y] = p(d,offset,3.9)
      const size = Math.abs(p(d,offset)[1] - y) * (1.06 + rand() * 0.38)
      const variant = Math.floor(rand() * 4)
      if (x < -size || x > W + size || y < -size) continue
      const {trees} = images
      const w = trees.width / 2, h = trees.height / 2
      glow(c, ...p(d-1,offset-0.8), size * 0.8, '#171917', 0.52)
      line(c, p(d,offset), [x,y], size * 0.049, '#443932')
      c.drawImage(trees, variant % 2 * w, Math.floor(variant / 2) * h, w,h,
        x-size*0.5, y-size*0.55, size, size)
    }
  }
  if (mode !== 'day') {
    c.globalCompositeOperation = 'source-atop'
    c.fillStyle = night ? '#06102585' : '#8b43282c'
    c.fillRect(0, 0, W, H)
    c.globalCompositeOperation = 'source-over'
  }
  for (let d = 90; d >= 6; d -= 21) {
    if (!clear(d, 0.7)) continue
    for (const side of [-1, 1]) {
      const offset = side * (edge + 0.8)
      const foot = p(d,offset), top = p(d,offset,6.4), head = p(d,offset-side*1.5,6.7)
      const size = Math.abs(foot[1] - top[1]) * 0.022
      line(c, foot, top, size, '#393d40')
      line(c, top, head, size / 2, '#5a6063')
      line(c, head, p(d,offset-side*2.05,6.7), size, '#bfc5bc')
      if (mode !== 'day') {
        glow(c, ...head, size*6, '#ffd097', 0.75)
        glow(c, ...p(d,offset-side*1.6), size*46, '#ffc077', 0.36)
      }
    }
  }
  const haze = c.createLinearGradient(0,0,0,H * 0.33)
  haze.addColorStop(0, night ? '#19233399' : mode === 'day' ? '#e6ecf6a1' : '#f0af8977')
  haze.addColorStop(1,'transparent')
  c.fillStyle = haze
  c.fillRect(0,0,W,H)
  return c.canvas
}
