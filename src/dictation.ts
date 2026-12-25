import { Mic, Pause, Play, Square } from 'lucide'
import { action, element, tr } from './chatWindow.ts'
import { spanish } from './locale.ts'
import { scribeSegment } from './scribe.ts'

interface Options {
  composer:HTMLElement
  draft:HTMLTextAreaElement
  token:(signal:AbortSignal)=>Promise<string>
  context:()=>string
  sync:()=>void
  submit:()=>void
  report:(message:string)=>void
  fail:(error:unknown)=>void
}

export function dictation(options:Options) {
  const {composer,draft}=options
  const mic=action(tr('Start dictation','Iniciar dictado'),Mic,start)
  mic.classList.add('dictate')
  const status=element('div','','voice-status')
  const label=element('span')
  label.setAttribute('role','status')
  const time=element('span','','voice-timer')
  time.setAttribute('role','timer')
  status.append(label,time)
  const pause=action(tr('Pause dictation','Pausar dictado'),Pause,()=>finish('pause'))
  const resume=action(tr('Resume dictation','Reanudar dictado'),Play,start)
  const stop=action(tr('Stop dictation','Detener dictado'),Square,()=>finish('stop'))
  stop.classList.add('voice-stop')
  composer.append(mic,status,pause,resume,stop)
  let state:'idle'|'starting'|'listening'|'paused'|'finishing'='idle'
  let intent:'stop'|'pause'|'send'='stop'
  let segment:ReturnType<typeof scribeSegment>|undefined
  let timer:number|undefined
  let elapsed=0
  let started=0
  let captured=false
  const placeholder=draft.placeholder
  const labels={
    idle:'',starting:tr('Connecting…','Conectando…'),listening:tr('Listening','Escuchando'),
    paused:tr('Paused','En pausa'),finishing:tr('Finishing…','Finalizando…'),
  }
  function tick() {
    const seconds=Math.floor((elapsed+(started ? performance.now()-started : 0))/1000)
    time.textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
    if (seconds>=120 && state==='listening') finish('stop')
  }
  function display(next:typeof state) {
    if (started) elapsed+=performance.now()-started
    clearInterval(timer)
    started=next==='listening' ? performance.now() : 0
    state=next
    const idle=state==='idle'
    composer.dataset.voice=state
    status.hidden=idle
    label.textContent=labels[state]
    draft.readOnly=!idle
    draft.placeholder=idle ? placeholder : tr('Speak your instruction…','Di tu instrucción…')
    mic.hidden=!idle
    pause.hidden=state!=='listening'
    resume.hidden=state!=='paused'
    stop.hidden=idle
    stop.disabled=state==='finishing'
    if (started) timer=window.setInterval(tick,250)
    tick()
    options.sync()
  }
  function start() {
    if (mic.disabled || segment || draft.disabled) return
    if (state==='idle') elapsed=0
    const prefix=draft.value
    captured=false
    options.report('')
    intent='stop'
    display('starting')
    segment=scribeSegment({
      token:options.token,language:spanish?'es':'en',context:options.context(),
      listening:()=>display('listening'),
      transcript:text=>{
        captured=!!text
        const value=prefix+(!text || !prefix || /\s$/.test(prefix) ? '' : ' ')+text
        draft.value=value.slice(0,draft.maxLength)
        draft.scrollTop=draft.scrollHeight
        if (value.length>draft.maxLength) {
          cancel()
          options.report(tr('Character limit reached. Review before sending.','Límite de caracteres alcanzado. Revisa el texto antes de enviarlo.'))
        } else options.sync()
      },
      complete:error=>{
        const recorded=state!=='starting'
        segment=undefined
        display(!error && intent==='pause' ? 'paused' : 'idle')
        if (error===401 || error===429) options.fail(error)
        else if (error instanceof DOMException && error.name==='NotAllowedError')
          options.report(tr('Allow microphone access to dictate.','Permite el acceso al micrófono para dictar.'))
        else if (error==='unsupported')
          options.report(tr('Dictation requires HTTPS and a compatible browser.','El dictado requiere HTTPS y un navegador compatible.'))
        else if (error==='microphone' || error instanceof DOMException && ['NotFoundError','NotReadableError'].includes(error.name))
          options.report(tr('Check your microphone and try again.','Revisa tu micrófono e inténtalo de nuevo.'))
        else if (error) options.report(tr('Dictation interrupted. Review your draft or try again.',
          'Se interrumpió el dictado. Revisa el texto o vuelve a intentarlo.'))
        else if (intent==='send' && captured) options.submit()
        else if (intent!=='pause' && recorded && !captured)
          options.report(tr('No speech detected. Try again.','No se detectó voz. Inténtalo de nuevo.'))
      },
    })
    void segment.start()
  }
  function finish(action:'stop'|'pause'|'send') {
    if (state==='finishing') return
    intent=action
    if (segment) {
      if (state==='listening') display('finishing')
      segment.finish()
    } else {
      if (state==='paused') display('idle')
      if (action==='send') options.submit()
    }
  }
  function cancel() {
    if (state==='idle') return
    segment?.dispose()
    segment=undefined
    display('idle')
  }
  function hide() {
    if (state==='finishing') intent='stop'
    else if (state!=='idle') finish('stop')
  }
  document.addEventListener('visibilitychange',()=>{if (document.hidden) hide()})
  window.addEventListener('pagehide',cancel)
  status.hidden=pause.hidden=resume.hidden=stop.hidden=true
  return {hide,cancel,send:()=>finish('send'),sync(blocked:boolean) {
    resume.disabled=mic.disabled=blocked || draft.value.length>=draft.maxLength
    return state==='starting' || state==='finishing' || state==='listening' && !captured
  }}
}
