import { WIDTH } from '../sim/network.ts'
import type { Axis, Network } from '../sim/network.ts'
import type { Path } from '../sim/queretaro.ts'
import { randomStream } from '../sim/random.ts'
import { arrow, illuminate, noise, surface, tree } from './terrain.ts'
import type { Context, Images, Lighting } from './terrain.ts'

export async function loadPhoto(id: string) {
  const photo = new Image()
  photo.src = './queretaro/' + id + '.webp'
  await photo.decode()
  return photo
}

function ribbon(c: Context, path: Path, start: number, end: number, lateral: number,
    width: number, color: string, dashed = false) {
  c.beginPath()
  const steps = Math.ceil(Math.abs(end - start))
  for (let i = 0; i <= steps; i++) {
    const point = path(start + (end - start) * i / steps, lateral)
    c.lineTo(point.x, point.y)
  }
  c.lineJoin = 'round'
  c.lineWidth = width
  c.strokeStyle = color
  if (dashed) c.setLineDash([2.85, 4.05])
  c.stroke()
  if (dashed) c.setLineDash([])
}

// Paint only the modeled approaches over the georeferenced orthophoto.
// The same offsets and centerlines position vehicles, lane markings and lamps.
export function siteTerrain(net: Network, photo: HTMLImageElement | undefined, images: Images,
    mode: Lighting, density: number) {
  const site = net.scenario.site!
  // Camera backgrounds cover the full approach and omit photography (parked
  // cars, roofs and other objects baked into the orthophoto).
  const [west, east, north, south] = photo ? site.bounds : [126,126,126,126]
  const w = west + east, h = north + south
  const c = surface(w * density, h * density)
  c.scale(density, density)
  c.translate(west, north)
  if (photo) c.drawImage(photo, -west, -north, w, h)
  else {
    c.fillStyle = '#b4ae9e'
    c.fillRect(-west, -north, w, h)
  }
  const lampPositions = []
  const rand = randomStream(840)
  const axes: Axis[] = ['avenue', 'cross']
  const j = net.junctions[0]
  const paths = net.paths!
  const half = { avenue: net.halfMain, cross: net.halfCross }
  const far = 125
  for (const [extra, color] of [[1.9, '#00000054'], [1.45, '#c3baaa'], [0.36, '#4c4845'], [0, '#494b4d']] as const) {
    for (const axis of axes) {
      const a = axis === 'cross' && !j.north ? 0 : -far
      const b = axis === 'cross' && !j.south ? 0 : far
      ribbon(c, paths[axis], a, b, 0, 2 * half[axis] + extra, color)
    }
  }
  for (const axis of axes) {
    const path = paths[axis]
    const edge = half[axis]
    const median = site[axis].median
    const stop = net.setbacks[axis]
    const oneway = axis === 'cross' && j.oneWay
    for (const dir of [-1, 1]) {
      if (axis === 'cross' && !(dir === 1 ? j.north : j.south)) continue
      const start = -dir * stop
      const end = -dir * far
      const stretch = (d: number, width: number, color: string, dashed = false) =>
        ribbon(c, path, start, end, d, width, color, dashed)
      for (const sign of [-1, 1]) {
        stretch(sign * (edge - 0.26), 0.52, '#16171988')
        stretch(sign * (edge - 0.42), 0.095, '#dfd9c5ca')
        if (!oneway) stretch(sign * (median / 2 + 0.12), 0.13, '#dfad49')
        for (let i = 1; i < site[axis].lanes && !oneway; i++) {
          stretch(sign * (median / 2 + WIDTH * i), 0.15, '#eeeaddda', true)
        }
        for (let distance = stop + 6; distance < far; distance += 21) {
          lampPositions.push(path(-dir * distance, sign * (edge + 0.8)))
        }
      }
      if (oneway) {
        for (let lane = 1; lane < site.cross.lanes; lane++) {
          stretch((lane - site.cross.lanes / 2) * WIDTH, 0.15, '#eeeaddda', true)
        }
      } else if (median > 0) {
        c.lineCap = 'round'
        const island = (width: number, color: string) =>
          ribbon(c, path, start - dir * (median / 2 + 0.2), end, 0, width, color)
        island(median, '#d2c5aa')
        if (median > 1) island(median - 0.5, median > 3 ? '#7b7550' : '#a49d8a')
        c.lineCap = 'butt'
        if (photo && median > 3) {
          for (let t = stop + 4; t < far; t += 4 + 3 * rand()) {
            const p = path(-dir * t, 0)
            tree(c, images, p.x, p.y, Math.min(5.5, median * (0.62 + rand() * 0.4)), Math.floor(rand() * 4))
          }
        }
      }

      const lanes = net.lanes.filter(l => l.axis === axis)
      for (const lane of lanes) {
        const offset = lane.lateral * (axis === 'avenue' ? 1 : -1)
        for (const sign of [-1, 1]) {
          stretch(offset + 0.79 * sign, 0.95, '#1215191c')
          stretch(offset + 0.79 * sign, 0.53, '#17181b14')
        }
        if (lane.dir !== dir || !lane.source) continue
        const p = path(start - dir * 5.4, offset)
        c.save()
        c.translate(p.x, p.y)
        c.rotate(p.angle)
        const [stop] = lane.stops
        arrow(c, 0, 0, dir, !!stop.turn, !stop.mustTurn, !!stop.left)
        c.restore()
      }
      const line = path(start, 0)
      c.save()
      c.translate(line.x, line.y)
      c.rotate(line.angle)
      c.fillStyle = '#faf6e3d6'
      if (!oneway || oneway === dir) {
        c.fillRect(0, oneway ? -edge + 0.38 : dir * median / 2, 0.43 * dir,
          oneway ? 2 * edge - 0.76 : dir * (edge - median / 2 - 0.38))
      }
      const n = Math.floor((edge * 2 - 0.9) / 1.2)
      for (let i = 0; i < n; i++) {
        c.fillRect(1.1 * dir, (i - n / 2) * 1.2 + 0.25, 2.6 * dir, 0.67)
      }
      c.restore()
    }
  }
  noise(c, rand)
  illuminate(c, lampPositions, mode)
  return c.canvas
}
