import { t } from './locale.ts'
import type { Vehicle } from './sim/simulation.ts'
import { appearance, catalog, finishes, qrobus, steel, teslaFinishes, transitBlue } from './render/fleet/catalog.ts'
import { onRendererChange, renderFleet } from './render/fleet/renderer.ts'

export function fleetViewer() {
  const dialog = document.querySelector<HTMLDialogElement>('#fleet')!
  const canvas = dialog.querySelector('canvas')!
  const c = canvas.getContext('2d')!
  const select = dialog.querySelector('select')!
  const count = dialog.querySelector<HTMLElement>('#model-count')!
  const spin = dialog.querySelector<HTMLButtonElement>('#spin')!
  const swatches = dialog.querySelector<HTMLElement>('#finishes')!
  const paintOptions = dialog.querySelector<HTMLElement>('#paint-options')!
  const busCaption = dialog.querySelector<HTMLElement>('#bus-caption')!
  const steelCaption = dialog.querySelector<HTMLElement>('#steel-caption')!
  const paints = [...finishes,...teslaFinishes]
  let model = catalog[0], color = finishes[14], angle = -2.27, pitch = 0.24

  for (const d of catalog) select.add(new Option(d.name))
  for (const paint of paints) {
    const button = document.createElement('button')
    const hex = '#' + paint.toString(16).padStart(6,'0')
    button.style.backgroundColor = hex
    button.setAttribute('aria-label',t('Preview color') + ' ' + hex)
    button.onclick = () => { color = paint; refresh() }
    swatches.append(button)
  }

  function draw() {
    const radius = 1.78*Math.hypot(model.length,model.width)
    const sin = Math.sin(pitch), cos = Math.cos(pitch)
    // Keep the highest and nearest corners clear of the controls at any angle.
    const span = Math.abs(Math.cos(angle))*model.length/2 + Math.abs(Math.sin(angle))*(model.width/2+0.13)
    const mid = model.height*0.46
    const low = (sin*span + mid*cos)/(radius-span*cos+mid*sin)
    const high = (sin*span + (model.height-mid+0.11)*cos)/(radius+span*cos-(model.height-mid+0.11)*sin)
    const focal = Math.min(model===qrobus || model.tesla ? 1800 : 1530,266/low,326/high)
    const camera = {x:-radius*cos,y:0,dx:1,dy:0,
      lens:{height:radius*sin+mid,sin,cos,focal}}
    c.clearRect(0,0,canvas.width,canvas.height)
    const finish = model===qrobus ? transitBlue : model.tesla && model.pickup ? steel : color
    renderFleet(c,[{model,color:finish,angle,x:0,y:0,roll:0,braking:false,indicator:0}],'day',camera)
  }
  onRendererChange(() => { if (dialog.open) draw() })
  function refresh() {
    select.selectedIndex = catalog.indexOf(model)
    count.textContent = String(select.selectedIndex+1).padStart(3,'0') + ' / ' + catalog.length
    canvas.setAttribute('aria-label',model.name)
    const steelBody = model.tesla && model.pickup
    paintOptions.inert = model === qrobus || steelBody
    busCaption.inert = model !== qrobus
    steelCaption.inert = !steelBody
    const extraColors = model.tesla && !steelBody
    swatches.classList.toggle('tesla',extraColors)
    for (const [index,button] of Array.from(swatches.querySelectorAll('button')).entries()) {
      button.hidden = !extraColors && index>=finishes.length
      button.setAttribute('aria-pressed',String(paints[index]===color))
    }
    draw()
  }
  const choose = (index: number) => {
    model = catalog[index]
    if (!model.tesla && teslaFinishes.includes(color)) color = finishes[14]
    refresh()
  }
  const step = (n: number) => choose((select.selectedIndex+n+catalog.length)%catalog.length)
  select.onchange = () => choose(select.selectedIndex)
  dialog.querySelector<HTMLButtonElement>('#prev-car')!.onclick = () => step(-1)
  dialog.querySelector<HTMLButtonElement>('#next-car')!.onclick = () => step(1)

  function orbit(x: number, y: number) {
    angle += x
    pitch = Math.max(0.06,Math.min(1.5,pitch+y))
    draw()
  }
  let animation = 0
  function stop() {
    cancelAnimationFrame(animation)
    spin.ariaPressed = 'false'
  }
  spin.onclick = () => {
    if (spin.ariaPressed==='true') return stop()
    spin.ariaPressed = 'true'
    let last = performance.now()
    function rotate(now: number) {
      orbit(Math.min(80,now-last)*0.00077,0)
      last = now
      animation = requestAnimationFrame(rotate)
    }
    animation = requestAnimationFrame(rotate)
  }
  dialog.onclose = stop
  let x = 0, y = 0
  canvas.onpointerdown = e => {
    stop()
    x = e.clientX
    y = e.clientY
    canvas.setPointerCapture(e.pointerId)
    canvas.focus()
  }
  canvas.onpointermove = e => {
    if (!canvas.hasPointerCapture(e.pointerId)) return
    orbit((e.clientX-x)*0.012,(e.clientY-y)*0.009)
    x = e.clientX
    y = e.clientY
  }
  canvas.onkeydown = e => {
    if (!['ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].includes(e.key)) return
    e.preventDefault()
    stop()
    orbit(e.key==='ArrowLeft' ? -0.15 : e.key==='ArrowRight' ? 0.15 : 0,
      e.key==='ArrowUp' ? 0.1 : e.key==='ArrowDown' ? -0.1 : 0)
  }
  function open(vehicle?: Vehicle) {
    if (vehicle) {
      const look = appearance(vehicle)
      model = look.model
      if (model !== qrobus && !(model.tesla && model.pickup)) color = look.color
    }
    angle = model === qrobus ? 2.34 : -2.27
    pitch = model === qrobus ? 0.15 : model.tesla ? 0.12 : 0.24
    dialog.showModal()
    refresh()
    canvas.focus()
  }
  document.querySelectorAll<HTMLButtonElement>('.open-fleet').forEach(button => button.onclick = () => open())
  return open
}
