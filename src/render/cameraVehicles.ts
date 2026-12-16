import { models } from '../sim/simulation.ts'
import { H, project, W } from './cameras.ts'
import type { Camera, Pixel, VehiclePose } from './cameras.ts'
import { face } from './cameraScene.ts'
import { glow } from './terrain.ts'
import type { Context, Lighting } from './terrain.ts'
import { paintColor, turnIndicator } from './vehicles.ts'

function shade(color: string, value: number) {
  const rgb = parseInt(color.slice(1), 16)
  const channel = (v: number) => Math.round((v & 255) * (1 - Math.abs(value)) + Math.max(0,value) * 255)
  return 'rgb(' + channel(rgb >> 16) + ',' + channel(rgb >> 8) + ',' + channel(rgb) + ')'
}

function body(c: Context, camera: Camera, pose: VehiclePose, mode: Lighting, blink: boolean) {
  const {vehicle: v, x, y, angle} = pose
  const {kind, paint} = v
  const length = models[kind].length / 2, w = models[kind].width / 2
  const u = Math.cos(angle), r = Math.sin(angle)
  const q = (a: number, b: number, z: number): Pixel => project(camera, x + u*a - r*b, y + r*a + u*b, z)
  const along = u*(camera.x-x) + r*(camera.y-y)
  const across = u*(camera.y-y) - r*(camera.x-x)
  const side = across > 0 ? 1 : -1
  const end = along > 0 ? 1 : -1
  const front = end === 1
  const truck = kind === 'truck', bus = kind === 'bus', large = bus || truck
  const dark = mode !== 'day'
  const shadeLevel = mode === 'night' ? -0.44 : dark ? -0.19 : 0
  const base = paintColor(kind,paint)
  const cab = truck ? (paint > 0.5 ? '#c93b33' : '#d3d8db') : base
  const lampSide = turnIndicator(v, blink)
  const waist = large ? 1.18 : kind === 'car' ? 0.83 : 0.97
  const roof = {car:1.48, suv:1.78, van:2.32, bus:3.15, truck:2.83}[kind]
  const facing = end * length
  const metal = shade(cab, shadeLevel)
  const flip = Math.abs(across) > w
  function flank(a: number, b: number, bottom: number, top: number, color: string, width = w) {
    const y = side * width
    face(c, color, q(a,y,bottom), q(b,y,bottom), q(b,y,top), q(a,y,top))
  }
  function panel(a: number, b: number, bottom: number, top: number, color: string, x = facing) {
    face(c, color, q(x,a,bottom), q(x,b,bottom), q(x,b,top), q(x,a,top))
  }
  function lid(a: number, b: number, half: number, z: number, color: string | CanvasGradient, k = 0.11) {
    face(c, color, q(a+k,-half,z), q(b-k,-half,z), q(b,-half+k,z), q(b,half-k,z),
      q(b-k,half,z), q(a+k,half,z), q(a,half-k,z), q(a,-half+k,z))
  }
  function lacquer(a: number, b: number, z: number) {
    const paint = c.createLinearGradient(...q(a,-w,z), ...q(b,w,z))
    paint.addColorStop(0, shade(cab, shadeLevel - 0.16))
    paint.addColorStop(0.3, shade(cab, shadeLevel + 0.16))
    paint.addColorStop(0.65, metal)
    paint.addColorStop(1, shade(cab, shadeLevel - 0.22))
    return paint
  }
  // Chassis and beveled belt line.
  const corner = large ? 0.09 : 0.18
  const edge = w - corner
  if (flip) {
    flank(-length+corner,length-corner,0.18,waist,shade(cab, shadeLevel-0.22))
    flank(-length+corner,length-corner,0.19,0.32,'#14181e')
    flank(-length+corner,length-corner,waist-0.1,waist,shade(cab,shadeLevel-0.06))
    for (const e of [-1,1]) {
      face(c, shade(cab,shadeLevel-0.15), q(e*length,side*edge,0.23),q(e*(length-corner),side*w,0.2),
        q(e*(length-corner),side*w,waist),q(e*length,side*edge,waist))
    }
    const tire = large ? 0.49 : 0.34
    const axle = length - (bus ? 2.25 : truck ? 1.22 : 0.89)
    for (const a of truck ? [axle,-axle,-axle+1.1] : [-axle,axle]) {
      for (const [scale,color] of [[1.09,'#0e1013'],[0.67,'#8a8f92'],[0.53,'#383b40'],[0.3,'#adb1b3']] as const) {
        const ring: Pixel[] = []
        for (let k = 0; k < 12; k++) {
          const theta = Math.PI*k/6
          ring.push(q(a + Math.cos(theta)*tire*scale, side*w, tire + Math.sin(theta)*tire*scale))
        }
        face(c, color, ...ring)
      }
    }
  }
  if (Math.abs(along) > length) {
    panel(-edge, edge, 0.22, waist, shade(cab, shadeLevel-0.17))
    panel(-edge, edge, 0.23, 0.34, '#1e242b')
    panel(-edge, edge, waist-0.08, waist, metal)
    if (front) {
      panel(-0.52,0.52,0.5,waist-0.08,'#1d2127')
      panel(-0.47,0.47,waist-0.14,waist-0.12,'#a3aaac')
      panel(-0.08,0.08,waist-0.25,waist-0.16,'#adb3bd')
      panel(-0.68,0.68,0.3,0.42,'#14191f')
    }
    panel(-0.225,0.225,0.39,0.51,dark ? '#99978a' : '#ecebdc')
    for (const s of [-1,1]) {
      const on = s === lampSide
      const light = on ? '#ffad27' : front ? '#f6f8ed' : v.braking ? '#ff3c29' : '#ad1b19'
      panel(s*0.5, s*(edge+0.03), waist-0.32, waist-0.1,'#31343b')
      panel(s*0.52, s*edge, waist-0.28, waist-0.14, light)
      if (on || (front ? dark : v.braking || dark)) {
        const a = q(facing,s*0.66,waist-0.21)
        glow(c, ...a, Math.abs(a[0]-q(facing,0,waist-0.21)[0])*1.42, light, 0.86)
      }
    }
  }
  lid(-length,length,w,waist,lacquer(-length,length,waist),corner)
  const nose = length - (large ? 0.04 : kind === 'van' ? 0.54 : 0.98)
  const tail = truck ? length-2.04 : -length + (kind === 'car' ? 0.53 : 0.14)
  const roofFront = nose - (large ? 0.33 : kind === 'van' ? 0.72 : 0.91)
  const roofBack = tail + (kind === 'car' ? 0.68 : kind === 'suv' ? 0.5 : 0.06)
  const rw = w - (large ? 0.06 : 0.19)
  if (!large) {
    for (const s of [-1,1]) {
      face(c,shade(cab,shadeLevel+0.18),q(nose,s*0.4,waist),q(length-0.15,s*0.52,waist),
        q(length-0.21,s*0.68,waist),q(nose,s*0.72,waist))
    }
  }
  function cargo() {
    const back = -length, f = length-2.12
    if (flip) {
      flank(back,f,0.96,3.36,shade(base,shadeLevel-0.21))
      flank(back,f,1,1.16,'#525863')
    }
    const wall = front ? f : back
    panel(-w,w,0.96,3.36,shade(base,shadeLevel-0.1),wall)
    panel(-w,w,3.25,3.36,'#85888a',wall)
    if (!front) {
      panel(-0.026,0.026,1,3.32,'#696e72',back)
      for (const side of [-1,1]) panel(side*0.54,side*0.6,1.12,3.06,'#676e75',back)
    }
    lid(back,f,w,3.36,shade(base,shadeLevel+0.1),0.01)
    for (let a=back+0.18; a<f; a+=0.34) lid(a,a+0.04,w-0.09,3.37,'#30364033',0)
  }
  if (truck && front) cargo()
  // Sloped glass, door pillars, mirrors and the roof are separate surfaces.
  const foot = front ? nose : tail
  const top = front ? roofFront : roofBack
  const glassWidth = w - 0.08
  if ((front && along > roofFront) || (!front && along < roofBack)) {
    const glass = c.createLinearGradient(...q(top,0,roof), ...q(foot,0,waist))
    glass.addColorStop(0, dark ? '#253349' : '#405064')
    glass.addColorStop(0.28, dark ? '#162436' : '#69859b')
    glass.addColorStop(0.58, dark ? '#0b1425' : '#192733')
    glass.addColorStop(1, '#0c131a')
    face(c,glass,q(foot,-glassWidth,waist),q(foot,glassWidth,waist),q(top,rw,roof),q(top,-rw,roof))
    face(c,'#e4f5ff29',q(foot,-glassWidth*0.85,waist),q(foot,-glassWidth*0.45,waist),
      q(top,rw*0.58,roof),q(top,rw*0.25,roof))
    panel(-glassWidth,glassWidth,waist,waist+0.065,'#16202a',foot)
    if (bus && front) {
      panel(-1,1,2.45,2.82,'#15191f',nose-0.24)
      for (let i=0;i<9;i++) panel(-0.7+i*0.155,-0.6+i*0.155,2.57,2.69,'#ffad5799',nose-0.24)
    }
  }
  if (Math.abs(across) > rw) {
    const a = side*glassWidth, b = side*rw
    face(c,'#192634',q(tail,a,waist),q(nose,a,waist),q(roofFront,b,roof),q(roofBack,b,roof))
    const panes = bus ? 8 : truck ? 1 : kind === 'van' ? 3 : 2
    for (let i = 0; i <= panes; i++) {
      const t = i / panes
      const lo = tail + t * (nose-tail), hi = roofBack + t * (roofFront-roofBack)
      face(c, i && i < panes ? '#0d161d' : metal, q(lo-0.05,a,waist),q(lo+0.05,a,waist),
        q(hi+0.05,b,roof),q(hi-0.05,b,roof))
    }
  }
  for (const s of [-1,1]) {
    const mirror = q(nose - 0.19,s*(w+0.08),waist+0.08)
    const size = Math.abs(q(nose-0.19,s*(w+0.08),waist+0.27)[1]-mirror[1])
    c.fillStyle = '#262c32'
    c.beginPath()
    c.ellipse(...mirror, size*0.79, size*0.49, 0, 0, 2*Math.PI)
    c.fill()
  }
  lid(roofBack,roofFront,rw,roof,shade(cab,shadeLevel+0.13))
  lid(roofBack+0.1,roofFront-0.1,rw-0.07,roof, bus ? shade('#fffdf0',shadeLevel) : lacquer(roofBack,roofFront,roof))
  if (kind === 'suv') lid(roofFront-1.25, roofFront-0.21, rw-0.16, roof+0.015, '#2b3946')
  if (bus) for (const a of [-3.2,0,3.2]) {
    lid(a-0.88,a+0.88,0.68,roof+0.04,'#595f63')
    lid(a-0.82,a+0.82,0.6,roof+0.12,dark ? '#76787c' : '#dadad4')
    for (let i=0;i<5;i++) lid(a-0.52+i*0.22,a-0.42+i*0.22,0.39,roof+0.14,'#535961',0.02)
  }
  if (truck && !front) cargo()
}

export function renderFeed(c: Context, background: HTMLCanvasElement, camera: Camera, traffic: VehiclePose[],
    mode: Lighting, blink: boolean) {
  c.setTransform(c.canvas.width / W, 0, 0, c.canvas.height / H, 0, 0)
  c.drawImage(background, 0, 0, W, H)
  const visible = []
  const {near, far, focal, cos, sin, height} = camera.lens
  for (const pose of traffic) {
    const dx = pose.x-camera.x, dy = pose.y-camera.y
    const depth = dx*camera.dx + dy*camera.dy
    // Allow for a tall vehicle entering the bottom edge of the frame.
    const margin = pose.vehicle.length / 2 + 1.5
    if (depth < Math.max(1, near * 0.55 - margin) || depth > far + margin) continue
    const halfWidth = W / 2 * ((depth + margin) * cos + height * sin) / focal
    if (Math.abs(dy*camera.dx-dx*camera.dy) > halfWidth + margin) continue
    visible.push({pose,depth})
    const v = pose.vehicle
    const u = Math.cos(pose.angle), r = Math.sin(pose.angle)
    const at = (d: number, offset: number) => project(camera, pose.x+u*d-r*offset, pose.y+r*d+u*offset)
    const a = v.length/2, b = models[v.kind].width/2
    face(c, '#10111662', at(-a,-b),at(a,-b),at(a+0.28,b+0.39),at(-a+0.28,b+0.39))
    face(c, '#07090d9e', at(-a,-b),at(a,-b),at(a,b),at(-a,b))
    if (mode !== 'day' && depth > 5) {
      // Foreshorten each pool of light along the vehicle's projected axes.
      const reach = 4.5 + Math.min(10, v.speed)
      for (const side of [-0.6,0.6]) {
        const d = a + reach*0.28
        const [x,y] = at(d,side), [fx,fy] = at(d-1,side), [sx,sy] = at(d,side+1.35)
        c.save()
        c.transform((fx-x)*reach*0.87, (fy-y)*reach*0.87, sx-x, sy-y, x, y)
        glow(c,0,0,1,'#fff3ce',0.43)
        c.restore()
      }
    }
  }
  visible.sort((a,b) => b.depth - a.depth)
  for (const {pose} of visible) body(c,camera,pose,mode,blink)
}
