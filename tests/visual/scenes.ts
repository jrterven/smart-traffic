// Browser-only fixtures. Keep the canvases free of fonts, time-dependent
// overlays and system controls so the same PNGs work on macOS and Linux.
import { catalog, qrobus, transitBlue } from '../../src/render/fleet/catalog.ts'
import { renderFleet } from '../../src/render/fleet/renderer.ts'
import type { Instance } from '../../src/render/fleet/renderer.ts'
import { surface } from '../../src/render/terrain.ts'
import { drawVehicle } from '../../src/render/vehicles.ts'
import { camerasAt, cameraTraffic } from '../../src/render/cameras.ts'
import { renderFeed } from '../../src/render/cameraVehicles.ts'
import { detectVehicles } from '../../src/render/detections.ts'
import { coordinates } from '../../src/sim/network.ts'
import { TrafficSimulation } from '../../src/sim/simulation.ts'

function studio(vehicle: Instance, focal = 1680) {
  const frame = surface(1280, 720)
  frame.fillStyle = '#677681'
  frame.fillRect(0,0,1280,720)
  const pitch = 0.26
  const lens = {height:1.2 + 12 * Math.tan(pitch), sin:Math.sin(pitch), cos:Math.cos(pitch), focal}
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

export function transit() {
  const sheet = surface(1040, 560)
  sheet.fillStyle = '#677681'
  sheet.fillRect(0,0,1040,560)
  // The overhead view uses a bus from the seeded simulation.
  const sim = new TrafficSimulation('cerro-blanco-fray-luis', {seed:42})
  const bus = cameraTraffic(sim,1).find(p=>p.vehicle.kind==='bus')!
  const map = surface(412,124)
  map.fillStyle = '#3c4349'
  map.fillRect(0,0,412,124)
  map.translate(206,62)
  map.scale(34,34)
  drawVehicle(map,{...bus,x:0,y:0,angle:0},false,false)
  for (const [i,angle] of [2.36,-.65].entries()) {
    const image = studio({...pose, model:qrobus, color:transitBlue, angle, braking:i===1, indicator:i},1060)
    sheet.drawImage(image,0,0,1280,720,i*520,267,520,293)
  }
  sheet.drawImage(studio({...pose, model:qrobus, color:transitBlue, angle:Math.PI},906),365,125,550,550,110,0,280,280)
  sheet.drawImage(map.canvas,560,82)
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

// Independently check which arrivals actually affect the camera pixels.
// Removing a fully hidden car must leave the image identical.
export function occlusion() {
  const sim = new TrafficSimulation('cerro-blanco-fray-luis',{seed:42})
  const cam = camerasAt(sim.network,0)[3]
  const frame = surface(640,360)
  const background = surface(640,360)
  background.fillRect(0,0,640,360)
  return [[21,87],[22,87],[24,75]].map(([seconds,id]) => {
    while (sim.time < seconds) sim.step()
    const poses = cameraTraffic(sim,1)
    const blink = sim.time % 0.8 < 0.4
    const captured = renderFeed(frame,background.canvas,cam,poses,'day',blink,1,true)!
    const all = frame.getImageData(0,0,640,360).data
    const remaining = poses.filter(p => p.vehicle.id !== id)
    renderFeed(frame,background.canvas,cam,remaining,'day',blink,1)
    const without = frame.getImageData(0,0,640,360).data
    const changed = all.some((value,i) => value !== without[i])
    const detected = captured.some(d => d.vehicleId === id)
    return {changed, detected, captured, headless:detectVehicles(cam,poses,1,blink)}
  })
}
