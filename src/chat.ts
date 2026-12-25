/// <reference types="vite/client" />
import { ArrowUp, Bookmark, ChevronDown, createElement, KeyRound, MessageCircle, SlidersHorizontal, X } from 'lucide'
import { dictation } from './dictation.ts'
import { chatWindow, element, action, tr } from './chatWindow.ts'
import { clock, profiles, roadLabel } from './labels.ts'
import { spanish, t } from './locale.ts'
import { proposal, type TrafficRequest } from './trafficProtocol.ts'
import { bearings, headingArrow, type DemandChange, type FlowTarget, type MapRotation } from './sim/traffic.ts'
import type { TrafficSimulation } from './sim/simulation.ts'

const configured = import.meta.env.VITE_CHAT_API
const endpoint = configured === 'off' ? '' : configured ?? (import.meta.env.DEV ?
  'https://smart-traffic-chat-test.ilovevideo-cdn.workers.dev' : 'https://smart-traffic-chat.ilovevideo-cdn.workers.dev')
const compass = spanish ? ['Oriente','Sureste','Sur','Suroeste','Poniente','Noroeste','Norte','Noreste'] :
  ['East','Southeast','South','Southwest','West','Northwest','North','Northeast']
function direction(target:FlowTarget) {
  return target.mustTurn ? t('From') + ' ' + compass[bearings.indexOf(target.from)] :
    compass[bearings.indexOf(target.toward)]
}
async function post(path:string, data:object, token?:string, signal?:AbortSignal) {
  const timeout = AbortSignal.timeout(30000)
  const response = await fetch(endpoint + '/v1/' + path, {
    method:'POST',headers:{'Content-Type':'application/json',...(token && {Authorization:'Bearer '+token})},
    signal:signal ? AbortSignal.any([timeout,signal]) : timeout,body:JSON.stringify(data),redirect:'error',
  })
  if (!response.ok) throw response.status
  return response.json()
}

interface Options {
  rotation:()=>MapRotation
  simulation:()=>TrafficSimulation
  phase:()=>string
  library:()=>void
  apply:(changes:DemandChange[])=>DemandChange[]
}
export function trafficChat(options:Options) {
  const {simulation,phase,rotation} = options
  let lastRotation:MapRotation|undefined
  let token = ''
  let expires = 0
  let context:TrafficRequest['context'] = []
  const undo:DemandChange[][] = []
  let pending:AbortController | undefined
  let retry = ''
  let retryRotation:MapRotation = 0
  let sim = simulation()
  let timeline = sim.demand
  // Correlation IDs carry no authorization. getRandomValues also works on
  // local HTTP previews where randomUUID is unavailable.
  const newId = () => crypto.getRandomValues(new Uint32Array(4)).join('-')
  let runId = newId()
  let revision = -1
  let waiting = false
  let lastPhase = ''
  let confirmations:HTMLElement[] = []

  const draft = element('textarea')
  draft.placeholder = tr('Describe a change…','Escribe un cambio…')
  draft.rows = 2
  draft.maxLength=1200
  draft.setAttribute('aria-label',draft.placeholder)
  const code = element('input')
  code.type='password'
  code.autocomplete='off'
  code.maxLength=128
  code.placeholder=tr('Access code','Código de acceso')
  code.setAttribute('aria-label',code.placeholder)
  const chat = chatWindow(()=>{
    if(endpoint) (token ? draft : code).focus({preventScroll:true})
    scroll()
  },()=>voice.hide())
  const rules = element('details','','chat-rules')
  rules.open=true
  const summary = element('summary',tr('Active adjustments','Ajustes activos'))
  const counter = element('b')
  summary.prepend(createElement(SlidersHorizontal))
  summary.append(counter,createElement(ChevronDown))
  const groups = element('div')
  rules.append(summary,groups)
  const replay = element('div','','chat-replay')
  const remaining = element('span')
  const live = element('button',tr('Continue live','Continuar en vivo'))
  live.onclick = ()=>{
    timeline.continueLive()
    update()
    note(tr('Live control resumed. Future events removed from this run.','Control en vivo. Se quitaron los eventos futuros de esta prueba.'))
  }
  replay.append(remaining,live)
  const history = element('div','','chat-log')
  history.setAttribute('role','log')
  history.setAttribute('aria-live','polite')
  const intro = element('div','','chat-intro')
  const heading = element('strong')
  const example = element('button')
  intro.append(createElement(MessageCircle),heading,
    element('p',tr('Change arrivals by road or direction. 100% follows the selected model.',
      'Ajusta las llegadas por vía o sentido. El 100\u00a0% sigue el modelo elegido.')),example)
  history.append(intro)
  const bottom = element('div','','chat-bottom')
  const archive = action(t('My sequences'),Bookmark,()=>{voice.hide();options.library()},true)
  const feedback = element('div','','chat-feedback')
  feedback.setAttribute('role','status')
  const login = element('form','','chat-field')
  const unlock = action(tr('Unlock chat','Activar chat'),KeyRound,()=>{})
  unlock.type = 'submit'
  login.append(code,unlock)
  const composer = element('div','','chat-field')
  composer.append(draft)
  const voice=dictation({
    composer,draft,sync:syncInput,fail,submit:()=>void submit(draft.value),
    context:()=>tr('Traffic percentage on ','Porcentaje de tráfico en ')+roadLabel(timeline.targets[0].road).slice(0,22)+':',
    report:message=>{feedback.textContent=message},
    token:async signal=>{
      if (!token || Date.now()>=expires) throw 401
      const data=await post('traffic/dictation-token',{},token,signal)
      if (!data.token || typeof data.token!=='string') throw Error()
      return data.token
    },
  })
  const send = action(tr('Send','Enviar'),ArrowUp,voice.send)
  send.classList.add('chat-send')
  composer.append(send)
  const tip = tr('Enter sends · Shift + Enter for a new line','Enter envía · Mayús + Enter añade una línea')
  const help = element('small',tip)
  bottom.append(archive,feedback,login,composer,help)
  chat.root.append(rules,replay,history,bottom)

  function syncInput() {
    const blocked = timeline.remaining > 0 && phase() !== 'finished'
    login.hidden = !!token || !endpoint
    composer.hidden = help.hidden = !token
    draft.disabled = blocked
    help.textContent=draft.readOnly ? tr('ElevenLabs · Stop to review before sending','ElevenLabs · Detén para revisar antes de enviar') : tip
    const busy=voice.sync(!!pending || blocked || !token)
    send.disabled = busy || !!pending || blocked || !draft.value.trim()
    example.disabled = blocked || !endpoint || draft.readOnly
    if (!endpoint) feedback.textContent=tr('Chat offline. Saved sequences are available.','Chat sin conexión. Puedes usar tus secuencias.')
  }
  function scroll() {history.scrollTop = history.scrollHeight}
  function note(body:string,style='') {
    intro.hidden=true
    const row=element('div',body,'chat-message '+style)
    history.append(row)
    scroll()
    return row
  }
  function fail(error:unknown) {
    if (error===401) {
      feedback.textContent=token ? tr('Session expired. Enter the code again.','Sesión vencida. Vuelve a ingresar el código.') :
        tr('Incorrect access code.','Código incorrecto.')
      token=''
      syncInput()
      code.focus()
    } else feedback.textContent = error===429 ? tr('Too many requests. Wait a minute.','Límite alcanzado. Espera un minuto.') :
      tr('Request failed. No changes applied.','No se pudo procesar la solicitud. No hubo cambios.')
    if (retry && token) {
      const again=element('button',tr('Retry','Reintentar'))
      again.onclick=()=>void submit(retry,true)
      feedback.append(' ',again)
    }
  }
  login.onsubmit=async e=>{
    e.preventDefault()
    if (unlock.disabled || !code.value) return
    unlock.disabled=true
    feedback.textContent=tr('Checking access…','Verificando acceso…')
    try {
      const auth=await post('session',{code:code.value})
      if (typeof auth.token!=='string' || !Number.isFinite(auth.expires)) throw Error()
      token=auth.token
      expires=auth.expires*1000
      feedback.textContent=''
      syncInput()
      if (retry && !draft.value) draft.value=retry
      if (retry) {
        const button=element('button',tr('Retry last request','Reintentar solicitud'))
        button.onclick=()=>void submit(retry,true)
        feedback.append(button)
      }
      draft.focus()
      syncInput()
    } catch(error) {fail(error)}
    finally {code.value='';unlock.disabled=false}
  }
  example.onclick=()=>{draft.value=example.textContent!;syncInput();(token?draft:code).focus()}
  draft.oninput=syncInput
  draft.onkeydown=e=>{
    if (e.key==='Enter' && !e.isComposing && !e.shiftKey) {
      e.preventDefault()
      if (!e.repeat && !send.disabled) voice.send()
    }
  }
  function cancel() {
    if (!pending) return
    pending.abort()
    pending=undefined
    feedback.textContent=tr('The simulation changed. Request discarded.','La simulación cambió. Se descartó la solicitud.')
  }

  function arrow(target:FlowTarget) {
    const el=element('span',headingArrow(target.toward,rotation()))
    el.dataset.toward=target.toward
    return el
  }
  function orient() {
    const angle=rotation()
    if (lastRotation===angle) return
    lastRotation=angle
    chat.north.textContent='N '+headingArrow('N',angle)
    chat.north.title=angle ? tr('North is to the right','Norte a la derecha') : tr('North is up','Norte arriba')
    for (const el of chat.root.querySelectorAll<HTMLElement>('[data-toward]')) {
      el.textContent=headingArrow(el.dataset.toward!,angle)
    }
  }

  function renderRules() {
    const active = timeline.active
    const playback = timeline.remaining > 0 && phase() !== 'finished'
    replay.hidden=!playback
    remaining.textContent=tr('Replay · ','Reproducción · ') + timeline.remaining
    chat.counts(active.length)
    const state=phase()==='finished' ? tr('Next trial · ','Próxima prueba · ') : tr('Pending · ','Pendiente · ')
    counter.textContent=(timeline.waiting ? state : '') + active.length
    groups.replaceChildren()
    const byRoad=new Map<string,HTMLElement>()
    for (const {targetId,percent} of active) {
      const target=timeline.targets.find(t=>t.targetId===targetId)!
      const road=roadLabel(target.road)
      if (!byRoad.has(road)) {
        const block=element('div')
        block.append(element('strong',road))
        byRoad.set(road,block)
        groups.append(block)
      }
      const row=element('div','','chat-rule')
      const label=element('span')
      label.append(arrow(target),' ',direction(target))
      row.append(label)
      const remove=action(tr('Remove ','Quitar ') + road + ' · ' + direction(target),X,()=>{
        cancel()
        feedback.textContent=''
        retry=''
        const reply=commit([{targetId,percent:100}])
        remember(remove.title,reply)
      })
      remove.disabled=playback
      row.append(element('b',percent+' %'),remove)
      byRoad.get(road)!.append(row)
    }
    if (!active.length) groups.append(element('small',t(profiles[sim.settings.model][0]) + tr(' · Original demand',' · Demanda original')))
  }
  function remember(message:string,reply:string,mapRotation=rotation()) {
    context=[...context,{message,reply,mapRotation}].slice(-3)
  }
  function commit(input:DemandChange[],undoing=false) {
    const running = phase()==='running' || phase()==='paused'
    const time=running ? sim.time : 0
    const previous=timeline.active
    const effective=options.apply(input)
    update()
    if (!effective.length) {
      const message=tr('Those settings are already active.','Esos valores ya están activos.')
      note(message)
      return message
    }
    if (undoing) undo.pop()
    else undo.push(effective.map(({targetId})=>previous.find(c=>c.targetId===targetId) ?? {targetId,percent:100}))
    const row=note('')
    const text=effective.map(({targetId,percent},index)=>{
      const target=timeline.targets.find(t=>t.targetId===targetId)!
      const prefix=roadLabel(target.road)+' · '
      const suffix=direction(target)+' · '+percent+' %'
      row.append(index ? '\n' : '',prefix,arrow(target),' ',suffix)
      return prefix+suffix
    }).join('\n')
    const status=element('strong')
    status.dataset.time=clock(time,true)
    status.textContent=running ? tr('Pending next step','Pendiente del siguiente paso') : tr('✓ Initial settings','✓ Ajustes iniciales')
    if (running) confirmations.push(status)
    row.prepend(status)
    if (effective.some(c=>c.percent===0)) row.append(element('small',
      tr('Existing vehicles continue driving.','Los vehículos que ya circulan siguen su recorrido.')))
    const zero=sim.settings.density===0 || (sim.settings.sideDemand===0 && effective.some(c=>c.targetId.startsWith('cross:')))
    if (zero) row.append(element('small', (sim.settings.density===0 ? t('Traffic density') : t('Side street demand relative to avenue')) +
      tr(' is zero. Increase it to generate arrivals.',' está en cero. Auméntala para generar llegadas.')))
    scroll()
    return text
  }

  async function submit(text:string,again=false) {
    const message=text.trim()
    if (!message || pending || draft.disabled || draft.readOnly) return
    // A retry replays the original request, even if the viewport has rotated.
    const mapRotation=again ? retryRotation : rotation()
    retryRotation=mapRotation
    if (!token || Date.now() >= expires) {retry=message;fail(401);return}
    const controller=new AbortController()
    pending=controller
    retry=''
    if (!again) note(message,'chat-user')
    if (draft.value.trim()===message) draft.value=''
    feedback.textContent=tr('Interpreting…','Interpretando…')
    syncInput()
    const {model,density,sideDemand}=sim.settings
    const req:TrafficRequest={requestId:newId(),runId,revision:timeline.revision,
      scenario:sim.scenario,model,density,sideDemand,active:timeline.active,canUndo:undo.length>0,
      mapRotation,message,language:spanish?'es':'en',context}
    try {
      const data=await post('traffic/interpret',req,token,controller.signal)
      if (pending!==controller) return
      if (simulation().demand!==timeline || req.revision!==timeline.revision || req.runId!==runId ||
          !['runId','requestId','revision','scenario'].every(k=>data[k]===req[k as keyof TrafficRequest])) throw Error()
      const result=proposal(data.result,timeline.targets)
      pending=undefined
      feedback.textContent=''
      let reply:string
      if (result.kind==='apply') reply=commit(result.changes)
      else if (result.kind==='undo') {
        const last=undo.at(-1)
        if (!last) throw Error('No adjustment to undo')
        reply=commit(last,true)
      } else {
        reply=result.question || result.explanation
        const row=note(reply)
        if (result.kind==='clarify') {
          const choices=element('div','','chat-choices')
          for (const target of timeline.targets) {
            const prefix=roadLabel(target.road)+' · '
            const choose=element('button')
            choose.append(prefix,arrow(target),' ',direction(target))
            choose.onclick=()=>{if (draft.readOnly) return;draft.value=prefix+direction(target);draft.focus();syncInput()}
            choices.append(choose)
          }
          row.append(choices)
          scroll()
        }
      }
      remember(message,reply,mapRotation)
    } catch(error) {
      if (controller.signal.aborted) return
      retry=message
      if (!draft.value) draft.value=message
      fail(error)
    } finally {
      if (pending===controller) pending=undefined
      syncInput()
    }
  }

  function update() {
    orient()
    const current=simulation()
    const next=phase()
    const reset=current.demand!==timeline
    if (!reset && next===lastPhase && timeline.revision===revision && timeline.waiting===waiting) return
    if (reset || next==='finished') {
      voice.cancel()
      cancel()
      runId=newId()
      if (current!==sim) {
        undo.length=0
        context=[]
        retry=draft.value=feedback.textContent=''
        history.replaceChildren(intro)
        intro.hidden=false
      }
    }
    if (confirmations.length && (reset || !timeline.waiting || next==='finished')) {
      for (const label of confirmations) label.textContent=timeline.waiting ?
        tr('Not executed','Sin ejecutar') : tr('✓ Applied at ','✓ Aplicado en ')+label.dataset.time
      confirmations=[]
    }
    sim=current
    timeline=current.demand
    revision=timeline.revision
    waiting=timeline.waiting
    lastPhase=next
    heading.textContent=tr('Guide the simulation','Guía la simulación')
    const avenue=roadLabel(timeline.targets[0].road)
    example.textContent=tr('Double arrivals on ','Duplica las llegadas por ')+avenue+
      tr(' heading ',' hacia el ')+compass[bearings.indexOf(timeline.targets[0].toward)].toLowerCase()
    renderRules()
    syncInput()
  }
  update()
  return {update,showControls:chat.showControls}
}
