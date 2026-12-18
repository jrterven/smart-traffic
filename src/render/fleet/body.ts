import type { Design } from './catalog.ts'
import { fascia } from './fascia.ts'
import type { Panel } from './fascia.ts'
import { Mesh, material as m, mix } from './mesh.ts'
import type { Point } from './mesh.ts'
import { qrobus } from './catalog.ts'
import { transitBody } from './transit.ts'
import { teslaBody } from './tesla.ts'

const tau = Math.PI * 2
const crown = (v: number) => 1-(v*2-1)**2

function wheels(mesh: Mesh, d: Design, x: number, side: number) {
  const r = d.radius, y = d.width/2 - 0.028
  const point = (u: number, scale: number, offset: number): Point =>
    [x + Math.cos(tau*u)*r*scale, side * (y+offset), r*(1+Math.sin(tau*u)*scale)]
  mesh.patch(m.rubber, 24, 6, (u,v) => point(u,1-0.08*(2*v-1)**6,-0.222*v))
  mesh.patch(m.rubber, 24, 4, (u,v) => point(u,0.61 + v*0.315,0.021*crown(v)))
  mesh.patch(m.rubber, 24, 1, (u,v) => point(u,v,-0.218))
  const rim = d.tesla ? (d.pickup ? 0.72 : 0.764) : d.sport ? 0.747 : d.square ? 0.603 : 0.671
  mesh.patch(m.rim, 32, 2, (u,v) => point(u,v*rim,0.024))
}

export function buildMesh(d: Design) {
  const mesh = new Mesh()
  const {length, width, height, belt, radius, front, back, roofFront, roofBack, kind, square, pickup, sport} = d
  const a = length/2, w = width/2
  const bus = kind === 'bus', truck = kind === 'truck', van = d.style === 'Van'
  const heavy = bus || truck
  const cladding = kind === 'suv' || van
  const sill = cladding ? 0.21 : 0.155
  const axles = [d.frontAxle,d.rearAxle]
  if (d === qrobus || d.tesla) {
    if (d.tesla) teslaBody(mesh,d)
    else transitBody(mesh,d)
    for (const x of axles) for (const s of [-1,1]) wheels(mesh,d,x,s)
    return mesh
  }
  const roll = Math.min(square ? 0.142 : d.nose==='round' ? 0.409 : sport ? 0.368 : 0.31,
    a - Math.max(d.frontAxle,-d.rearAxle) - radius - 0.106)
  const bevel = (u: number) => roll * (0.32*u*u + 0.68*u**8)
  const cross = (v: number) => w*(1 - 0.059*(2*v-1)**4 + 0.018*Math.sin(v*3*Math.PI))
  const waist = (x: number) => belt - (square ? 0.014 : 0.072)*x/a -
    (square || pickup ? 0.022 : 0.103)*Math.max(0,x/a)**5
  const endX = (e: number, u: number, t: number) => e*(a-0.054-bevel(u)-0.062*(2*t-1)**6)
  const endPoint = (e: number): Panel => (u,t,offset) => {
    const x = endX(e,u,t)
    return [x+e*offset,u*cross(t),mix(sill,waist(x)+0.037*(1-u**4),t)]
  }
  const sidePoint = (s: number): Panel => (x,t,offset) => {
    const pos = x - Math.sign(x)*0.062*(2*t-1)**6*(Math.abs(x)/(a-roll-0.054))**8
    const scallop = square ? 0 : 0.047*Math.sin(Math.PI*(x+d.wheelbase/2)/d.wheelbase)**2 *
      Math.sin(t*Math.PI)*Math.max(0,1-(x/(a-roll-0.054))**4)
    return [pos,s*(cross(t)+offset-scallop),mix(sill,waist(pos),t)]
  }

  mesh.box(m.trim,0,0,sill+0.096,length-0.42,width-0.54,0.215)
  const end = a-0.054-roll
  const gap = radius+0.044
  const arch = (x: number) => {
    const dx = Math.min(...axles.map(axle=>Math.abs(x-axle)))
    return dx >= gap ? 0 : (radius-sill+Math.sqrt(gap*gap-dx*dx))/(waist(x)-sill)
  }
  for (const s of [-1,1]) {
    // Roll the lower edge of the doors up over each wheel well.
    const flank = sidePoint(s)
    const stations = Array.from({length:21},(_,i)=>mix(-end,end,i/20))
    for (const axle of axles) {
      for (let k=0;k<=16;k++) stations.push(axle-gap*Math.cos(k*Math.PI/16))
      const rim = (u: number,v: number): Point => {
        const t = Math.PI*u, r = gap + v*(cladding ? 0.078 : 0.043)
        const x = axle+Math.cos(t)*r, z = radius+Math.sin(t)*r
        return [x,s*(w+0.012*(1-v)),z]
      }
      mesh.patch(cladding ? m.trim : m.paint,24,2,rim)
      mesh.patch(m.trim,24,1,(u,v) => {
        const [x,,z] = rim(u,0)
        return [x,s*(w+0.006-v*0.26),z]
      })
      wheels(mesh,d,axle,s)
    }
    stations.sort((a,b)=>a-b)
    mesh.patch(m.paint,stations.length-1,10,(u,v) => {
      const x = stations[Math.round(u*(stations.length-1))]
      return flank(x,mix(arch(x),1,v),0)
    })
    const A = d.rearAxle+gap, B = d.frontAxle-gap
    mesh.patch(m.trim,12,2,(u,v)=>flank(mix(A,B,u),v*(cladding ? 0.158 : 0.089),0.01))
    mesh.patch(cladding ? m.chrome : m.paint,12,2,(u,v)=>flank(mix(A+0.08,B-0.08,u),0.142+v*0.024,0.016))
    mesh.patch(m.paint,24,3,(u,v)=>flank(mix(-end+0.05,end-0.05,u),0.815+0.106*u+0.04*v,0.009*crown(v)+0.003))
    mesh.patch(m.trim,12,1,(u,v)=>flank(mix(back,front,u),0.975+0.02*v,0.006))
  }

  const lower = (e: number, u: number) => (e>0 ? front : back) - e*(square ? 0.026 : 0.088)*u*u
  const upper = (e: number, u: number) => (e>0 ? roofFront : roofBack) - e*(square ? 0.028 : 0.102)*u**4
  const roofW = w*(square ? 0.901 : sport ? 0.739 : 0.798)
  const roofZ = truck ? height-0.57 : height
  const curve = square ? 0.023 : d.name==='MINI Cooper' ? 0.044 : d.nose==='round' ? 0.129 :
    sport ? 0.109 : d.style==='SUV' ? 0.05 : 0.079
  const bend = square ? 0.018 : 0.051
  const bow = square ? 0.028 : 0.052
  const topColor = d.name==='MINI Cooper' ? m.enamel :
    d.roof === 'contrast' || d.roof === 'twin' ? m.roof : m.paint
  for (const e of [-1,1]) {
    const face = endPoint(e)
    mesh.patch(m.paint,24,10,(u,v)=>face(u*2-1,v,0))
    fascia(mesh,d,e,face)
    const deck = (u: number,v: number,z: number): Point => {
      const [x,y,h] = face(u,1,0)
      const k = lower(e,u)
      const crease = e===1 ? 0.022*Math.exp(-((Math.abs(u)-0.63+v*0.12)**2)*160) : 0
      return [mix(x,k,v), y, mix(h,waist(k)+0.048*(1-u**4),v)+
        crown(v)*(0.048*(1-u**4)+crease)+z]
    }
    mesh.patch(m.paint,24,6,(u,v)=>deck(2*u-1,v,0))
    if (e===1) {
      for (const s of [-1,1]) {
        mesh.patch(m.seam,1,8,(u,v)=>deck(s*(0.695+0.097*v+0.01*u),v,0.003))
        mesh.patch(m.paint,4,6,(u,v)=>deck(s*(0.6+0.12*v+0.092*u),v,0.009*crown(u)*crown(v)+0.003))
      }
    } else if (pickup) {
      mesh.patch(m.trim,16,8,(u,v)=>deck((u*2-1)*0.91,0.05+v*0.91,0.024))
      for (let k=-5;k<=5;k++) mesh.patch(m.rubber,2,6,(u,v)=>deck(k*0.152+0.043*u,v*0.79+0.12,0.03))
    }

    const window = (u: number, v: number, offset: number): Point => {
      const p = lower(e,u), base = waist(p)+0.048*(1-u**4)
      return [mix(p,upper(e,u),v)+e*(bow*crown(v)+offset),
        u*mix(cross(1),roofW,v), mix(base,roofZ-curve*u*u,v)+bend*crown(v)]
    }
    mesh.patch(m.trim,16,6,(u,v)=>window(2*u-1,v,0))
    mesh.patch(e>0 ? m.screen : m.glass,16,6,(u,v)=>window((u*2-1)*(0.941-0.048*v**8),0.064+v*0.88,0.006))
    for (const s of [-1,1]) {
      mesh.patch(topColor,2,8,(u,v)=>window(s*(0.95+u*0.055-0.03*v**8),v,0.013))
    }
    if (bus && e>0) {
      mesh.patch(m.trim,8,2,(u,v)=>window(u*1.86-0.93,0.745+0.2*v,0.018))
      for(let i=0;i<12;i++) mesh.patch(m.marker,1,1,(u,v)=>window(-0.5+i*0.08+0.052*u,0.81+v*0.064,0.024))
    }
    if (heavy && e>0) {
      mesh.patch(m.trim,12,2,(u,v)=>window(u*1.9-0.95,v*0.102,0.016))
      for (const s of [-1,1]) mesh.patch(m.rubber,8,1,(u,v)=>
        window(s*(0.13+0.625*u),0.19-u*0.081+v*0.02,0.019))
    }
    if (e<0) {
      mesh.patch(m.stop,6,1,(u,v)=>window((u-0.5)*0.66,0.92+0.04*v,0.013))
      if (back+a<0.38 && !heavy) {
        mesh.patch(topColor,16,4,(u,v)=>[roofBack-0.14+0.207*v,(u-0.5)*roofW*1.97,roofZ-curve*(u*2-1)**2+0.009*crown(v)])
      } else if (sport) {
        mesh.patch(m.roof,16,4,(u,v)=>deck((2*u-1)*0.9,v*0.185,0.061-0.031*v))
      }
    }
  }

  for (const s of [-1,1]) {
    const glass = (u: number,v: number,offset: number): Point => {
      const x = mix(lower(-1,1),lower(1,1),u), top = mix(upper(-1,1),upper(1,1),u)
      return [mix(x,top,v)+(2*u-1)*bow*crown(v),
        s*(mix(cross(1),roofW,v)+0.035*crown(v)*crown(u)+offset),
        mix(waist(x),roofZ-curve+curve*crown(u),v)+bend*crown(v)]
    }
    mesh.patch(m.paint,12,6,(u,v)=>glass(u,v,0))
    const panes = bus ? 9 : truck || van || d.style==='Coupe' || (pickup && front-back<1.75) ? 1 :
      kind==='van' || d.style==='SUV' ? 3 : 2
    const start = van ? 0.62 : square ? 0.036 : sport ? 0.109 : 0.073
    const edge = (u: number) => start + u*(0.967-start)
    mesh.patch(m.trim,16,6,(u,v)=>glass(edge(u),0.018+0.894*v,0.009))
    for (let i = 0; i < panes; i++) {
      const low = i/panes, high = (i+1)/panes
      const gap = bus ? 0.006 : 0.016
      mesh.patch(m.glass,8,4,(u,v) => {
        const t = mix(low+gap,high-gap,u)
        const lift = square ? 0 : (sport ? 0.32 : 0.14)*(1-t)**5
        return glass(edge(t),mix(0.058+lift,0.872-0.12*(2*t-1)**6,v),0.018)
      })
      if (bus) {
        mesh.patch(m.rubber,2,3,(u,v)=>glass(edge(low+u*0.011),0.012+v*0.897,0.025))
        mesh.patch(m.rubber,3,1,(u,v)=>glass(edge(mix(low,high,u)),0.673+v*0.024,0.026))
        continue
      }
      if (panes===3 && i===0) continue
      const cut = low === 0 ? 0.035 : edge(low)
      const x = mix(lower(-1,1),lower(1,1),cut)
      const flank = sidePoint(s)
      const seam = (u: number,v: number) => x+0.008*u+0.045*crown(v)
      mesh.patch(m.seam,1,8,(u,v)=>flank(seam(u,v),mix(Math.max(0.19,arch(x)+0.02),1,v),0.008))
      mesh.patch(m.seam,6,2,(u,v)=>flank(x+u*0.212+0.078,0.693+v*0.099,0.015))
      mesh.patch(m.chrome,5,2,(u,v)=>flank(x+u*0.184+0.09,0.731+v*0.043,0.025+0.012*crown(u)))
    }
    if (van) mesh.patch(m.paint,6,4,(u,v)=>glass(u*start,v,0.026))
    mesh.patch(m.chrome,14,1,(u,v)=>glass(edge(u),0.024*v,0.016))
    const mirror = front-(square ? 0.14 : 0.27)
    mesh.oval(m.trim,mirror,s*(w+0.012),belt+0.009,0.061,0.156,0.04)
    mesh.oval(mirrorColor(d),mirror,s*(w+0.081),belt+0.061,0.102,0.128,heavy ? 0.166 : 0.069)
    mesh.oval(m.darkGlass,mirror-0.072,s*(w+0.081),belt+0.059,0.039,0.112,heavy ? 0.146 : 0.054)
  }

  const roof = (u: number,v: number, z: number): Point =>
    [mix(upper(-1,u),upper(1,u),v), u*roofW, roofZ-curve*u*u+mix(0.049,curve,u*u)*crown(v)+z]
  mesh.patch(topColor,14,10,(u,v)=>roof(2*u-1,v,0))
  if (d.roof==='glass' || d.roof==='twin') {
    const twin = d.roof==='twin'
    mesh.patch(m.darkGlass,12,8,(u,v)=>roof((2*u-1)*(0.86-0.064*(2*v-1)**6),mix(twin ? 0.065 : 0.45,0.91,v),0.008))
  }
  if (d.roof==='rails' || van) {
    for (const s of [-1,1]) mesh.patch(m.chrome,4,12,(u,v)=>roof(s*(0.926+0.055*u),v,0.016+0.04*crown(v)+0.021*crown(u)))
  }
  if (truck || bus) commercial(mesh,d)
  if (d.style==='Off-road') {
    const spare = (u: number,v: number,r: number): Point =>
      [-a-0.136+v*0.26, Math.cos(tau*u)*r, belt+Math.sin(tau*u)*r]
    mesh.patch(m.rubber,32,4,(u,v)=>spare(u,v,radius*(0.96+0.04*crown(v))))
    mesh.patch(m.trim,32,2,(u,v)=>spare(u,0,v*radius))
    mesh.patch(m.chrome,32,2,(u,v)=>spare(u,-0.01,v*radius*0.641))
    mesh.patch(m.roof,32,2,(u,v)=>spare(u,-0.015,v*radius*0.58))
  }
  return mesh
}

function mirrorColor(d: Design) {
  return d.roof==='contrast' || d.square ? m.trim : m.paint
}

function commercial(mesh: Mesh, d: Design) {
  const {back, length, width, height} = d
  if (d.kind==='bus') {
    for (const s of [-1,1]) mesh.box(m.enamel,0,s*(width/2+0.015),1.035,length-0.51,0.024,0.143)
    for (const x of [-3.3,0,3.3]) {
      mesh.box(m.enamel,x,0,height+0.068,1.87,1.39,0.173)
      for (let j=-3;j<=3;j++) mesh.box(m.trim,x+j*0.179,0,height+0.162,0.128,0.79,0.02)
    }
  } else {
    const span = length/2+back-0.104, x = -length/2+span/2
    mesh.box(m.enamel,x,0,(height+1.09)/2,span,width,height-1.09)
    for (let i=0.12;i<span;i+=0.294) {
      mesh.box(m.chrome,i-length/2,0,height,0.026,width+0.015,0.023)
    }
    for (const s of [-1,1]) {
      mesh.box(m.trim,x,s*width/2,1.15,span,0.027,0.116)
      mesh.box(m.chrome,-length/2,s*width*0.31,height/2+0.55,0.048,0.052,height-1.27)
      const rear = -length / 2, lamp = s * (width / 2 - 0.218)
      mesh.box(m.trim,rear,lamp,1.19,0.052,0.354,0.162)
      mesh.box(m.tail,rear-0.029,lamp-s*0.065,1.19,0.018,0.19,0.12)
      mesh.box(m.blinker,rear-0.029,lamp+s*0.103,1.19,0.018,0.116,0.12)
    }
    mesh.box(m.trim,-length/2,0,height/2+0.55,0.025,0.019,height-1.1)
  }
}
