import { ArrowUpRight, createElement, GripHorizontal, MessageCircle, Minus, PanelRight, X, type IconNode } from 'lucide'
import { spanish, t } from './locale.ts'

export const tr = (en:string, es:string) => spanish ? es : en
export function element<K extends keyof HTMLElementTagNameMap>(type:K, label='', className='') {
  const el = document.createElement(type)
  el.className = className
  el.textContent = label
  return el
}
export function action(label:string, icon:IconNode, handler:()=>void, text=false) {
  const button = element('button','',text ? 'chat-action' : 'icon-button')
  button.type='button'
  button.title=label
  button.setAttribute('aria-label',label)
  button.append(createElement(icon,{'aria-hidden':'true'}))
  if (text) button.append(label)
  button.onclick=handler
  return button
}

export function chatWindow(focus:()=>void,onHide:()=>void) {
  const panel = document.querySelector('aside')!
  const tab = document.querySelector<HTMLButtonElement>('#tab-chat')!
  const controls = document.querySelector<HTMLButtonElement>('#tab-controls')!
  const root = element('div')
  root.id = 'traffic-chat'
  root.setAttribute('role','region')
  root.setAttribute('aria-label',tr('Traffic chat','Chat de tráfico'))
  root.hidden = true
  const bar = element('div','','chat-bar')
  const back = element('button',t('Controls'))
  const title = element('strong','Chat')
  const north = element('span','','chat-north')
  title.append(north)
  const grip = createElement(GripHorizontal)
  const detach = action(tr('Float chat','Desacoplar chat'),ArrowUpRight,()=>open(true))
  const dock = action(tr('Dock right','Acoplar a la derecha'),PanelRight,()=>open(false))
  const hide = action(tr('Minimize chat','Minimizar chat'),Minus,()=>close(true))
  const exit = action(tr('Close chat','Cerrar chat'),X,()=>close(false))
  bar.append(back,grip,title,detach,dock,hide,exit)
  const restore = action(tr('Open chat','Abrir chat'),MessageCircle,()=>open(floating),true)
  restore.id='chat-restore'
  const count = element('b','0')
  restore.append(count)
  document.getElementById('stage')!.append(restore)
  root.append(bar)
  panel.append(root)
  tab.prepend(createElement(MessageCircle))
  tab.setAttribute('aria-controls',root.id)

  let floating = false
  let minimized = false
  let rect = {x:innerWidth-420,y:90,w:390,h:Math.min(610,innerHeight-125)}
  const overlay = () => innerWidth <= 970 || document.body.classList.contains('camera-open')
  function layout() {
    if (!floating || root.hidden) return
    const w = Math.min(innerWidth - 12,Math.max(285,rect.w))
    const h = Math.min((visualViewport?.height ?? innerHeight) - 12, Math.max(310,rect.h))
    const x = Math.max(6,Math.min(rect.x,innerWidth - w - 6))
    const y = Math.max(6,Math.min(rect.y,(visualViewport?.height ?? innerHeight) - h - 6))
    rect = {x,y,w,h}
    Object.assign(root.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'})
  }
  function sync() {
    const panelVisible = panel.getClientRects().length > 0
    if (!root.hidden && !floating && !panelVisible) onHide()
    restore.hidden = panelVisible ? !minimized : floating && !root.hidden
  }
  function open(float:boolean) {
    floating = float
    minimized = false
    if (!float) {
      if (document.body.classList.contains('expanded')) document.getElementById('expand')!.click()
      document.body.classList.remove('hide-panel')
      if (overlay()) document.body.classList.add('show-panel')
    } else document.body.classList.remove('show-panel')
    panel.classList.toggle('chat-open',!float)
    root.classList.toggle('floating',float)
    root.hidden = false
    const host = float ? document.body : panel
    if (root.parentElement !== host) host.append(root)
    back.hidden = detach.hidden = float
    dock.hidden = !float
    if (!float) {
      root.removeAttribute('style')
      panel.scrollTop=0
    }
    layout()
    sync()
    focus()
  }
  function close(minimize:boolean) {
    minimized = minimize
    root.hidden=true
    onHide()
    panel.classList.remove('chat-open')
    if (overlay() && !floating && minimize) document.body.classList.remove('show-panel')
    if (!minimize) floating=false
    sync()
    if (!restore.hidden) restore.focus()
    else tab.focus()
  }
  back.onclick = () => close(false)
  controls.onclick = () => {if (floating && !root.hidden) close(false)}
  tab.onclick = () => open(false)
  root.addEventListener('keydown',event=>{
    if (event.key==='Escape' && !event.isComposing) close(true)
  })
  const observer = new MutationObserver(sync)
  observer.observe(document.body,{attributes:true,attributeFilter:['class']})
  window.addEventListener('resize',()=>{layout();sync()})
  visualViewport?.addEventListener('resize',()=>{
    layout()
    panel.style.setProperty('--keyboard',Math.max(0,innerHeight - visualViewport!.height)+'px')
  })
  function draggable(el:HTMLElement,edge='') {
    el.onpointerdown = event=>{
      if (!floating || event.button!==0 || (event.target as Element).closest('button')) return
      event.preventDefault()
      el.setPointerCapture(event.pointerId)
      const initial = {...rect}
      el.onpointermove = e=>{
        if (e.pointerId !== event.pointerId) return
        const dx = e.clientX-event.clientX, dy = e.clientY-event.clientY
        rect = {...initial}
        if (!edge) {rect.x += dx; rect.y += dy}
        if (edge.includes('e')) rect.w = Math.min(innerWidth - rect.x - 6, initial.w+dx)
        if (edge.includes('s')) rect.h = Math.min(innerHeight - rect.y - 6, initial.h+dy)
        if (edge.includes('w')) {rect.x = Math.max(6,Math.min(initial.x+dx,initial.x+initial.w-285)); rect.w += initial.x-rect.x}
        if (edge.includes('n')) {rect.y = Math.max(6,Math.min(initial.y+dy,initial.y+initial.h-310)); rect.h += initial.y-rect.y}
        layout()
      }
      el.onlostpointercapture = ()=>{el.onpointermove=null}
    }
  }
  draggable(bar)
  for (const edge of ['n','s','e','w','ne','nw','se','sw']) {
    const handle = element('div','','chat-resize '+edge)
    handle.style.cursor = edge+'-resize'
    root.append(handle)
    draggable(handle,edge)
  }
  sync()
  return {root, north, showControls() { if (!root.hidden) close(false) }, counts(n:number) {
    count.textContent=String(n)
    tab.dataset.count=n ? String(n) : ''
  }}
}
