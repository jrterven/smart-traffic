import type { Panel } from './fascia.ts'
import { material as m, mix, type Mesh } from './mesh.ts'

// The S and X share a recessed upper grille with a centre notch and
// hooked daytime lights. The S has deeper corner ducts and a lower chin.
export function sxNose(mesh: Mesh, face: Panel, sedan: boolean) {
  mesh.patch(m.roof,24,4,(u,v)=>{
    const t = 2*u-1
    return face(.383*t,.993-(1-v)*(.097+.188*(1-Math.abs(t))**14)*(1-t*t),.008)
  })
  mesh.patch(m.chrome,10,1,(u,v)=>face(.095*(u-.5),.939-.019*(2*u-1)**2+.015*v,.023))
  mesh.patch(m.chrome,1,3,(u,v)=>face(.029*(u-.5)*(.16+.84*v),.794+.147*v,.016))
  const top = sedan ? .302 : .269
  mesh.patch(m.trim,24,3,(u,v)=>face((2*u-1)*(.625-.142*v),.046+top*v,.009))
  mesh.patch(m.grille,24,4,(u,v)=>face((2*u-1)*(.558-.093*v),.075+(top-.063)*v,.013))
  mesh.patch(m.roof,32,2,(u,v)=>face((2*u-1)*.963,.018+.056*v,.018))
  for (const s of [-1,1]) {
    mesh.patch(m.seam,6,1,(u,v)=>face(s*(.369+.058*u),.966+.032*u+.009*v,.009))
    const duct: Panel = (u,v,h)=>face(s*(.561+.375*u+.088*(1-u)*(1-v)),
      .438+.042*u-(1-v)*(sedan ? .282 : .105)*(.12+.88*Math.sqrt(u)),h)
    mesh.patch(m.trim,12,3,(u,v)=>duct(u,v,.014))
    mesh.patch(m.glass,10,2,(u,v)=>duct(.063+.89*u,.101+.481*v,.023))
    mesh.patch(m.headlight,10,1,(u,v)=>duct(.134+.724*u,.77+.094*v,.027))
    if (!sedan) mesh.patch(m.seam,1,5,(u,v)=>face(s*(.874+.066*v+.008*u),.094+.31*v,.009))
  }
}

export function sxHeadlamp(mesh: Mesh, face: Panel, deck: Panel, s: number) {
  const lens: Panel = (u,v,h) => {
    const y = s*(.407+.568*u)
    const t = mix(-.172*(.17+.86*Math.sin(Math.PI*u)),.017+.098*u*u,v)
    return t<0 ? face(y,1+t,h) : deck(y,t,h)
  }
  mesh.patch(m.trim,22,8,(u,v)=>lens(u,v,.012))
  mesh.patch(m.glass,20,6,(u,v)=>lens(.028+.925*u,.095+.794*v,.018))
  // Individual projector lenses under the top edge of the light.
  for (const x of [.238,.408,.578]) {
    mesh.patch(m.darkGlass,4,3,(u,v)=>lens(x+.131*u,.336+.332*v,.023))
  }
  mesh.patch(m.headlight,18,1,(u,v)=>lens(.032+.756*u,.79+.124*v,.026))
  mesh.patch(m.headlight,5,6,(u,v)=>lens(.737+.123*u+.094*v,.161+.732*v,.026))
  mesh.patch(m.headlight,12,1,(u,v)=>lens(.201+.593*u,.106+.093*v,.026))
  mesh.patch(m.blinker,10,2,(u,v)=>lens(.067+.671*u,.112+.156*v,.03))
}

export function sxTail(mesh: Mesh, face: Panel, sedan: boolean) {
  const trim = sedan ? .77 : .731
  mesh.patch(m.roof,28,2,(u,v)=>face((2*u-1)*.782,trim+.053*v,.016))
  mesh.patch(m.trim,32,4,(u,v)=>face((2*u-1)*.986,(sedan ? .246 : .283)*v*(1-.49*(2*u-1)**6),.017))
  mesh.patch(m.grille,20,3,(u,v)=>face((2*u-1)*(.585-.174*v),.025+.141*v,.025))
  for (const s of [-1,1]) {
    const lens: Panel = (u,v,h)=>face(s*(.309+.69*u),
      trim-.062+.187*v+.023*u-.065*u**6*v+.032*(1-v)**3*(1-u)**6,h)
    mesh.patch(m.roof,18,6,(u,v)=>lens(u,v,.014))
    mesh.patch(m.tail,16,2,(u,v)=>lens(.013+.93*u,.074+.131*v,.022))
    mesh.patch(m.brake,16,2,(u,v)=>lens(.056+.725*u,.777+.174*v,.024))
    mesh.patch(m.brake,8,5,(u,v)=>lens(.654+.142*u+.078*Math.sin(v*Math.PI),.119+.772*v,.026))
    mesh.patch(m.blinker,14,1,(u,v)=>lens(.068+.517*u,.349+.158*v,.027))
    mesh.patch(m.tail,8,1,(u,v)=>face(s*(.47+.297*u),.193+.029*v,.026))
    mesh.patch(m.seam,1,10,(u,v)=>face(s*(.31+.057*v+.01*u),.425+.296*v,.01))
  }
  mesh.patch(m.seam,18,1,(u,v)=>face((2*u-1)*.317,.418+.01*v,.01))
}

// The X's suspended spoiler leaves a visible gap above the back glass.
// A shallow dark lip follows the hatch on the Model S.
export function sxSpoiler(mesh: Mesh, deck: Panel, sedan: boolean) {
  if (sedan) {
    mesh.patch(m.roof,24,5,(u,v)=>deck((2*u-1)*.945,.011+.286*v,.006+.036*(1-v)*Math.sin(Math.PI*u)))
    return
  }
  const wing: Panel = (u,v,h)=>{
    const [x,y,z] = deck(u,0,0)
    return [x-.062+.203*v,y,z+.153+.026*Math.sin(v*Math.PI)+h]
  }
  for (const s of [-1,1]) {
    mesh.patch(m.trim,5,1,(u,v)=>{
      const y = s*(.534+.145*u)
      const base = deck(y,.37,0), top = wing(y,.48,-.022)
      return [mix(base[0],top[0],v),mix(base[1],top[1],v),mix(base[2],top[2],v)]
    })
    mesh.patch(m.paint,6,1,(u,v)=>wing(s*.908,u,-.027*v))
  }
  mesh.patch(m.paint,24,6,(u,v)=>wing((2*u-1)*.908,v,0))
  mesh.patch(m.trim,24,6,(u,v)=>wing((2*u-1)*.908,v,-.027))
  mesh.patch(m.paint,24,1,(u,v)=>wing((2*u-1)*.908,0,-.027*v))
  mesh.patch(m.paint,24,1,(u,v)=>wing((2*u-1)*.908,1,-.027*v))
  mesh.patch(m.stop,14,1,(u,v)=>wing((2*u-1)*.43,-.013,-.022*v))
}
