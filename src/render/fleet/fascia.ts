import { material as m, mix } from './mesh.ts'
import type { Mesh, Point } from './mesh.ts'
import type { Design } from './catalog.ts'

export type Panel = (across: number, height: number, relief: number) => Point

// Follow the curvature of the actual bumper, including the wrap onto the fender.
export function fascia(mesh: Mesh, d: Design, end: number, face: Panel) {
  const {nose, kind, style, pickup} = d
  const heavy = kind === 'bus' || kind === 'truck'
  const front = end > 0
  const offroad = style === 'Off-road' || pickup
  const round = nose === 'round' || (nose === 'slots' && offroad)
  const slim = nose === 'electric' || nose === 'wing' || nose === 'sport'
  const panel = (mat: number, x: number, y: number, w: number, h: number, offset: number, bevel = 0.09) =>
    mesh.patch(mat, 12, 4, (u,v) => face(x + (u-0.5)*w*(1-bevel*(2*v-1)**6), y+(v-0.5)*h, offset))

  // Splitter, lower intake, bumper reveal and registration plate.
  panel(m.trim,0,0.085,1.95,0.15,0.008)
  panel(m.seam,0,0.27,1.98,0.017,0.006)
  if (front) {
    const open = nose === 'electric' || nose === 'wing' || nose === 'split'
    const wide = open || nose === 'sport'
    panel(m.grille,0,open ? 0.315 : 0.235,wide ? 1.33 : 1.09,open ? 0.36 : 0.21,0.012,0.15)
    if (nose !== 'electric') {
      const h = open || slim ? 0.23 : offroad || heavy ? 0.55 : 0.48
      const width = round ? 0.47 : nose === 'wing' ? 0.67 : nose === 'hex' ? 0.62 : 0.56
      const top = round ? 0.91 : 0.87
      const shield = nose === 'shield', hex = nose === 'hex'
      const grille = (mat: number, inset: number, relief: number) => {
        mesh.patch(mat, 16, 6, (u,v) => {
          const a = u*2-1, t = mix(inset,1-inset,v)
          const k = shield ? 0.66+0.34*t : hex ? 1-0.23*Math.abs(2*t-1)**2 : 1-0.1*(2*t-1)**4
          return face(a*(width-inset*h)*k,top-h*(1-t)+(shield ? 0.085*a*a*(1-t) : 0),relief)
        })
      }
      grille(offroad || nose === 'sport' ? m.trim : m.chrome,0,0.014)
      grille(m.grille,0.075,0.023)
      if (nose === 'slots') {
        const n = offroad ? 7 : 10
        for (let i = 1; i < n; i++) panel(offroad ? m.paint : m.chrome,
          (i/n-0.5)*width*1.95,top-h/2,offroad ? 0.048 : 0.014,h*0.95,0.032)
      } else if (!shield && !hex && nose !== 'sport') {
        for (let i = 1; i < 4; i++) panel(m.chrome,0,top-i*h/4,width*1.8,0.022,0.032)
      }
      if (nose !== 'slots') {
        panel(m.chrome,0,top-h*0.43,0.145,0.145,0.038,0.48)
        panel(m.trim,0,top-h*0.43,0.102,0.1,0.043,0.5)
      }
    }
  } else {
    panel(m.trim,0,0.46,0.75,0.24,0.009,0.18)
    panel(m.chrome,0,0.59,0.84,0.025,0.015)
    if (nose === 'electric' || nose === 'split' || d.roof === 'twin') {
      panel(m.trim,0,0.79,1.68,0.105,0.01)
      panel(m.tail,0,0.8,1.6,0.046,0.018)
    }
    if (pickup || style === 'Van') panel(m.trim,0,0.87,0.26,0.085,0.021)
    else panel(m.chrome,0,0.691,0.096,0.057,0.027,0.53)
    if (d.name==='Ford Mustang' || d.name==='Chevrolet Camaro') {
      panel(m.trim,0,0.773,1.88,0.334,0.015)
    }
  }
  const py = front ? 0.36 : 0.455
  panel(m.trim,0,py,0.495/d.width,0.181/(d.belt-0.18),0.046)
  // The front plate reaches the nominal bumper used by the line detector.
  panel(m.plate,0,py,0.455/d.width,0.139/(d.belt-0.18),front ? 0.054 : 0.051)

  for (const s of [-1,1]) {
    if (front && round) {
      const lamp = (mat: number, size: number, relief: number) =>
        mesh.patch(mat,24,2,(u,v) => face(s*0.705+Math.cos(2*Math.PI*u)*size*v,
          0.676+Math.sin(2*Math.PI*u)*size*v*d.width/(2*(d.belt-0.18)),relief))
      lamp(m.trim,0.18,0.011)
      lamp(m.headlight,0.15,0.024)
      lamp(m.darkGlass,0.108,0.035)
      lamp(m.headlight,0.052,0.049)
    } else if (!front && (d.name==='Ford Mustang' || d.name==='Chevrolet Camaro')) {
      const count = d.name==='Ford Mustang' ? 3 : 2
      for (let k=0;k<count;k++) {
        const x = s*(0.43+k*0.492/count)
        panel(m.tail,x,0.775,0.341/count,0.242,0.027)
        panel(m.brake,x,0.775,0.218/count,0.211,0.032)
      }
    } else if (!front && d.name.startsWith('Mazda')) {
      panel(m.tail,s*0.708,0.767,0.48,0.072,0.018)
      panel(m.brake,s*0.694,0.757,0.223,0.225,0.022,0.59)
      panel(m.trim,s*0.694,0.757,0.139,0.138,0.032,0.6)
    } else {
      const upright = !front && (offroad || round || heavy || style === 'Van')
      const start = upright ? 0.72 : slim ? 0.415 : nose==='bars' ? 0.452 : 0.52
      const ht = upright ? 0.46 : front && slim ? 0.132 : heavy || offroad ? 0.27 : 0.187
      const strip = (mat: number, y: number, h: number, relief: number, inset = 0) => {
        mesh.patch(mat,10,3,(u,v) => {
          const t = mix(inset,1-inset,u)
          const shape = upright || nose==='bars' ? 0 : (slim ? 0.16 : 0.096) * t ** 1.8
          return face(s*mix(start+0.078*(1-v)**2,0.969-0.027*(2*v-1)**2,t),
            (upright ? 0.43 : 0.745-ht/2)+shape+(y+h*v)*ht,relief)
        })
      }
      strip(m.trim,-0.08,1.17,0.013)
      strip(front ? m.darkGlass : m.tail,0.05,0.89,0.024,0.046)
      strip(front ? m.headlight : m.brake,front ? 0.67 : 0.55,0.23,0.032,0.065)
      if (front) {
        panel(m.headlight,s*0.72,0.755-ht*0.08,0.118,ht*0.44,0.04,0.43)
        if (nose === 'split') panel(m.headlight,s*0.81,0.436,0.1,0.262,0.029)
        if (nose === 'bars') panel(m.chrome,s*0.327,0.81,0.641,0.024,0.043)
      } else if (nose==='wing' || nose==='shield') {
        panel(m.brake,s*0.849,0.72,0.045,0.176,0.037)
      }
    }
    // Truck rear lamps mount on the outside of the cargo box.
    if (front || kind !== 'truck') panel(m.blinker,s*0.891,0.693,0.102,0.066,0.05)
    if (front) {
      panel(m.trim,s*0.787,0.286,0.224,0.224,0.013,0.25)
      panel(m.chrome,s*0.793,0.237,0.153,0.026,0.025)
    } else {
      panel(m.tail,s*0.8,0.22,0.204,0.05,0.015)
      if (d.sport) {
        panel(m.chrome,s*0.677,0.068,0.204,0.12,0.016,0.36)
        panel(m.trim,s*0.677,0.071,0.164,0.082,0.023,0.36)
      }
    }
  }
}
