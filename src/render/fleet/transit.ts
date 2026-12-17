import type { Design } from './catalog.ts'
import { Mesh, material as m, mix } from './mesh.ts'
import type { Point } from './mesh.ts'

const pi = Math.PI
type Panel = (x: number, z: number, offset: number) => Point

// Draw the lettering as strokes on the body. The readable direction reverses
// on the driver's side, but the wheel arches and door positions do not.
function lettering(mesh: Mesh, point: Panel) {
  const line = (ink: number, x: number, z: number, dx: number, dz: number, width = .05) => {
    const k = width / Math.hypot(dx,dz)
    mesh.patch(ink,1,1,(u,v)=>point(x+dx*u-dz*k*(v-.5),z+dz*u+dx*k*(v-.5),.036))
  }
  const arc = (ink: number, x: number, z: number, radius: number, start: number, end: number, width = .05) => {
    mesh.patch(ink,Math.ceil(Math.abs(end-start)*13),1,(u,v)=>{
      const angle = pi*mix(start,end,u), r = radius + width*(v-.5)
      return point(x+r*Math.cos(angle),z+r*Math.sin(angle),.036)
    })
  }
  arc(m.paint,.24,.29,.225,-.03,1.37,.041)
  arc(m.paint,.24,.29,.145,-.03,1.37,.041)
  line(m.paint,.14,.088,.32,-.145,.044)
  line(m.paint,.17,.16,.30,-.136,.044)
  line(m.aqua,.565,.024,0,.22,.063)
  arc(m.aqua,.72,.245,.155,.43,1,.063)
  arc(m.pink,1.01,.29,.22,0,2,.05)
  arc(m.pink,1.01,.29,.125,0,2,.057)
  line(m.white,1.39,.008,0,.5)
  for (const z of [.139,.379]) {
    line(m.white,1.39,z-.12,.151,0)
    line(m.white,1.39,z+.12,.151,0)
    arc(m.white,1.54,z,.12,-.5,.5)
  }
  arc(m.white,1.92,.15,.137,1,2)
  for (const x of [1.783,2.057]) line(m.white,x,.15,0,.231)
  arc(m.white,2.266,.29,.094,.16,1.5)
  arc(m.white,2.266,.102,.094,-.84,.5)
}

// Physical LED segments keep the header legible without loading a font.
const sign = [
  '01110 11110 01110 11110 10001 01111',
  '10001 10001 10001 10001 10001 10000',
  '10001 10001 10001 10001 10001 10000',
  '10001 11110 10001 11110 10001 01110',
  '10101 10100 10001 10001 10001 00001',
  '10010 10010 10001 10001 10001 00001',
  '01101 10001 01110 11110 01110 11110',
]

function destination(mesh: Mesh, face: Panel, direction: number, height: number) {
  mesh.patch(m.trim,20,3,(u,v)=>face((u-.5)*1.94,height+(v-.5)*.36,.023))
  for (const [j,row] of sign.entries()) {
    for (let i=0;i<row.length;i++) if (row[i] === '1') {
      mesh.patch(m.display,1,1,(u,v)=>face(direction*(i-17.44+u*.88)*.042,height+(2.57-j+v*.86)*.034,.032))
    }
  }
}

function side(mesh: Mesh, d: Design, s: number, wall: Panel) {
  const {frontAxle, rearAxle, radius} = d
  const panel = (mat: number, a: number, b: number, bottom: number, top: number, offset: number) =>
    mesh.patch(mat,2,2,(u,v)=>wall(mix(a,b,u),mix(bottom,top,v),offset))
  const gap = radius+.048
  let start = -5.08
  for (const x of [rearAxle,frontAxle]) {
    panel(m.paint,start,x-gap,.22,.56,0)
    panel(m.trim,start,x-gap,.205,.25,.005)
    start = x+gap
    const arc = (r: number, t: number, offset: number) =>
      wall(x+r*Math.cos(t),radius+r*Math.sin(t),offset)
    mesh.patch(m.trim,24,1,(u,v)=>arc(gap,pi*u,-.24*v))
    mesh.patch(m.aqua,24,1,(u,v)=>arc(gap+.35*v,pi*u,.008))
    for (const [i,ink] of [m.white,m.blue,m.white].entries()) {
      mesh.patch(ink,32,1,(u,v)=>arc(.68+.053*(i+v),u*pi,.012))
    }
    mesh.patch(m.trim,24,1,(u,v)=>arc(gap+.045*v,pi*u,.016))
  }
  panel(m.paint,start,4.95,.22,.56,0)
  panel(m.trim,start,4.95,.205,.25,.005)
  // A continuous black window band follows the openings in the wheel wells.
  const stations = [-5.08]
  for (const x of [rearAxle,frontAxle]) {
    for (let i=0;i<=24;i++) stations.push(x-gap*Math.cos(pi*i/24))
  }
  stations.push(4.95)
  mesh.patch(m.trim,stations.length-1,1,(u,v)=>{
    const x = stations[Math.round(u*(stations.length-1))]
    const dx = Math.min(Math.abs(x-frontAxle),Math.abs(x-rearAxle))
    return wall(x,mix(radius+Math.sqrt(Math.max(0,gap**2-dx**2)),2.93,v),-.002)
  })

  // The rear sweep, pink loops and three pinstripes meet the arch bands.
  for (const [i,ink] of [m.aqua,m.white,m.blue,m.white,m.aqua].entries()) {
    const y = [.47,.535,.581,.627,.673,.75]
    for (const [a,b] of [[-5.08,rearAxle-.68],[rearAxle+.68,frontAxle-.68],[frontAxle+.68,3.68]]) {
      mesh.patch(ink,18,1,(u,v)=>{
        const x = mix(a,b,u)
        return wall(x,mix(y[i],y[i+1],v)+.69*Math.exp(-(((x+4.84)/.64)**2)),.013)
      })
    }
  }
  for (const [x,z,r] of [[-4.67,.94,.28],[-1.55,.81,.234],[-1.13,.39,.132]]) {
    mesh.patch(m.pink,20,1,(u,v)=>wall(x+r*v*Math.cos(u*2*pi),z+r*v*Math.sin(u*2*pi),.017))
    for (const [i,ink] of [m.white,m.blue,m.white].entries()) {
      mesh.patch(ink,20,1,(u,v)=>{
        const t = pi*u, radius = r+.038*(i+v)
        return wall(x+radius*Math.cos(t),z+radius*Math.sin(t),.019)
      })
    }
  }
  const panes = [-5.02,-3.94,-2.82,-1.79,-.79,.49,1.51,2.54,3.63,4.85]
  for (let i=1;i<panes.length;i++) {
    const a = panes[i-1]+.027, b = panes[i]-.026
    panel(m.glass,a,b,1.47,2.78,.005)
    panel(m.trim,a,b,2.37,2.414,.012)
    panel(m.trim,b-.036,b,1.47,2.78,.011)
    panel(m.chrome,a,b,2.758,2.773,.012)
  }
  panel(m.aqua,1.49,1.58,.74,2.78,.014)
  mesh.patch(m.aqua,32,2,(u,v)=>{
    const x = 1.55+1.98*u
    const arch = radius+Math.sqrt(Math.max(0,.64**2-(x-frontAxle)**2))
    return wall(x,mix(Math.max(.69,arch),1.89-.76*u**.36,v),.006)
  })
  for (const z of [2.29,2.37]) panel(m.white,1.49,1.58,z,z+.044,.018)
  if (s<0) {
    panel(m.aqua,3.66,4.94,.54,1.33,.012)
    panel(m.pink,3.69,4.21,.55,1.24,.014)
    panel(m.darkGlass,3.71,4.9,1.29,2.74,.016)
  }
  for (const [i,ink] of [m.white,m.blue,m.white].entries()) {
    panel(ink,3.53+i*.045,3.575+i*.045,.57,2.78,.014)
  }
  lettering(mesh,(x,z,offset)=>wall(-2.99+s*(x-1.2)*1.25,1.52+z*1.29,offset))
  for (const x of [-4.99,-1.04,1.19,3.46]) panel(m.marker,x,x+.093,.36,.406,.021)
  for (const x of [-4.98,-3.67,-1.04,1.15,3.47]) panel(m.seam,x,x+.014,.25,.52,.016)

  // Twin glazed leaves with recessed lower windows, gold rails and step edges.
  for (const x of s>0 ? [-.15,4.245] : [-.15]) {
    panel(m.trim,x-.625,x+.625,.2,2.82,.044)
    for (const dir of [-1,1]) {
      const a = x+dir*.3
      panel(m.glass,a-.256,a+.256,.33,2.61,.056)
      panel(m.darkGlass,a-.256,a+.256,.33,1.27,.062)
      panel(m.trim,a-.26,a+.26,1.25,1.31,.068)
      panel(m.yellow,a+dir*.17-.012,a+dir*.17+.012,.7,1.89,.069)
      panel(m.chrome,a-.067,a+.067,1.41,1.445,.068)
    }
    panel(m.yellow,x-.58,x+.58,.22,.265,.064)
  }
}

function nose(mesh: Mesh, face: Panel) {
  mesh.patch(m.trim,32,24,(u,v)=>face((u*2-1)*1.193,.84+2.157*v,.01))
  mesh.patch(m.screen,24,12,(u,v)=>{
    const y = 2*u-1
    return face(y*(1.132-.057*v),mix(.95+.13*y**6,2.59,v),.016+.042*(1-y*y)*Math.sin(pi*v))
  })
  // Silver chin, twin wipers, swept headlamps and a folded bicycle carrier.
  mesh.patch(m.white,22,4,(u,v)=>{
    const t = 2*u-1
    return face(t*(.62+.277*v),.45+.423*v+.082*t**4,.012)
  })
  destination(mesh,face,-1,2.776)
  for (const s of [-1,1]) {
    mesh.patch(m.trim,8,1,(u,v)=>face(s*(.12+.546*u+.037*v),1.52+.992*u,.064))
    mesh.patch(m.trim,8,1,(u,v)=>face(s*(.11+.025*v+.1*u),1.41+1.122*u,.065))
    for (const z of [2.713,2.855]) mesh.patch(m.marker,3,2,(u,v)=>face(s*(1.026+.07*u),z+.052*v,.034))
    mesh.patch(m.trim,12,4,(u,v)=>face(s*(.655+.523*u),.432+.192*u+(.13+.125*u)*v,.015))
    for (const k of [.843,1.033]) {
      mesh.patch(m.chrome,16,1,(u,v)=>face(s*(k+.088*v*Math.cos(2*pi*u)),.35+.33*k+.085*v*Math.sin(2*pi*u),.022))
      mesh.patch(m.headlight,16,1,(u,v)=>face(s*(k+.064*v*Math.cos(2*pi*u)),.35+.33*k+.063*v*Math.sin(2*pi*u),.029))
    }
    mesh.patch(m.blinker,4,1,(u,v)=>face(s*(.754+u*.362),.46+.113*u+.045*v,.026))
    mesh.patch(m.trim,4,2,(u,v)=>face(s*(.867+.23*u),.283+.061*u+.097*v,.018))
    mesh.patch(m.headlight,4,1,(u,v)=>face(s*(.901+.081*u),.316+.065*v,.027))
    mesh.box(m.trim,5.18,s*.23,.617,.116,.061,.494)
    mesh.box(m.trim,5.203,s*.537,.717,.078,.053,.252)
  }
  for (const z of [.473,.658,.833]) mesh.box(m.trim,5.238,0,z,.124,1.109,.05)
  mesh.box(m.chrome,5.286,0,.752,.012,.72,.022)
  mesh.box(m.plate,5.17,0,.328,.036,.383,.154)
}

function tail(mesh: Mesh, face: Panel) {
  mesh.patch(m.trim,16,4,(u,v)=>face(2.39*(u-.5),1.21+1.77*v,.006))
  mesh.patch(m.darkGlass,16,4,(u,v)=>face(2.17*(u-.5),1.33+1.54*v,.011))
  destination(mesh,face,1,2.61)
  lettering(mesh,(x,z,d)=>face((x-1.2)*.77,1.795+z*.8,d))
  mesh.patch(m.grille,12,2,(u,v)=>face((u-.5)*1.64,.59+v*.492,.012))
  for (let i=0;i<6;i++) mesh.patch(m.trim,12,1,(u,v)=>face((u-.5)*1.64,.604+.084*i+.026*v,.018))
  mesh.patch(m.plate,4,2,(u,v)=>face((u-.5)*.43,.322+v*.157,.019))
  mesh.patch(m.stop,6,1,(u,v)=>face((u-.5)*.62,2.88+.046*v,.022))
  for (const s of [-1,1]) {
    mesh.patch(m.trim,4,2,(u,v)=>face(s*(.91+u*.259),.511+.91*v,.014))
    for (const [i,ink] of [m.tail,m.brake,m.blinker,m.brake].entries()) {
      mesh.patch(ink,14,1,(u,v)=>face(s*(1.04+.099*v*Math.cos(u*2*pi)),.663+.204*i+.092*v*Math.sin(u*2*pi),.027))
    }
  }
}

export function transitBody(mesh: Mesh, d: Design) {
  const w = d.width/2
  // A sloping glass nose and vertical rear share the rounded roof perimeter.
  const rake = (z: number) => .295*Math.max(0,(z-1)/2.18)**1.65
  const edge = (z: number) => w-.148*Math.max(0,(z-2.91)/.27)**2
  const wall = (s: number): Panel => (x,z,k)=>[x-rake(z)*Math.max(0,(x-3.5)/1.45),s*(edge(z)+k),z]
  mesh.box(m.trim,0,0,.222,10.12,2.01,.068)
  for (const s of [-1,1]) {
    const flank = wall(s)
    side(mesh,d,s,flank)
    mesh.patch(m.paint,16,8,(u,v)=>flank(mix(-5.08,4.95,u),2.927+.253*v,0))
    // Cantilevered black mirror housing and amber roof markers.
    mesh.box(m.trim,4.609,s*(w+.104),2.623,.089,.355,.064)
    mesh.oval(m.trim,4.636,s*(w+.236),2.433,.092,.105,.245)
    mesh.oval(m.darkGlass,4.599,s*(w+.237),2.435,.067,.096,.221)
    for (const x of [-4.68,0,4.5]) mesh.patch(m.marker,3,1,(u,v)=>flank(x+.088*u,2.948+v*.04,.013))
  }
  const endFace = (e: number): Panel => (y,z,k)=>{
    const recess = e>0 ? .181+rake(z) : .04
    const bend = e>0 ? .169 : .18
    return [e*(d.length/2-recess-bend*(y/edge(z))**6+k),y,z]
  }
  const rear = endFace(-1), front = endFace(1)
  // Raise the last rows of each end panel to meet the crowned roof.
  const crown = (t: number) => .049*(1-t*t)
  for (const face of [rear,front]) {
    mesh.patch(m.paint,32,24,(u,v)=>{
      const t = 2*u-1, shoulder = Math.max(0,3*v-2)
      const z = v<=2/3 ? .22+2.707*v*1.5 : mix(2.927,d.height,shoulder)
      const point = face(t*edge(z),z,0)
      point[2] += crown(t)*shoulder
      return point
    })
  }
  nose(mesh,front)
  tail(mesh,rear)
  mesh.patch(m.paint,32,16,(u,v)=>{
    const t = 2*u-1, y = t*edge(d.height)
    return [mix(rear(y,d.height,0)[0],front(y,d.height,0)[0],v),y,d.height+crown(t)]
  })

  // The roof is also the main silhouette in the overhead simulation.
  for (const s of [-1,1]) mesh.box(m.blue,-.18,s*.992,3.202,9.21,.057,.033)
  for (const x of [-3.79,2.64]) {
    mesh.box(m.trim,x,0,3.225,1.06,.873,.052)
    mesh.box(m.enamel,x,0,3.263,1,.817,.055)
    mesh.box(m.chrome,x,0,3.295,.84,.694,.015)
  }
  mesh.box(m.blue,-.65,0,3.232,3.21,1.615,.069)
  mesh.box(m.enamel,-.65,0,3.32,3.15,1.55,.127)
  for (const x of [-1.68,-.65,.38]) {
    mesh.oval(m.trim,x,0,3.379,.432,.432,.027)
    for (let i=-4;i<=4;i++) {
      const k = i*.086
      mesh.box(m.chrome,x+k,0,3.407,.035,2*Math.sqrt(.415**2-k**2),.012)
    }
  }
  for (const x of [-4.76,4.43]) {
    mesh.oval(m.trim,x,0,3.247,.155,.248,.062)
    mesh.oval(m.marker,x,0,3.301,.134,.229,.082)
  }
}
