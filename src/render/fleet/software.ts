import type { Context, Lighting } from '../terrain.ts'
import type { Instance, Lens } from './renderer.ts'
import type { Design } from './catalog.ts'
import { buildMesh } from './body.ts'
import { material as m, stride } from './mesh.ts'
import { W, H } from '../cameras.ts'
import { surface } from '../terrain.ts'

// Browsers with GPU acceleration disabled still draw the same mesh. Use flat
// shading, one sample per pixel and a smaller buffer for live camera frames.
function pack(model: Design) {
  const mesh = buildMesh(model)
  // Include details such as a tailgate-mounted spare in the camera handoff.
  let rear = Infinity
  for (let i=0; i<mesh.vertices.length; i+=stride) rear = Math.min(rear,mesh.vertices[i])
  return { rear, vertices: new Float32Array(mesh.vertices), faces: new Uint16Array(mesh.indices) }
}
const meshes = new Map<Design, ReturnType<typeof pack>>()
function packedMesh(model: Design) {
  let mesh = meshes.get(model)
  if (!mesh) { mesh = pack(model); meshes.set(model,mesh) }
  return mesh
}

export function renderedLength(model: Design) {
  return model.length/2 - packedMesh(model).rear
}

let buffer: Context, pixels: ImageData
let owners: Uint32Array
let depth = new Float32Array(0)
let points = new Float32Array(0)

function shade(rgb: number, intensity: number) {
  return 0xff000000 | (Math.min(255,(rgb & 255)*intensity)<<16) |
    (Math.min(255,((rgb>>8)&255)*intensity)<<8) | Math.min(255,(rgb>>16)*intensity)
}

export function software(c: Context, vehicles: Instance[], mode: Lighting, camera?: Lens, capture = false) {
  const live = camera && 'junction' in camera
  const w = live ? W/2 : c.canvas.width, h = live ? H/2 : c.canvas.height
  if (!buffer || pixels.width!==w || pixels.height!==h) {
    buffer = surface(w,h)
    pixels = buffer.createImageData(w,h)
  }
  // A visible software feed can record IDs while shading. Avoid projecting
  // every mesh a second time for its overlay.
  const ids = live && capture ? (owners ??= new Uint32Array(w*h)) : undefined
  rasterize(new Uint32Array(pixels.data.buffer), w, h, vehicles, camera, mode, ids)
  buffer.putImageData(pixels,0,0)
  c.save()
  c.resetTransform()
  c.drawImage(buffer.canvas,0,0,c.canvas.width,c.canvas.height)
  c.restore()
  return ids
}

// Use exactly the live software camera's sample positions and depth test.
// Index zero belongs to the background. Consume before the next camera pass.
export function rasterizeOwners(vehicles: Instance[], camera: Lens) {
  owners ??= new Uint32Array(W/2 * H/2)
  rasterize(owners, W/2, H/2, vehicles, camera, 'owners')
  return owners
}

function rasterize(image: Uint32Array, w: number, h: number, vehicles: Instance[],
    camera: Lens | undefined, mode: Lighting | 'owners', ids?: Uint32Array) {
  if (depth.length < w*h) depth = new Float32Array(w*h)
  image.fill(0)
  ids?.fill(0)
  depth.fill(-Infinity,0,w*h)
  const ambient = mode==='day' ? 1 : mode==='sunset' ? 0.71 : 0.34
  for (const [vehicleIndex,v] of vehicles.entries()) {
    const {model, color, angle, steer = 0} = v
    const {vertices:p,faces:f} = packedMesh(model)
    if (points.length < p.length) points = new Float32Array(p.length)
    const u = Math.cos(angle), r = Math.sin(angle)
    const sin = Math.sin(steer), cos = Math.cos(steer)
    const tireTop = Math.fround(2 * model.radius)
    for (let i=0;i<p.length;i+=stride) {
      let x = p[i], y = p[i+1]
      const z = p[i+2], mat = p[i+6]
      // Match vehicle.vert. Rotate each front wheel around its own hub
      // before placing the body in the street. The cached mesh stays neutral.
      if (steer && x > 0 && z <= tireTop && (mat === m.rim || mat === m.rubber)) {
        const hub = Math.sign(y) * model.hubOffset
        const dx = x - model.frontAxle, dy = y - hub
        x = model.frontAxle + dx * cos - dy * sin
        y = hub + dx * sin + dy * cos
      }
      if (camera) {
        const {dx,dy,lens} = camera
        const a = v.x-camera.x+x*u-y*r, b = v.y-camera.y+x*r+y*u
        const t = a*dx+b*dy, height = lens.height-z
        const inv = 1/Math.max(0.3,t*lens.cos+height*lens.sin)
        const scale = inv*lens.focal*w/W
        points[i] = w/2 + (b*dx-a*dy)*scale
        points[i+1] = h/2 + (height*lens.cos-t*lens.sin)*scale
        points[i+2] = inv
      } else {
        points[i] = w*(0.5+x/(model.length+1))
        points[i+1] = h*(0.5+y/(model.width+1))
        points[i+2] = z
      }
    }
    const colors = mode === 'owners' ? undefined : [color,0x1a2128,0xb7c1c9,0x1a3041,0x3b536b,0x20242b,0x141419,0xa3a6aa,
      0xffffed,v.braking ? 0xff2821 : 0x99101c,0xffa621,0xe5e2d4,0x15181b,0xe2e4e1,0,0xffbb44,0x1d2735,0x20232b,0xe11919,
      v.braking ? 0xff2421 : 0x3d0f11,0,0x16d4bc,0xf34d92,0x375fc5,0xffffff,0xffcd29,0xffb63b]
    for (let j=0;j<f.length;j+=3) {
      const a=f[j]*stride, b=f[j+1]*stride, d=f[j+2]*stride
      // Many small faces of distant vehicles fall between sample columns.
      const ax=points[a], bx=points[b], cx=points[d]
      const left=Math.max(0,Math.ceil(Math.min(ax,bx,cx))), right=Math.min(w-1,Math.max(ax,bx,cx))
      if (right<left) continue
      const ay=points[a+1], by=points[b+1], cy=points[d+1]
      const top=Math.max(0,Math.ceil(Math.min(ay,by,cy))), bottom=Math.min(h-1,Math.max(ay,by,cy))
      if (bottom<top) continue
      const area=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax)
      if (Math.abs(area)<0.0001) continue
      const mat=p[a+6]
      if (mat===m.blinker && p[a+1]*v.indicator<=0) continue
      let paint = vehicleIndex+1
      if (colors) {
        const lamp = mat===m.headlight || mat===m.blinker || mat===m.brake || mat===m.tail || mat===m.display
        let light=ambient*(0.47+Math.abs(p[a+5])*0.53+Math.abs(p[a+3])*0.18)
        if (mat===m.rim) light *= 0.74+0.6*Math.cos(38*p[a+7]+6*v.roll)
        paint = shade(colors[mat],lamp ? 1 : light)
      }
      for(let y=top;y<=bottom;y++) for(let x=left;x<=right;x++) {
        const s=((x-ax)*(cy-ay)-(y-ay)*(cx-ax))/area
        const t=((y-ay)*(bx-ax)-(x-ax)*(by-ay))/area
        if(s<0 || t<0 || s+t>1) continue
        const z=(1-s-t)*points[a+2]+s*points[b+2]+t*points[d+2]
        const index=y*w+x
        if(z>depth[index]) {
          depth[index]=z
          image[index]=paint
          if (ids) ids[index]=vehicleIndex+1
        }
      }
    }
  }
}
