import type { Design } from './catalog.ts'
import type { Panel } from './fascia.ts'
import { material as m, mix, type Mesh, type Point } from './mesh.ts'
import { sxHeadlamp, sxNose, sxSpoiler, sxTail } from './teslaSX.ts'

const arch = (t: number) => 4*t*(1-t)

// The sill, wheel openings and bumper corners share the same cross section.
// Use flat folds on the pickup and rolled shoulders on the passenger cars.
export function teslaBody(mesh: Mesh, d: Design) {
  const {width, length, radius, pickup, sport, rearAxle, frontAxle, teslaSX} = d
  const modelX = teslaSX && !sport
  const a = length/2, w = width/2
  const sill = pickup ? .25 : sport ? .136 : .166
  const end = a - (pickup ? .09 : .31)
  const waist = (x: number) => {
    const t = x/end
    if (pickup) return 1.066-.104*t
    if (teslaSX) return (sport ? .939 : 1.116) - .043*t - .124*Math.max(0,t)**8 + .039*t**4
    return (sport ? .986 : 1.093) - .053*t - .155*Math.max(0,t)**8 + .039*t**4
  }
  const halfWidth = (t: number) => pickup ? w-.102*Math.max(0,1-t*3) :
    w-.039*t**8-.068*(1-t)**6+.015*Math.sin(t*Math.PI*3)
  const flank = (side: number): Panel => (x,t,h) => {
    const inset = Math.max(0,1-(x/1.43)**4)
    const crease = Math.exp(-((t-.315+.062*x)**2)*264)
    const sculpt = pickup ? 0 : inset*(.059*Math.sin(t*Math.PI)**2+.023*crease)
    return [x,side*(halfWidth(t)-sculpt+h),mix(sill,waist(x),t)]
  }
  mesh.box(m.trim,0,0,sill+.06,length-.46,width-.52,.136)
  for (const s of [-1,1]) {
    const side = flank(s)
    const gap = radius+.022
    const wall = (left: number,right: number) => {
      mesh.patch(m.paint,pickup ? 1 : 10,pickup ? 3 : 18,(u,v)=>side(mix(left,right,u),v,0))
    }
    wall(-end,rearAxle-gap)
    wall(rearAxle+gap,frontAxle-gap)
    wall(frontAxle+gap,end)
    for (const x of [rearAxle,frontAxle]) {
      // Traverse the opening from sill to sill. A flat top and chamfered
      // corners give the Cybertruck its polygonal wheel wells.
      const outline = (r: number) => {
        const pts = [[-r,sill]]
        if (pickup) pts.push([-r,radius+.118],[-r*.58,radius+r],[r*.58,radius+r],[r,radius+.118])
        else for (let i=0;i<=22;i++) {
          const t = Math.PI*i/22
          pts.push([-r*Math.cos(t),radius+r*Math.sin(t)])
        }
        pts.push([r,sill])
        return pts
      }
      const inner = outline(gap), outer = outline(gap+(pickup ? .061 : sport ? .029 : .044))
      const n = inner.length-1
      const lip = (i: number, v: number, depth: number): Point => {
        const dx = mix(inner[i][0],outer[i][0],v), z = mix(inner[i][1],outer[i][1],v)
        return [x+dx,s*(w+.023-.012*v+depth),z]
      }
      mesh.patch(m.paint,n-2,pickup ? 3 : 10,(u,v)=>{
        const [dx,z] = inner[1+Math.round(u*(n-2))]
        return side(x+dx,mix((z-sill)/(waist(x+dx)-sill),1,v),0)
      })
      mesh.patch(m.trim,n,1,(u,v)=>lip(Math.round(u*n),0,-.275*v))
      mesh.patch(m.trim,n,1,(u,v)=>{
        const [px,y,z] = lip(Math.round(u*n),0,-.275)
        return [mix(px,x,v),y,mix(z,radius,v)]
      })
      mesh.patch(sport ? m.paint : m.trim,n,2,(u,v)=>lip(Math.round(u*n),v,.012*arch(v)))
      mesh.patch(sport ? m.paint : m.trim,n,1,(u,v)=>lip(Math.round(u*n),1,-.126*v))
    }
    const left = rearAxle+gap, right = frontAxle-gap
    mesh.patch(m.trim,12,4,(u,v)=>side(mix(left,right,u),(sport ? .075 : .158)*v,.017))
    if (pickup) {
      for (const [from,to] of [[-end,rearAxle-gap],[frontAxle+gap,end]]) {
        mesh.patch(m.trim,1,1,(u,v)=>side(mix(from,to,u),.25*v,.018))
      }
    } else {
      // Side repeater camera recessed into the fender, just ahead of the door.
      mesh.patch(m.trim,4,1,(u,v)=>side(right-.037+.146*u,.821-.072*v*arch(u)-.019*u,.009))
      mesh.patch(m.glass,4,1,(u,v)=>side(right-.011+.083*u,.806-.038*v*arch(u)-.019*u,.014))
      mesh.patch(m.blinker,3,1,(u,v)=>side(right+.08*u,.811+.016*v,.019))
      const tail = modelX ? .71 : teslaSX ? .749 : .802
      mesh.patch(m.roof,6,2,(u,v)=>side(-end+.156*u,tail+.091*v+.083*(1-v)*u,.008))
      mesh.patch(m.tail,6,1,(u,v)=>side(-end+.126*u,tail+.008+.044*v+.052*(1-v)*u,.014))
    }
    const cuts = pickup ? [-.71,.24,1.18] : [rearAxle+.105,modelX ? -.07 : -.225,right-.042]
    for (const x of cuts) {
      const rear = x===cuts[0]
      mesh.patch(m.seam,1,18,(u,v)=>{
        const dx = rear && !pickup ? .443*(1-v)**1.38 : .038*arch(v)
        return side(x+.01*u+dx,mix(pickup ? .169 : sport ? .083 : .136,1,v),.007)
      })
      if (!pickup && x<0) {
        const handle = modelX ? cuts[1]+(rear ? -.248 : .02) : x+.082
        mesh.patch(m.trim,8,2,(u,v)=>side(handle+.222*u,.84+.017*u**5+(.024+.023*u**4)*(v-.5),.01))
      }
    }
    const mirror = pickup ? 1.084 : d.front-(teslaSX ? .227 : .355)
    const z = waist(mirror)
    mesh.oval(m.trim,mirror,s*w,z+.018,.065,.137,.031)
    if (pickup) {
      mesh.patch(m.trim,1,1,(u,v)=>[mirror+.084-.16*u,s*(w+.195*v),z+.043+.115*u*(1-.66*v)])
      mesh.patch(m.darkGlass,1,1,(u,v)=>[mirror-.076,s*(w+.195*u),z+.043+.115*v*(1-.66*u)])
      mesh.patch(m.trim,1,1,(u,v)=>[mirror+.084-.16*u,s*w,z+.043+.115*u*v])
    } else {
      mesh.oval(m.paint,mirror,s*(w+.095),z+.072,.098,.128,.063)
      mesh.oval(m.darkGlass,mirror-.064,s*(w+.098),z+.059,.042,.117,.049)
    }
  }

  for (const e of [-1,1]) {
    const face: Panel = (u,t,h) => {
      const y = pickup ? u : u*(1.42-.42*u*u)
      const curve = pickup ? .036+.054*Math.abs(u) : .31*(.61*u*u+.39*u**6)
      const lip = e>0 ? .054 : .123
      const lower = (e>0 ? .088 : .152)*Math.max(0,1-2*t)**1.35
      const fold = e>0 ? .026*Math.exp(-((t-.387)**2)*535) : .034*Math.exp(-((t-.662)**2)*89)
      const tuck = pickup ? 0 : (1-u*u)*(lower+lip*Math.max(0,2*t-1)**2+fold)
      const drop = teslaSX ? .105 : sport ? .155 : .177
      const z = waist(e*end) - (!pickup && e>0 ? drop*(1-u**4) : 0)
      return [e*(a-curve-tuck+h),y*halfWidth(t),mix(sill,z,t)]
    }
    mesh.patch(m.paint,pickup ? 2 : 36,pickup ? 3 : 18,(u,v)=>face(2*u-1,v,0))
    lights(mesh,face,e,d)
    if (!pickup) {
      const deck: Panel = (u,v,h) => {
        const [x,y,z] = face(u,1,0), base = e>0 ? d.front : d.back
        const ridge = Math.exp(-((Math.abs(u)-.67+.12*v)**2)*105)
        const k = mix(x,base,v)
        const line = mix(z,waist(base),v)
        return [k,mix(y,u*halfWidth(1),v),mix(line,waist(k),u**8)+h+
          (1-u**4)*(.045*v+(e>0 ? .034 : .012)*arch(v))+.021*ridge*arch(v)]
      }
      mesh.patch(m.paint,36,12,(u,v)=>deck(2*u-1,v,0))
      if (e>0) {
        for (const s of [-1,1]) {
          mesh.patch(m.seam,1,12,(u,v)=>deck(s*(.436+.33*v+.008*u),v,.004))
          if (teslaSX) sxHeadlamp(mesh,face,deck,s)
          else headlamp(mesh,face,deck,s,d)
        }
        if (!teslaSX && !d.lightBar) badge(mesh,deck,0,.167)
      } else if (teslaSX) {
        sxSpoiler(mesh,deck,sport)
      } else {
        mesh.patch(m.paint,24,6,(u,v)=>deck((2*u-1)*.98,.37*v,.004+.041*arch(v)*arch(u)))
      }
    }
  }
  if (pickup) vault(mesh,d,end,waist)
  else canopy(mesh,d,halfWidth(1),waist)
}

// One continuous arc from the hatch to the hood. The roof and both side
// windows meet along this curve, including the windshield pillars.
function canopy(mesh: Mesh, d: Design, width: number, waist: (x: number)=>number) {
  const {back,front,height,sport} = d
  const modelX = d.teslaSX && !sport
  const arc = (t: number) => {
    const wave = Math.sin(Math.PI*t)*(1+(modelX ? .35 : .237)*(t-.5))
    return 1-Math.max(0,1-wave)**(modelX ? 1.47 : d.teslaSX ? 1.28 : 1.19)
  }
  const edge = (t: number): Point => {
    const x = mix(back,front,t)
    return [x,width-(sport ? .139 : .15)*arc(t),
      mix(waist(x),height-.052,arc(t))]
  }
  const roof: Panel = (u,t,h) => {
    const [x,y,z] = edge(t)
    return [x,u*y,z+.045*(1-u**4)+.007*(1-u*u)*arc(t)+h]
  }
  mesh.patch(m.paint,24,36,(u,v)=>roof(2*u-1,v,0))
  mesh.patch(m.trim,24,34,(u,v)=>roof((2*u-1)*.926,v,.005))
  const windshield = modelX ? .491 : .638
  for (const [mat,start,end] of [[m.glass,.014,.348],[m.darkGlass,.351,windshield-.003],[m.screen,windshield,.983]]) {
    mesh.patch(mat,22,12,(u,v)=>roof((2*u-1)*(.904-.04*(2*v-1)**8),mix(start,end,v),.011))
  }
  if (!modelX) mesh.patch(m.stop,8,1,(u,v)=>roof((u-.5)*.48,.04+.025*v,.016))

  for (const s of [-1,1]) {
    const window: Panel = (t,v,h) => {
      const [x,y,z] = edge(t)
      return [x,s*(mix(width,y,v)+.028*arch(v)*arc(t)+h),mix(waist(x),z,v)]
    }
    mesh.patch(m.paint,36,6,(u,v)=>window(u,v,0))
    if (modelX) {
      // Hinged roof sections above the two rear doors.
      mesh.patch(m.roof,4,8,(u,v)=>roof(s*(.111+.82*u),.204+.278*v,.016))
      mesh.patch(m.darkGlass,8,8,(u,v)=>roof(s*(.152+.713*u),.216+.251*v,.021))
    }
    const tip = d.teslaSX ? .113 : .148
    const pillar = modelX ? .602 : d.teslaSX ? .568 : .535
    const pane: Panel = (t,v,h) => {
      const lift = .024+.794*Math.exp(-22*(t-tip))
      return window(t,mix(lift,.906-.15*(2*t-1)**6,v),h)
    }
    mesh.patch(m.trim,32,6,(u,v)=>pane(mix(tip,.952,u),v,.009))
    for (const [left,right] of [[tip+.009,.259],[.274,pillar-.022],[pillar+.024,.94]]) {
      mesh.patch(m.glass,14,5,(u,v)=>{
        const shift = .029*v*(left<.2 ? 0 : 1)
        return pane(mix(left,right,u)-shift,.056+.883*v,.017)
      })
    }
  }
}

// Four planar sections keep the crease at the apex sharp. The rear section
// is a ribbed retractable bed cover, flush between the two sail panels.
function vault(mesh: Mesh, d: Design, end: number, waist: (x: number)=>number) {
  const peak = .438, w = d.width/2
  const rise = (x: number) => x<peak ? (x+end)/(end+peak) : (end-x)/(end-peak)
  const roof: Panel = (u,x,h) => [x,u*(w-.182*rise(x)),waist(x)+(d.height-waist(peak))*rise(x)+h]
  for (const [left,right,mat] of [[-end,-.68,m.trim],[-.68,peak,m.darkGlass],
      [peak,1.81,m.screen],[1.81,end,m.paint]]) {
    mesh.patch(m.paint,2,1,(u,v)=>roof(2*u-1,mix(left,right,v),0))
    if (mat!==m.paint) {
      mesh.patch(m.trim,2,1,(u,v)=>roof((2*u-1)*.946,mix(left,right,v),.005))
      mesh.patch(mat,2,1,(u,v)=>roof((2*u-1)*.902,mix(left+.019,right-.012,v),.012))
    }
  }
  for (let x=-end+.054;x< -.68;x+=.084) {
    mesh.patch(m.roof,1,1,(u,v)=>roof((2*u-1)*.896,x+v*.021,.016))
  }
  for (const s of [-1,1]) {
    const side: Panel = (x,t,h) => {
      const [,y,z] = roof(1,x,0)
      return [x,s*(mix(w,y,t)+h),mix(waist(x),z,t)]
    }
    for (const [left,right] of [[-end,peak],[peak,end]]) {
      mesh.patch(m.paint,1,1,(u,v)=>side(mix(left,right,u),v,0))
    }
    const pane: Panel = (x,t,h) => side(x,mix(.051/rise(x),1-.039/rise(x),t),h)
    for (const [left,right] of [[-.71,.24],[.24,peak],[peak,1.848]]) {
      mesh.patch(m.trim,1,1,(u,v)=>pane(mix(left,right,u),v,.006))
      mesh.patch(m.glass,1,1,(u,v)=>pane(mix(left===peak ? peak : left+.045,
        right===peak ? peak : right-.048,u),.04+.89*v,.012))
    }
    // Bevel from the hood and tailgate to the transverse light strips.
    for (const e of [-1,1]) {
      mesh.patch(m.paint,1,1,(u,v)=>[e*(end+.054*(1-u)*v),s*w*u,waist(e*end)])
    }
  }
}

function badge(mesh: Mesh, panel: Panel, x: number, y: number) {
  mesh.patch(m.chrome,8,1,(u,v)=>panel(x+.108*(u-.5),y+.014*v-.017*(2*u-1)**2,.014))
  mesh.patch(m.chrome,1,2,(u,v)=>panel(x+.033*(u-.5)*(.13+.87*v),y-.076*(1-v),.014))
}

function headlamp(mesh: Mesh, face: Panel, deck: Panel, s: number, d: Design) {
  // The lens wraps around the leading edge of the hood. Juniper's thin
  // daytime lamps extend the central bar, the original Y has a deeper pod.
  const lens: Panel = (u,v,h) => {
    const y = s*mix(d.lightBar ? .355 : .427,.988,u)
    const drop = d.lightBar ? .071 : d.sport ? .104 : .152
    const sweep = d.lightBar ? .017 : d.sport ? .093 : .245
    const base = d.lightBar || d.sport ? .57+.29*u : .25+.75*arch(u)
    const t = mix(-drop*base,sweep*(.22+.78*u),v)
    return t<0 ? face(y,1+t,h) : deck(y,t,h)
  }
  mesh.patch(m.roof,20,8,(u,v)=>lens(u,v,.011))
  mesh.patch(m.glass,18,5,(u,v)=>lens(.041+.907*u,.128+.76*v,.017))
  mesh.patch(m.headlight,20,2,(u,v)=>lens(.008+.962*u,.113+.37*u**6+(d.lightBar ? .429 : .182)*v,.025))
  mesh.patch(m.headlight,10,2,(u,v)=>lens(.45+.277*u,.43+.144*v,.024))
  mesh.patch(m.blinker,10,2,(u,v)=>lens(.61+.329*u,.106+.32*v,.027))
}

// Small raised lettering follows the curvature of the liftgate.
function wordmark(mesh: Mesh, face: Panel, y: number) {
  const letters = [
    [[0,1,1,1],[.5,1,.5,0]], [[0,1,1,1],[0,.51,.9,.51],[0,0,1,0]],
    [[0,1,1,1],[0,1,0,.5],[0,.5,1,.5],[1,.5,1,0],[1,0,0,0]],
    [[0,1,0,0],[0,0,1,0]], [[0,0,.5,1],[.5,1,1,0],[.24,.4,.76,.4]]
  ]
  for (const [i,lines] of letters.entries()) for (const [x0,y0,x1,y1] of lines) {
    mesh.patch(m.chrome,1,1,(u,v)=>face((i-2)*.102+.047*(mix(x0,x1,u)-.5)-.009*(y1-y0)*v,
      y+.047*mix(y0,y1,u)+.009*(x1-x0)*v,.017))
  }
}

function lights(mesh: Mesh, face: Panel, e: number, d: Design) {
  const {pickup,lightBar,sport} = d
  const front = e>0
  const panel = (mat: number, y: number, w: number, h: number, depth: number) =>
    mesh.patch(mat,32,4,(u,v)=>face((2*u-1)*w*(1-.077*(2*v-1)**4),y+(v-.5)*h,depth))

  if (pickup) {
    panel(m.trim,.169,1,.33,.021)
    panel(m.trim,.932,.995,.131,.012)
    panel(front ? m.headlight : m.tail,.94,.979,.057,.024)
    if (front) {
      panel(m.grille,.16,.676,.172,.031)
      mesh.box(m.trim,d.length/2-.082,0,.364,.156,1.46,.167)
      mesh.patch(m.grille,1,1,(u,v)=>[d.length/2,1.16*(u-.5),.306+.102*v])
      for (const z of [.326,.359,.392]) mesh.box(m.roof,d.length/2-.002,0,z,.004,1.164,.009)
    }
    for (const s of [-1,1]) {
      const strip = (mat: number, z: number, h: number, depth: number) =>
        mesh.patch(mat,10,2,(u,v)=>face(s*(.627+.339*u),z+h*(v-.5),depth))
      if (front) {
        strip(m.trim,.37,.083,.014)
        strip(m.headlight,.368,.024,.022)
        mesh.patch(m.marker,1,1,(u,v)=>face(s*(.944+.043*u),.345+.038*v,.026))
      } else strip(m.brake,.941,.064,.027)
      strip(m.blinker,.941,.063,.031)
    }
    if (front) return
  } else if (d.teslaSX) {
    if (front) return sxNose(mesh,face,sport)
    sxTail(mesh,face,sport)
    badge(mesh,face,0,.945)
  } else if (front) {
    mesh.patch(m.trim,28,2,(u,v)=>face((2*u-1)*(.733-.152*v),.086+.257*v,.006))
    mesh.patch(m.grille,28,3,(u,v)=>face((2*u-1)*(.679-.136*v),.107+.168*v,.012))
    mesh.patch(m.roof,24,1,(u,v)=>face((2*u-1)*.922,.029+.048*v,.021))
    if (lightBar) {
      panel(m.trim,.966,.405,.067,.008)
      panel(m.headlight,.973,.398,.044,.018)
    }
    // A narrow ledge above the intake catches the light under the nose.
    mesh.patch(m.paint,30,3,(u,v)=>face((2*u-1)*.88,.327+.032*v,.002+.003*arch(v)))
    if (!sport) for (const s of [-1,1]) {
      const y = lightBar ? .57 : .385
      mesh.patch(m.trim,10,2,(u,v)=>face(s*(.593+.363*u),y-.018*u+.142*(v-.5)*u**.38,.012))
      mesh.patch(m.blinker,8,1,(u,v)=>face(s*(.682+.219*u),y-.02*u+.04*v,.019))
    }
    return
  } else {
    mesh.patch(m.trim,28,4,(u,v)=>face((2*u-1)*.981,(sport ? .205 : .303)*v*(1-.56*(2*u-1)**6),.014))
    if (lightBar) {
      panel(m.roof,.814,.988,.201,.01)
      panel(m.tail,.78,.982,.054,.018)
      wordmark(mesh,face,.825)
    } else if (sport) wordmark(mesh,face,.796)
    else badge(mesh,face,0,.842)
    for (const s of [-1,1]) {
      mesh.patch(m.tail,8,1,(u,v)=>face(s*(.623+.237*u),.284+.032*v+.03*u,.02))
      const lamp: Panel = (t,v,h)=>face(s*(.313+.687*t),.735+.029*t+.133*v+.041*(1-v)*(2*t-1)**4,h)
      mesh.patch(m.trim,20,4,(u,v)=>lamp(u,v,.011))
      mesh.patch(m.brake,20,2,(u,v)=>lamp(u,.656+.29*v,.022))
      if (!lightBar) {
        mesh.patch(m.tail,12,2,(u,v)=>lamp(u*.708,.049+.228*v,.02))
        mesh.patch(m.brake,4,3,(u,v)=>lamp(.619+.092*u+.043*v,v,.024))
      }
      mesh.patch(m.blinker,8,2,(u,v)=>lamp(.41+.53*u,.296+.291*v,.027))
    }
  }
  const plate = lightBar ? .194 : .548
  panel(m.trim,plate,pickup ? .256 : .226,.177,.026)
  mesh.patch(m.plate,12,2,(u,v)=>face((u-.5)*(pickup ? .45 : .397),plate+.137*(v-.5),.032))
}
