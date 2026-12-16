import { DT } from '../sim/signals.ts'
import { H, project, W } from './cameras.ts'
import type { Camera, VehiclePose } from './cameras.ts'
import { glow } from './terrain.ts'
import type { Context, Lighting } from './terrain.ts'
import { turnIndicator } from './vehicles.ts'
import { appearance } from './fleet/catalog.ts'
import { renderFleet } from './fleet/renderer.ts'
import type { Instance } from './fleet/renderer.ts'

export function renderFeed(c: Context, background: HTMLCanvasElement, camera: Camera, traffic: VehiclePose[],
    mode: Lighting, blink: boolean, fraction: number) {
  c.setTransform(c.canvas.width / W, 0, 0, c.canvas.height / H, 0, 0)
  c.drawImage(background, 0, 0, W, H)
  const visible: Instance[] = []
  const {near, far, focal, cos, sin, height} = camera.lens
  for (const pose of traffic) {
    const dx = pose.x-camera.x, dy = pose.y-camera.y
    const depth = dx*camera.dx + dy*camera.dy
    // Allow for a tall vehicle entering the bottom edge of the frame.
    const margin = pose.vehicle.length / 2 + 1.5
    if (depth < Math.max(1, near * 0.55 - margin) || depth > far + margin) continue
    const halfWidth = W / 2 * ((depth + margin) * cos + height * sin) / focal
    if (Math.abs(dy*camera.dx-dx*camera.dy) > halfWidth + margin) continue
    const {vehicle:v,x,y,angle} = pose
    const {model,color} = appearance(v)
    const roll = (v.distance - (1-fraction)*v.speed*DT) / model.radius
    let steer = 0
    if (v.turn) {
      const arc = v.turn.radius*Math.PI/2
      const distance = v.previous+(v.position-v.previous)*fraction-v.turn.start
      const amount = Math.max(0,Math.min(1,distance/2,(arc-distance)/2))
      steer = (v.turn.side==='left' ? -1 : 1)*amount*Math.min(0.49,Math.atan(model.wheelbase/v.turn.radius))
    }
    visible.push({model,color,x,y,angle,roll,steer,braking:v.braking,indicator:turnIndicator(v,blink)})
    if (mode !== 'day' && depth > 5) {
      // Foreshorten each pool of light along the vehicle's projected axes.
      const u = Math.cos(angle), r = Math.sin(angle)
      const at = (d: number, offset: number) => project(camera, x+u*d-r*offset, y+r*d+u*offset)
      const reach = 4.5 + Math.min(10, v.speed)
      for (const side of [-0.6,0.6]) {
        const d = model.length/2 + reach*0.28
        const [px,py] = at(d,side), [fx,fy] = at(d-1,side), [sx,sy] = at(d,side+1.35)
        c.save()
        c.transform((fx-px)*reach*0.87, (fy-py)*reach*0.87, sx-px, sy-py, px, py)
        glow(c,0,0,1,'#fff3ce',0.43)
        c.restore()
      }
    }
  }
  renderFleet(c,visible,mode,camera)
}
