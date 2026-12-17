import { CornerUpLeft, CornerUpRight, createElement, LayoutGrid, Maximize, Minimize, ScanLine, Square } from 'lucide'
import { detectVehicles, type Detection } from './render/detections.ts'
import { t } from './locale.ts'
import { dimGreen, light } from './sim/signals.ts'
import type { Signal } from './sim/signals.ts'
import { H, W } from './render/cameras.ts'
import type { FleetPose } from './render/fleet/traffic.ts'
import { onRendererChange } from './render/fleet/renderer.ts'
import type { Camera } from './render/cameras.ts'
import { cameraScene, pavement } from './render/cameraScene.ts'
import { renderFeed } from './render/cameraVehicles.ts'
import type { Lighting } from './render/terrain.ts'
import type { View } from './render/view.ts'

const byId = (id: string) => document.getElementById(id)!

function action(id: string, name: string, icon: typeof Maximize) {
  const el = byId(id)
  el.title = t(name)
  el.setAttribute('aria-label', el.title)
  el.replaceChildren(createElement(icon, {class: 'lucide', 'aria-hidden': 'true'}))
}

function lamps(cam: Camera) {
  const el = document.createElement('span')
  el.className = 'camera-lamps'
  const movements: {node: HTMLElement, label: string, left: boolean}[] = []
  const add = (label: 'Left' | 'Through' | 'Right') => {
    const node = document.createElement('i')
    const left = label === 'Left'
    if (label !== 'Through') node.append(createElement(left ? CornerUpLeft : CornerUpRight))
    node.setAttribute('role', 'img')
    el.append(node)
    movements.push({node, label: t(label), left})
  }
  if (cam.left) add('Left')
  if (cam.through) add('Through')
  else if (cam.right) add('Right')
  function update(signal: Signal) {
    for (const {node, label, left} of movements) {
      const color = light(signal, cam.axis, cam.dir, left)
      const flashing = color === 'green' && !!signal.flashTicks
      node.toggleAttribute('data-dim', flashing && dimGreen(signal))
      if (node.dataset.color === color && node.hasAttribute('data-flashing') === flashing) continue
      node.toggleAttribute('data-flashing',flashing)
      node.dataset.color = color
      node.title = label + ' · ' + t(flashing ? 'Flashing green' : color)
      node.setAttribute('aria-label', node.title)
    }
  }
  return {el, update}
}

function createFeed(cam: Camera, street: string, choose: () => void, activate: () => void) {
  const number = String(cam.number).padStart(2, '0')
  const from = t('From') + ' ' + t(cam.from)
  const label = 'CAM ' + number + ' · ' + street + ' · ' + from
  const tile = document.createElement('button')
  tile.className = 'feed'
  tile.innerHTML = '<canvas></canvas><span class="feed-id"></span><span class="feed-clock"></span><span class="feed-name"></span>'
  const canvas = tile.querySelector('canvas')!
  const context = canvas.getContext('2d', {alpha: false})!
  const time = tile.querySelector('.feed-clock')!
  const indicator = lamps(cam)
  const badge = tile.querySelector('.feed-id')!
  badge.textContent = 'CAM ' + number
  badge.append(indicator.el)
  tile.querySelector('.feed-name')!.textContent = street + ' · ' + from
  tile.onclick = activate

  const button = document.createElement('button')
  button.innerHTML = '<b></b><span><strong></strong><small></small></span>'
  button.querySelector('b')!.textContent = number
  button.querySelector('strong')!.textContent = street
  button.querySelector('small')!.textContent = from
  const status = lamps(cam)
  button.append(status.el)
  button.title = label
  button.setAttribute('aria-label', label)
  button.onclick = choose

  // Keep overlays separate from the raw video. Percentages track the same
  // sensor coordinates in a tile, a focused feed and the expanded panel.
  const boxes = document.createElement('div')
  boxes.className = 'detection-boxes'
  boxes.ariaHidden = 'true'
  const count = document.createElement('span')
  count.className = 'feed-count'
  const total = document.createElement('b')
  const unit = document.createElement('span')
  count.append(createElement(ScanLine),total,unit)
  const compact = document.createElement('em')
  compact.className = 'picker-count'
  button.insertBefore(compact,status.el)
  tile.append(boxes,count)
  compact.hidden = count.hidden = true

  return {cam, tile, button, context, label,
    showDetections(items?: Detection[]) {
      if (!items && count.hidden) return
      if (count.hidden || !items) compact.hidden = count.hidden = !items
      const size = items?.length ?? 0
      const noun = t(size === 1 ? 'vehicle' : 'vehicles')
      const description = label + (items ? ' · ' + size + ' ' + noun : '')
      if (button.ariaLabel !== description) button.ariaLabel = description
      const title = description + (tile.title === label ? '' : ' · ' + tile.title)
      if (tile.ariaLabel !== title) tile.ariaLabel = title
      if (items && total.textContent !== String(size)) {
        compact.textContent = total.textContent = String(size)
        unit.textContent = noun
      }
      while (boxes.childElementCount > (tile.hidden ? 0 : size)) boxes.lastChild!.remove()
      if (tile.hidden) return
      items?.forEach(({vehicleId,box}, i) => {
        const rect = (boxes.children.item(i) ?? boxes.appendChild(document.createElement('i'))) as HTMLElement
        if (rect.dataset.vehicle !== String(vehicleId)) rect.dataset.vehicle = String(vehicleId)
        rect.style.cssText = `left:${100*box.x/W}%;top:${100*box.y/H}%;width:${100*box.width/W}%;height:${100*box.height/H}%`
      })
    },
    update(signal: Signal, stamp: string) {
      if (time.textContent !== stamp) time.textContent = stamp
      indicator.update(signal)
      status.update(signal)
    },
    background: undefined as HTMLCanvasElement | undefined}
}

export class CameraPanel {
  private view: View
  private changed: () => void
  private panel = byId('camera-panel')
  private junction = byId('camera-junction') as HTMLSelectElement
  private feeds: ReturnType<typeof createFeed>[] = []
  private selected = 1
  private grid = false
  private large = false
  private detecting = false
  private mode?: Lighting
  private road?: ImageData
  private lastTick = -1
  private lastFraction = -1

  constructor(view: View, changed: () => void) {
    this.view = view
    onRendererChange(() => this.invalidate())
    this.changed = changed
    byId('cameras').onclick = () => this.toggle()
    byId('detections').onclick = byId('camera-detections').onclick = () => {
      this.detecting = !this.open || !this.detecting
      if (!this.open) this.toggle()
      else {
        this.syncDetections()
        this.changed()
      }
    }
    byId('camera-close').onclick = () => this.toggle()
    byId('camera-size').onclick = () => this.expand()
    byId('camera-grid').onclick = () => this.choose(this.selected, !this.grid)
    this.junction.onchange = () => this.setJunction(Number(this.junction.value))
    view.openCamera = cam => this.show(cam.junction, cam.number, false)
  }

  get open() { return !this.panel.hidden }

  private syncDetections() {
    const pressed = String(this.open && this.detecting)
    byId('detections').ariaPressed = byId('camera-detections').ariaPressed = pressed
    this.invalidate()
  }

  restore(params: URLSearchParams) {
    const camera = params.get('camera')
    if (camera !== 'grid' && !/^[1-4]$/.test(camera ?? '')) return
    this.detecting = params.get('detections') === '1'
    const id = Number(params.get('junction')) - 1
    this.show(this.view.sim.network.junctions[id]?.id ?? 0, Number(camera) || 1, camera === 'grid', false)
  }

  writeURL(params: URLSearchParams) {
    if (!this.open) return
    params.set('camera', this.grid ? 'grid' : String(this.selected))
    if (this.detecting) params.set('detections', '1')
    if (!this.junction.hidden) params.set('junction', String(Number(this.junction.value) + 1))
  }

  toggle() {
    if (!this.open) {
      const id = this.view.selected >= 0 ? this.view.selected : Number(this.junction.value)
      this.show(id, this.selected, this.grid)
      return
    }
    if (this.large) this.expand()
    document.body.classList.remove('camera-open', 'show-panel')
    byId('cameras').ariaPressed = 'false'
    this.panel.hidden = true
    this.syncDetections()
    this.view.cameras = []
    byId('camera-feeds').replaceChildren()
    byId('camera-picker').replaceChildren()
    this.feeds = []
    this.road = undefined
    this.changed()
  }

  escape() {
    if (this.large) this.expand()
    else this.toggle()
  }

  private expand() {
    this.large = document.body.classList.toggle('camera-large')
    action('camera-size', this.large ? 'Show map and cameras' : 'Expand cameras', this.large ? Minimize : Maximize)
    this.layout()
  }

  setJunction(id: number) {
    if (!this.open || this.feeds[0]?.cam.junction === id) return
    this.show(id, this.selected, this.grid)
  }

  change() {
    this.road = undefined
    this.feeds = []
    this.junction.replaceChildren()
    this.selected = 1
    if (this.open) this.show(0, 1, this.grid, false)
  }

  private show(id: number, selected: number, grid: boolean, notify = true) {
    const net = this.view.sim.network
    this.panel.hidden = false
    this.syncDetections()
    document.body.classList.remove('show-panel')
    document.body.classList.add('camera-open')
    byId('cameras').ariaPressed = 'true'
    if (this.feeds[0]?.cam.junction !== id) {
      this.junction.hidden = net.junctions.length === 1
      this.junction.replaceChildren(...net.junctions.map(j => new Option(t('Junction') + ' ' + (j.id + 1), String(j.id))))
      this.junction.value = String(id)
      this.feeds = this.view.mounts[id].map(cam => {
        const name = net.scenario.site?.[cam.axis].name ?? (cam.axis === 'avenue' ? net.scenario.name : t('Cross street'))
        const choose = () => this.choose(cam.number, false)
        return createFeed(cam, name, choose, () => this.grid ? choose() : this.expand())
      })
      byId('camera-feeds').replaceChildren(...this.feeds.map(f => f.tile))
      byId('camera-picker').replaceChildren(...this.feeds.map(f => f.button))
      if (this.view.selected >= 0 && this.view.selected !== id) this.view.select(-1)
      this.view.centerJunction(id)
    }
    this.choose(selected, grid, notify)
  }

  private choose(number: number, grid: boolean, notify = true) {
    this.grid = grid
    this.selected = this.feeds[number - 1]?.cam.number ?? 1
    this.view.cameras = grid ? this.feeds.map(f => f.cam) : [this.feeds[this.selected - 1].cam]
    this.panel.classList.toggle('grid', grid)
    byId('camera-grid').ariaPressed = String(grid)
    action('camera-grid', grid ? 'Single camera' : 'All cameras', grid ? Square : LayoutGrid)
    this.layout()
    if (notify) this.changed()
  }

  private layout() {
    const width = this.grid && !this.large ? W / 2 : W
    for (const {tile, context, button, cam, label} of this.feeds) {
      const active = !this.grid && cam.number === this.selected
      tile.hidden = !this.grid && !active
      button.ariaPressed = String(active)
      tile.title = this.grid ? label : t(this.large ? 'Show map and cameras' : 'Expand cameras')
      tile.setAttribute('aria-label', this.grid ? label : label + ' · ' + tile.title)
      if (!tile.hidden && context.canvas.width !== width) {
        context.canvas.width = width
        context.canvas.height = width * H / W
      }
    }
    this.invalidate()
  }

  invalidate() { this.lastTick = -1 }

  draw(fraction: number, stamp: string, traffic: FleetPose[]) {
    const {sim, images, mode} = this.view
    if (this.mode !== mode) {
      this.mode = mode
      this.road = undefined
      for (const feed of this.feeds) feed.background = undefined
      this.invalidate()
    }
    if (sim.ticks === this.lastTick && fraction === this.lastFraction) return
    this.lastTick = sim.ticks
    this.lastFraction = fraction
    const blink = sim.time % 0.8 < 0.4
    this.road ??= pavement(sim.network, images, mode)
    for (const feed of this.feeds) {
      const {cam, tile, context} = feed
      feed.update(sim.signals[cam.junction], stamp)
      if (tile.hidden) {
        feed.showDetections(this.detecting ? detectVehicles(cam,traffic,fraction,blink) : undefined)
        continue
      }
      feed.background ??= cameraScene(sim.network, cam, this.road, images, mode)
      feed.showDetections(renderFeed(context, feed.background, cam, traffic, mode, blink, fraction, this.detecting))
    }
  }
}
