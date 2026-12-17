// Browser-only fixtures. Keep the canvases free of fonts, time-dependent
// overlays and system controls so the same PNGs work on macOS and Linux.
import { catalog } from '../../src/render/fleet/catalog.ts'
import { renderFleet } from '../../src/render/fleet/renderer.ts'
import type { Instance } from '../../src/render/fleet/renderer.ts'
import { surface } from '../../src/render/terrain.ts'
import { drawVehicle } from '../../src/render/vehicles.ts'
import { cameraTraffic } from '../../src/render/cameras.ts'
import { coordinates } from '../../src/sim/network.ts'
import { TrafficSimulation } from '../../src/sim/simulation.ts'

function studio(vehicle: Instance) {
  const frame = surface(1280, 720)
  frame.fillStyle = '#677681'
  frame.fillRect(0,0,1280,720)
  const pitch = 0.26
  const lens = {height:1.2 + 12 * Math.tan(pitch), sin:Math.sin(pitch), cos:Math.cos(pitch), focal:1680}
  renderFleet(frame, [vehicle], 'day', {x:-12, y:0, dx:1, dy:0, lens})
  return frame.canvas
}

const pose = {x:0, y:0, angle:0, roll:0, color:0x1979bc, indicator:0, braking:false}

export function indicators() {
  const trucks = catalog.filter(model => model.kind === 'truck')
  const sheet = surface(1040, trucks.length * 144)
  for (const [row, model] of trucks.entries()) {
    for (const indicator of [-1, 1]) {
      const image = studio({...pose, model, indicator, braking:true})
      sheet.drawImage(image, 380, 476, 520, 144, indicator === -1 ? 0 : 520, row*144, 520, 144)
    }
  }
  return sheet.canvas.toDataURL()
}

export function steering() {
  const sheet = surface(3*292, 240)
  const model = catalog.find(d => d.name === 'Chevrolet Spark')!
  for (const [i, steer] of [-0.45, 0, 0.45].entries()) {
    const image = studio({...pose, model, angle:2.4, steer})
    sheet.drawImage(image, 520, 412, 292, 240, i*292, 0, 292, 240)
  }
  return sheet.canvas.toDataURL()
}

export function crossings() {
  const sim = new TrafficSimulation('cerro-blanco-fray-luis', {seed:42})
  const sheet = surface(600, 400)
  // Each row compares the same approach 150 ms before entry and at entry.
  for (const [row, [id, tick]] of [[9,215], [0,642]].entries()) {
    for (const column of [0,1]) {
      while (sim.ticks < tick - (1-column)*3) sim.step()
      const car = cameraTraffic(sim,1).find(p => p.vehicle.id === id)!
      const {lane} = car.vehicle
      const bar = coordinates(lane,lane.stops[0].at)
      const tile = surface(300,200)
      tile.fillStyle = '#3c4349'
      tile.fillRect(0,0,300,200)
      tile.translate(230,100)
      tile.scale(72,72)
      tile.fillStyle = '#fcf6e3'
      tile.fillRect(0,-2,0.43,4)
      tile.rotate(-bar.angle)
      tile.translate(-bar.x,-bar.y)
      drawVehicle(tile,car,false,false)
      sheet.drawImage(tile.canvas,column*300,row*200)
    }
  }
  return sheet.canvas.toDataURL()
}
