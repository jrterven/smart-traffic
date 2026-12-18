/// <reference types="vite/client" />
import type { Context, Lighting } from '../terrain.ts'
import type { Camera } from '../cameras.ts'
import { H, W } from '../cameras.ts'
import { qrobus, type Design } from './catalog.ts'
import { buildMesh } from './body.ts'
import { material, stride } from './mesh.ts'
import { software } from './software.ts'
import vertex from './vehicle.vert?raw'
import fragment from './vehicle.frag?raw'

export type Lens = Pick<Camera, 'x' | 'y' | 'dx' | 'dy'> & {
  lens: Pick<Camera['lens'], 'height' | 'sin' | 'cos' | 'focal'>
}
export interface Instance {
  model: Design
  color: number
  x: number
  y: number
  angle: number
  roll: number
  steer?: number
  braking: boolean
  indicator: number
}

function upload(gl: WebGL2RenderingContext, d: Design) {
  const mesh = buildMesh(d)
  const count = mesh.indices.length
  mesh.patch(material.shadow,1,1,(u,v)=>[(u-.5)*(d.length+2.1),(v-.5)*(d.width+2.1),0])
  for (const e of [-1,1]) for (const s of [-1,1]) {
    let z = d.belt*0.785 - (e>0 && !d.square ? 0.098 : 0)
    if (d.tesla) z = d.pickup ? (e>0 ? .91 : 1.12) : d.height*(e>0 ? .47 : .573)
    mesh.patch(material.halo,1,1,()=>[e*(d.length/2-0.06),s*d.width*0.357,z])
  }
  const vao = gl.createVertexArray()
  gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(mesh.vertices),gl.STATIC_DRAW)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer())
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(mesh.indices),gl.STATIC_DRAW)
  const sizes = [3,3,1,2]
  let offset = 0
  for (const [i,n] of sizes.entries()) {
    gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(i,n,gl.FLOAT,false,stride*4,offset*4)
    offset += n
  }
  return {vao,count}
}

// One context for the whole application. Copy each frame to its 2D canvas
// immediately so the map, four cameras and inspection view share GPU meshes.
function pipeline(gl: WebGL2RenderingContext) {
  const program = gl.createProgram()!
  const types = Object.entries(material).map(([k,v])=>'const int MAT_'+k+' = '+v+';').join('\n')
  for (const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader,src.replace('// materials',types))
    gl.compileShader(shader)
    gl.attachShader(program,shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) {
    const log = gl.getAttachedShaders(program)?.map(s=>gl.getShaderInfoLog(s))
    throw new Error(log?.join(' ') || gl.getProgramInfoLog(program) || 'Vehicle shaders unavailable')
  }
  gl.useProgram(program)
  gl.enable(gl.DEPTH_TEST)
  gl.enable(gl.SCISSOR_TEST)
  gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
  const meshes = new Map<Design, ReturnType<typeof upload>>()
  const loc = (name: string) => gl.getUniformLocation(program,name)
  const eye = loc('eye'), view = loc('view'), scale = loc('scale'), pose = loc('pose')
  const color = loc('paint'), size = loc('size'), motion = loc('motion')
  const steering = loc('steering')
  const transit = loc('transit')
  const aero = loc('aero')
  return (c: Context, vehicles: Instance[], mode: Lighting, camera?: Lens) => {
    const {width,height} = c.canvas
    gl.viewport(0,0,width,height)
    gl.scissor(0,0,width,height)
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
    if (camera) {
      const {lens} = camera
      gl.uniform3f(eye,camera.x,camera.y,lens.height)
      gl.uniform4f(view,camera.dx,camera.dy,lens.sin,lens.cos)
      gl.uniform2f(scale,2*lens.focal/W,2*lens.focal/H)
    } else {
      const d = vehicles[0].model
      gl.uniform3f(eye,0,0,0)
      gl.uniform2f(scale,2/(d.length+1),2/(d.width+1))
    }
    const daylight = mode === 'day' ? 1 : mode === 'night' ? 0 : 0.58
    const draw = (v: Instance, pass: 'shadow' | 'body' | 'halo') => {
      const d = v.model
      let mesh = meshes.get(d)
      if (!mesh) {
        mesh = upload(gl,d)
        meshes.set(d,mesh)
      }
      gl.bindVertexArray(mesh.vao)
      gl.uniform4f(pose,v.x,v.y,Math.cos(v.angle),Math.sin(v.angle))
      const spokes = d.teslaSX ? (d.sport ? 10 : 11) :
        d.tesla ? (d.pickup ? 7 : d.lightBar ? 5 : d.sport ? 8 : 12) : 5+Math.round(d.wheelbase*100)%4
      gl.uniform4f(size,d.length/2,d.width/2,d.radius,spokes)
      gl.uniform1i(aero,Number(d.tesla))
      gl.uniform3f(steering,d.frontAxle,d.hubOffset,v.steer ?? 0)
      gl.uniform1i(transit,Number(d===qrobus))
      gl.uniform4f(motion,v.roll,Number(v.braking),v.indicator,daylight)
      gl.uniform3f(color,(v.color>>16)/255,((v.color>>8)&255)/255,(v.color&255)/255)
      if (pass==='shadow') gl.drawElements(gl.TRIANGLES,6,gl.UNSIGNED_SHORT,mesh.count*2)
      else if (pass==='halo') gl.drawElements(gl.TRIANGLES,24,gl.UNSIGNED_SHORT,(mesh.count+6)*2)
      else gl.drawElements(gl.TRIANGLES,mesh.count,gl.UNSIGNED_SHORT,0)
    }
    if (camera) {
      gl.depthMask(false)
      gl.enable(gl.BLEND)
      for (const v of vehicles) draw(v,'shadow')
      gl.disable(gl.BLEND)
      gl.depthMask(true)
    }
    for (const v of vehicles) draw(v,'body')
    if (camera) {
      gl.depthMask(false)
      gl.enable(gl.BLEND)
      for (const v of vehicles) {
        if (mode!=='day' || v.indicator || v.braking) draw(v,'halo')
      }
      gl.disable(gl.BLEND)
      gl.depthMask(true)
    }
    // A context can be lost mid-frame, before the browser dispatches its
    // event. Never copy a discarded buffer into a persistent map sprite.
    if (gl.isContextLost()) return false
    c.save()
    c.resetTransform()
    c.drawImage(gl.canvas,0,H-height,width,height,0,0,width,height)
    c.restore()
    return !gl.isContextLost()
  }
}

const changes = new EventTarget()

// Even a paused feed or a stationary preview must switch rendering backends.
export function onRendererChange(refresh: () => void) {
  changes.addEventListener('change',refresh)
}

function initialize(): typeof software {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const gl = canvas.getContext('webgl2',{alpha:true,antialias:true})
  if (!gl) return software
  let gpu: ReturnType<typeof pipeline> | undefined
  const rebuild = () => {
    try { gpu = pipeline(gl) } catch (error) { console.warn(error) }
  }
  canvas.addEventListener('webglcontextlost',e => {
    e.preventDefault()
    gpu = undefined
    changes.dispatchEvent(new Event('change'))
  })
  canvas.addEventListener('webglcontextrestored',() => {
    rebuild()
    changes.dispatchEvent(new Event('change'))
  })
  rebuild()
  // Keep a strong reference to the offscreen context while its GPU
  // resources are gone, so the browser can still deliver restoration.
  return (c, vehicles, mode, camera, capture) => {
    if (gl.isContextLost() || !gpu?.(c,vehicles,mode,camera)) return software(c,vehicles,mode,camera,capture)
    return undefined
  }
}

let render: typeof software | undefined
export function renderFleet(c: Context, vehicles: Instance[], mode: Lighting, camera?: Lens, capture = false) {
  if (!vehicles.length) return
  render ??= initialize()
  return render(c,vehicles,mode,camera,capture)
}
