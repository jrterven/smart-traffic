import processorUrl from './pcm.worklet.js?url&no-inline'

interface Callbacks {
  token:(signal:AbortSignal)=>Promise<string>
  language:'es'|'en'
  context:string
  listening:()=>void
  transcript:(text:string)=>void
  complete:(error?:unknown)=>void
}

// A segment owns one microphone and one single-use Scribe connection.
// Pausing finishes the segment so no audio or connection stays live.
export function scribeSegment(callbacks:Callbacks) {
  const controller = new AbortController()
  const {signal} = controller
  let context:AudioContext | undefined
  let stream:MediaStream | undefined
  let node:AudioWorkletNode | undefined
  let socket:WebSocket | undefined
  let timer:number | undefined
  let ready=false
  let finishing=false
  let committed=''
  let first=true
  let samplesPending=0
  let confirming=false
  let flushed=false
  const queue:string[]=[]

  function releaseMic() {
    stream?.getTracks().forEach(track=>track.stop())
    stream=undefined
  }
  function dispose() {
    controller.abort()
    clearTimeout(timer)
    releaseMic()
    node?.disconnect()
    node?.port.close()
    if (context && context.state!=='closed') void context.close().catch(()=>{})
    socket?.close()
    queue.length=0
  }
  function complete(error?:unknown) {
    if (signal.aborted) return
    dispose()
    callbacks.complete(error)
  }
  function deadline(ms:number) {
    clearTimeout(timer)
    timer=window.setTimeout(()=>complete('timeout'),ms)
  }
  function transmit(payload:string) {
    if (signal.aborted) return
    if (!ready) {queue.push(payload);return}
    if (!socket || socket.readyState!==WebSocket.OPEN || socket.bufferedAmount>256*1024) {
      complete('connection')
      return
    }
    socket.send(payload)
  }
  function commit() {
    if (confirming) return
    if (!samplesPending) {complete();return}
    confirming=true
    samplesPending=0
    transmit(JSON.stringify({message_type:'input_audio_chunk',sample_rate:16000,audio_base_64:'',commit:true}))
  }
  function audio(samples:Int16Array|null) {
    if (signal.aborted) return
    if (!samples) {
      flushed=true
      commit()
      return
    }
    const bytes=new Uint8Array(samples.buffer)
    transmit(JSON.stringify({message_type:'input_audio_chunk',sample_rate:16000,
      previous_text:first ? callbacks.context : undefined,audio_base_64:btoa(String.fromCharCode(...bytes))}))
    first=false
    samplesPending+=samples.length
    // Bound partials on long instructions, before Scribe's automatic split.
    if (samplesPending>=20*16000) commit()
  }
  function receive(event:MessageEvent) {
    if (signal.aborted) return
    let data
    try {data=JSON.parse(event.data)} catch {complete('connection');return}
    const type=data?.message_type
    if (type==='session_started') {
      ready=true
      if (!finishing) clearTimeout(timer)
      for (const chunk of queue) transmit(chunk)
      queue.length=0
      return
    }
    if (type==='warning') return
    if ((type!=='partial_transcript' && type!=='committed_transcript') || typeof data.text!=='string') {
      complete(type==='rate_limited' ? 429 : 'connection')
      return
    }
    // Partials revise the entire unfinished phrase. Only final segments append.
    // Scribe can wrap an entire utterance in quotation marks. The traffic
    // interpreter treats quotations as examples. Keep quotes inside speech
    // and leave the user's typed draft untouched.
    const phrase=data.text.trim().replace(/^(?:"([^"]+)"|“([^“”]+)”|«([^«»]+)»)([.?!]?)$/u,'$1$2$3$4')
    const text=[committed,phrase].filter(Boolean).join(' ')
    if (text || type==='committed_transcript') callbacks.transcript(text)
    if (type==='committed_transcript') {
      committed=text
      confirming=false
      // A previous segment may be confirmed after Stop. Still drain its tail.
      if (flushed) commit()
    }
  }
  async function start() {
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext || !window.AudioWorkletNode) {
        complete('unsupported')
        return
      }
      // Activate audio in the original tap, before awaiting permission on mobile.
      context=new AudioContext()
      const resumed=context.resume()
      const mic=navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true}})
      deadline(30000)
      await Promise.all([resumed,context.audioWorklet.addModule(processorUrl),mic.then(device=>{
        if (signal.aborted) device.getTracks().forEach(track=>track.stop())
        else stream=device
      })])
      if (signal.aborted || !stream) return
      const track=stream.getAudioTracks()[0]
      if (!track || track.readyState==='ended') throw Error()
      track.onended=()=>complete('microphone')
      node=new AudioWorkletNode(context,'dictation-pcm',{numberOfOutputs:0,channelCount:1,channelCountMode:'explicit'})
      node.port.onmessage=event=>audio(event.data)
      node.onprocessorerror=()=>complete('microphone')
      context.createMediaStreamSource(stream).connect(node)
      // Capture the first words locally while the Worker and socket connect.
      callbacks.listening()
      deadline(12000)
      const token=await callbacks.token(signal)
      if (signal.aborted) return
      const url=new URL('wss://api.elevenlabs.io/v1/speech-to-text/realtime')
      url.search=new URLSearchParams({token,model_id:'scribe_v2_realtime',audio_format:'pcm_16000',
        language_code:callbacks.language,commit_strategy:'manual',no_verbatim:'true'}).toString()
      socket=new WebSocket(url)
      socket.onmessage=receive
      socket.onerror=socket.onclose=()=>complete('connection')
    } catch (error) {complete(error)}
  }
  function finish() {
    if (finishing || signal.aborted) return
    finishing=true
    releaseMic()
    if (!node) {complete();return}
    // Flush the last short frame before asking Scribe for the final wording.
    deadline(5500)
    node.port.postMessage('finish')
  }
  return {start,finish,dispose}
}
