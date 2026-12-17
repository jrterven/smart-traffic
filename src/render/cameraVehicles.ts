import { cameraDepth, H, project, W } from './cameras.ts'
import type { Camera } from './cameras.ts'
import { detectVisible } from './detections.ts'
import { glow } from './terrain.ts'
import type { Context, Lighting } from './terrain.ts'
import { cameraInstance, type FleetPose } from './fleet/traffic.ts'
import { renderFleet } from './fleet/renderer.ts'
import type { Instance } from './fleet/renderer.ts'

export function renderFeed(c: Context, background: HTMLCanvasElement, camera: Camera, traffic: FleetPose[],
    mode: Lighting, blink: boolean, fraction: number, detecting = false) {
  c.setTransform(c.canvas.width / W, 0, 0, c.canvas.height / H, 0, 0)
  c.drawImage(background, 0, 0, W, H)
  const visible: FleetPose[] = []
  const instances: Instance[] = []
  for (const pose of traffic) {
    const depth = cameraDepth(camera, pose)
    if (depth === undefined) continue
    const instance = cameraInstance(pose, fraction, blink)
    if (detecting) visible.push(pose)
    instances.push(instance)
    if (mode !== 'day' && depth > 5) {
      const {x,y,angle,model} = instance
      // Foreshorten each pool of light along the vehicle's projected axes.
      const u = Math.cos(angle), r = Math.sin(angle)
      const at = (d: number, offset: number) => project(camera, x+u*d-r*offset, y+r*d+u*offset)
      const reach = 4.5 + Math.min(10, pose.vehicle.speed)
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
  const owners = renderFleet(c,instances,mode,camera,detecting)
  if (detecting) return detectVisible(camera,visible,fraction,blink,owners)
}
