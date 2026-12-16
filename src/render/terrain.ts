import type { Network } from '../sim/network.ts'
import { AVENUE_END, CROSS_END, LINE, WIDTH } from '../sim/network.ts'
import { randomStream } from '../sim/random.ts'

export type Context = CanvasRenderingContext2D
export type Images = Record<'blocks' | 'trees' | 'neighborhood', HTMLImageElement>
export type Lighting = 'day' | 'sunset' | 'night'
type Lamp = { x: number, y: number }

export function surface(w: number, h: number) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w)
  canvas.height = Math.round(h)
  return canvas.getContext('2d')!
}

export function box(c: Context, x: number, y: number, w: number, h: number, r: number, color: string) {
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  c.fillStyle = color
  c.fill()
}

export function glow(c: Context, x: number, y: number, r: number, color: string, intensity: number) {
  const gradient = c.createRadialGradient(x, y, 0, x, y, r)
  gradient.addColorStop(0, color)
  gradient.addColorStop(1, 'transparent')
  c.save()
  c.globalAlpha *= intensity
  c.fillStyle = gradient
  c.fillRect(x - r, y - r, 2 * r, 2 * r)
  c.restore()
}

const X = AVENUE_END, Y = CROSS_END
const paint = '#f4f2dfdc'
const yellow = '#f3bc50'

export function noise(c: Context, random: () => number) {
  const n = surface(512, 512)
  const buf = n.createImageData(512, 512)
  for (let i = 0; i < buf.data.length; i += 4) {
    const v = (random() + random() + random()) * 85
    buf.data[i] = buf.data[i + 1] = buf.data[i + 2] = v
    buf.data[i + 3] = 255
  }
  n.putImageData(buf, 0, 0)
  c.save()
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.globalCompositeOperation = 'overlay'
  c.globalAlpha = 0.36
  c.fillStyle = c.createPattern(n.canvas, 'repeat')!
  c.fillRect(0, 0, c.canvas.width, c.canvas.height)
  c.globalAlpha = 0.15
  c.scale(6, 6)
  c.fillRect(0, 0, c.canvas.width, c.canvas.height)
  c.restore()
}

export function arrow(c: Context, x: number, y: number, dir: number, right: boolean, through: boolean, left = false) {
  c.save()
  c.translate(x, y)
  if (dir === -1) c.rotate(Math.PI)
  c.fillStyle = paint
  c.strokeStyle = paint
  c.lineCap = 'square'
  c.lineWidth = 0.21
  c.beginPath()
  c.moveTo(-1.7, 0)
  c.lineTo(through ? 1.1 : -0.7, 0)
  c.stroke()
  if (through) {
    c.fill(new Path2D('M2.1 0 L.45 -.53 L.81 0 L.45 .53 Z'))
  }
  for (const side of [1, -1]) {
    if (!(side === 1 ? right : left)) continue
    c.save()
    c.scale(1, side)
    c.beginPath()
    c.moveTo(-0.8, 0)
    c.quadraticCurveTo(-0.1, 0, -0.1, 0.73)
    c.stroke()
    c.fill(new Path2D('M-.1 1.28 L-.57 .43 L-.1 .61 L.37 .43 Z'))
    c.restore()
  }
  c.restore()
}

// Draw a stretch of road in local coordinates, with traffic moving along x.
function street(c: Context, start: number, end: number, half: number, count: number, median: number,
  direction: number, curve: boolean, rightTurn: boolean, through: boolean, farTurn: boolean) {
  const length = end - start
  c.save()
  c.beginPath()
  c.rect(start, -half, length, 2 * half)
  c.clip()
  const a = start + (curve ? LINE : 0)
  const b = end - LINE
  for (const sign of [-1, 1]) {
    const edge = sign * half
    const fade = c.createLinearGradient(0, edge, 0, edge - sign * 1.6)
    fade.addColorStop(0, '#0d0f12ac')
    fade.addColorStop(1, '#18191a00')
    c.fillStyle = fade
    c.fillRect(start, edge, length, -sign * 1.6)
    c.fillStyle = '#e4e2d59c'
    c.fillRect(a, edge - sign * 0.38, b - a, sign * 0.1)
    for (let lane = 0; lane < count; lane++) {
      const offset = sign * (median / 2 + WIDTH * (lane + 0.5))
      const dir = direction || sign
      for (const f of [-1, 1]) {
        const center = offset + f * 0.8
        const track = c.createLinearGradient(0, center - 0.72, 0, center + 0.72)
        track.addColorStop(0, '#17161500')
        track.addColorStop(0.5, '#11121451')
        track.addColorStop(1, '#17161500')
        c.fillStyle = track
        c.fillRect(start, center - 0.72, length, 1.44)
      }
      if (lane) dash(c, a, b, offset - sign * WIDTH / 2)
      if (dir === 1 || curve) {
        const outer = lane === count - 1 && sign === dir
        arrow(c, dir === 1 ? b - 4.1 : a + 4.1, offset, dir,
          outer && (dir === 1 ? rightTurn : farTurn), through)
      }
    }
    if (!direction) {
      c.fillStyle = yellow
      c.fillRect(a, sign * (median / 2 + 0.17) - 0.07, b - a, 0.14)
    }
    const enter = sign === 1 ? end : start
    if (sign < 0 && !curve) continue
    // Stop bars and zebra crossings across the full street.
    c.fillStyle = '#fbf9e9e8'
    if (!direction || direction === sign) {
      c.fillRect(enter - sign * LINE, direction ? -half + 0.4 : sign * median / 2, sign * 0.45,
        direction ? 2 * half - 0.8 : sign * (half - 0.4 - median / 2))
    }
    c.fillStyle = paint
    const stripes = Math.floor((half * 2 - 1) / 1.14)
    for (let i = 0; i < stripes; i++) {
      const y = (i - stripes / 2) * 1.14 + 0.22
      c.fillRect(enter - sign * 3, y, sign * 2.55, 0.66)
    }
    for (const side of [-1, 1]) {
      const k = enter - sign * 5.1
      c.fillStyle = '#292829'
      c.fillRect(k - 0.54, side * (half - 0.11), 1.08, -side * 0.43)
      c.fillStyle = '#605f5b'
      for (let i = -0.48; i < 0.5; i += 0.15) c.fillRect(k + i, side * (half - 0.11), 0.06, -side * 0.43)
    }
  }
  if (direction) dash(c, a, b, 0)
  c.restore()
}

function dash(c: Context, a: number, b: number, offset: number) {
  c.fillStyle = paint
  for (let s = a; s < b; s += 6.9) {
    c.fillRect(s, offset - 0.076, Math.min(2.85, b - s), 0.152)
  }
}

export function tree(c: Context, images: Images, x: number, y: number, d: number, i: number) {
  const w = images.trees.width / 2
  const h = images.trees.height / 2
  const left = (i % 2) * w, top = (i % 4 < 2 ? 0 : h)
  glow(c, x + d * 0.31, y + d * 0.34, d * 0.65, '#060907', 0.82)
  c.drawImage(images.trees, left, top, w, h, x - d / 2, y - d / 2, d, d)
}

function parcel(c: Context, images: Images, tile: number, left: number, right: number,
  edge: number, side: number, lamps: Lamp[], rand: () => number) {
  const width = right - left
  const y = side < 0 ? -Y - 8 : edge
  const height = Y + 8 - edge
  box(c, left - 0.24, y - 0.24, width + 0.48, height + 0.48, 5, '#191919a6')
  box(c, left, y, width, height, 5, '#e5dfd2')
  box(c, left + 0.32, y + 0.32, width - 0.64, height - 0.64, 4.75, '#aaa69c')
  box(c, left + 0.46, y + 0.46, width - 0.92, height - 0.92, 4.65, '#c2bfb5')
  c.save()
  c.clip()
  c.fillStyle = '#534c4239'
  for (let x = left; x < right; x += 1.8) c.fillRect(x, edge * side, 0.05, 3.5 * side)
  for (let h = edge; h < Y; h += 1.8) c.fillRect(left, h * side, width, 0.05)
  const inset = 2.65
  const w = width - inset * 2
  const h = Math.min(w * 1.57, 86)
  for (let t = edge + inset, k = 0; t < Y; t += h, k++) {
    const block = (tile + 5 * k) % 12
    const atlas = block > 5 ? images.neighborhood : images.blocks
    const sw = atlas.width / 3
    const sh = atlas.height / 2
    const index = block % 6
    const sx = (index % 3) * sw, sy = Math.floor(index / 3) * sh
    c.drawImage(atlas, sx + 3, sy + 3, sw - 6, sh - 6, left + inset,
      side > 0 ? t : -t - h, w, h + 0.04)
  }
  c.restore()
  for (const x of [left + 1, right - 1]) {
    for (let d = edge + 11; d < Y; d += 20) lamps.push({x, y: d * side})
  }
  for (let x = left + 10; x < right - 6; x += 18) lamps.push({x, y: (edge + 1) * side})
  for (let x = left + 9; x < right - 6; x += 7 + rand() * 4) {
    tree(c, images, x, side * (edge + 2.7 + rand()), 4.5 + 3 * rand(), Math.floor(rand() * 4))
  }
  for (const x of [left + 2.9, right - 2.9]) {
    for (let t = edge + 10; t < Y; t += 9 + rand() * 5) {
      tree(c, images, x, side * t, 5.2 + rand() * 3.4, Math.floor(rand() * 4))
    }
  }
}

export function illuminate(c: Context, lamps: Lamp[], mode: Lighting) {
  for (const {x, y} of lamps) {
    c.strokeStyle = '#29292766'
    c.lineWidth = 0.17
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x + 3.3, y + 4)
    c.stroke()
    box(c, x - 0.18, y - 0.18, 0.48, 0.48, 0.2, '#4c4d4d')
    box(c, x - 0.19, y - 0.23, 0.32, 0.36, 0.16, '#fbf6dd')
  }
  if (mode === 'day') return
  c.fillStyle = mode === 'night' ? '#04112cd0' : '#50243170'
  c.fillRect(-X, -Y, X * 2, Y * 2)
  c.globalCompositeOperation = 'lighter'
  for (const {x, y} of lamps) {
    glow(c, x, y, 15, '#ffb566', mode === 'night' ? 0.33 : 0.22)
    glow(c, x, y, 2.2, '#ffd287', 0.55)
    box(c, x - 0.22, y - 0.29, 0.44, 0.58, 0.17, '#fff9dc')
  }
  c.globalCompositeOperation = 'source-over'
}

export function terrain(net: Network, images: Images, mode: Lighting, density: number, roadsOnly = false) {
  const c = surface(2 * X * density, 2 * Y * density)
  c.scale(density, density)
  c.translate(X, Y)
  const { halfMain: m, halfCross: r, scenario: s, junctions: js } = net
  const rand = randomStream(293)
  const lamps: Lamp[] = []
  c.fillStyle = '#505153'
  c.fillRect(-X, -Y, 2 * X, 2 * Y)
  for (let i = 0; i <= js.length; i++) {
    const prev = js[i - 1], next = js[i]
    const left = prev ? prev.x + r : -X - 12
    const right = next ? next.x - r : X + 12
    street(c, left, right, m, s.lanes, s.median, 0, true,
      !!next?.south && next.oneWay !== -1, true, !!prev?.north && prev.oneWay !== 1)
    for (const side of [-1, 1]) {
      const arm = side < 0 ? 'north' : 'south'
      const l = prev && !prev[arm] ? prev.x : left
      const h = next && !next[arm] ? next.x : right
      if (roadsOnly) {
        c.fillStyle = '#b4ae9e'
        c.fillRect(l, side * m, h - l, side * (Y - m))
      } else parcel(c, images, s.tiles[i + (side > 0 ? 5 : 0)], l, h, m, side, lamps, rand)
    }
    if (s.median) {
      const a = left + LINE + 0.4, len = right - a - LINE - 0.4
      const w = s.median
      box(c, a, -w / 2, len, w, w / 2, '#ded9c6')
      box(c, a + 0.26, -w / 2 + 0.25, len - 0.52, w - 0.5, w / 2, '#626b35')
      for (let x = a + 2; !roadsOnly && x < a + len - 1.2; x += w * 0.7) {
        tree(c, images, x, 0, w * (0.66 + rand() * 0.37), Math.floor(rand() * 4))
      }
    }
  }
  for (const j of js) {
    for (const side of [-1, 1]) {
      if (side < 0 ? !j.north : !j.south) {
        // Carry the sidewalk continuously across the closed arm of a T-junction.
        c.fillStyle = '#c2bfb5'
        c.fillRect(j.x - 5, side * m, 10, 2.65 * side)
        c.fillStyle = '#e5dfd2'
        c.fillRect(j.x - 5, side * m, 10, 0.32 * side)
        c.fillStyle = '#534c4239'
        for (let x = j.x - 3.6; x < j.x + 5; x += 1.8) c.fillRect(x, side * m, 0.05, 2.65 * side)
        continue
      }
      c.save()
      c.translate(j.x, 0)
      c.rotate(-side * Math.PI / 2)
      street(c, -Y - 6, -m, r, s.crossLanes, 0, j.oneWay * -side, false,
        true, j.north && j.south, false)
      c.restore()
    }
  }
  noise(c, rand)
  illuminate(c, lamps, mode)
  return c.canvas
}
