import { expect, test, type Page, type WebSocketRoute } from 'playwright/test'
import type { Result } from '../../src/sim/backtest.ts'
import type { Proposal, TrafficRequest } from '../../src/trafficProtocol.ts'

const trial = '/?lang=es&site=constituyentes-pasteur&model=rush&seconds=12'
const east = {targetId:'avenue:1',percent:200}
const west = {targetId:'avenue:-1',percent:0}
function apply(...changes:Proposal['changes']):Proposal {
  return {kind:'apply',changes,question:'',explanation:''}
}

async function setup(page:Page, respond:(input:TrafficRequest)=>Proposal|Promise<Proposal>, url=trial) {
  const requests:TrafficRequest[]=[]
  await page.route('**/v1/**',async route=>{
    const request=route.request()
    const headers={'Access-Control-Allow-Origin':'*'}
    if (request.url().endsWith('session')) {
      await route.fulfill({headers,json:{token:'fake',expires:Date.now()/1000+500}})
      return
    }
    if (request.url().endsWith('/dictation-token')) {
      expect(request.headers().authorization).toBe('Bearer fake')
      await route.fulfill({headers,json:{token:'one-use'}})
      return
    }
    const body:TrafficRequest=request.postDataJSON()
    requests.push(body)
    const {requestId,revision,scenario,runId}=body
    await route.fulfill({headers,json:{requestId,revision,scenario,runId,result:await respond(body)}})
  })
  await page.goto(url)
  await page.locator('#loading').waitFor({state:'detached'})
  await page.locator('#tab-chat').click()
  await page.getByPlaceholder('Código de acceso').fill('test')
  await page.getByPlaceholder('Código de acceso').press('Enter')
  await expect(page.locator('#traffic-chat textarea')).toBeVisible()
  return requests
}
async function send(page:Page,message:string) {
  const field=page.locator('#traffic-chat textarea')
  await field.fill(message)
  await field.press('Enter')
}
const history = (page:Page) => page.evaluate(()=>window.smartTraffic.history() as Result[])

test('compass, live arrows and direction choices follow the map while a request keeps its original orientation',async({page})=>{
  let release!:()=>void
  const waiting=new Promise<void>(resolve=>{release=resolve})
  const requests=await setup(page,async req=>{
    if (req.message==='¿Dónde?') return {kind:'clarify',question:'¿Qué sentido?',changes:[],explanation:''}
    await waiting
    return apply(east)
  },'/?site=central&lang=es')
  const points=page.locator('.compass-face text')
  await expect(points).toHaveText(['N','E','S','O'])
  await expect(page.locator('.chat-north')).toHaveText('N ↑')
  await page.getByLabel('Desacoplar chat').click()
  await send(page,'Duplica el tráfico hacia la derecha en Central')
  await expect.poll(()=>requests.length).toBe(1)
  expect(requests[0].mapRotation).toBe(0)
  await page.setViewportSize({width:390,height:844})
  await expect(points).toHaveText(['O','N','E','S'])
  await expect(page.locator('.compass-needle')).toHaveAttribute('transform','rotate(90)')
  await expect(page.locator('.chat-north')).toHaveText('N →')
  release()
  await expect(page.locator('.chat-rule')).toContainText('↓ Oriente')
  await send(page,'¿Dónde?')
  const choice=page.locator('.chat-choices button').first()
  await expect(choice).toContainText('↓ Oriente')
  expect(requests[1].mapRotation).toBe(90)
  expect(requests[1].context[0].mapRotation).toBe(0)
  expect(requests[1].active).toEqual([east])
  await page.setViewportSize({width:844,height:390})
  await expect(points).toHaveText(['N','E','S','O'])
  await expect(page.locator('.compass-face')).toBeVisible()
  await expect(page.locator('.chat-rule')).toContainText('→ Oriente')
  await expect(page.locator('.chat-message:not(.chat-user)').first()).toContainText('→ Oriente')
  await expect(choice).toContainText('→ Oriente')
  await choice.click()
  await expect(page.locator('textarea')).toHaveValue('Central Avenue · Oriente')
})

test('the city compass stays north-up on mobile with cameras and English labels',async({page})=>{
  await page.setViewportSize({width:390,height:844})
  await page.goto('/?site=constituyentes-pasteur')
  await page.locator('#loading').waitFor({state:'detached'})
  const face=page.getByRole('img',{name:'Compass, north up'})
  await expect(face.locator('text')).toHaveText(['N','E','S','W'])
  await page.locator('#cameras').click()
  await expect(face).toBeVisible()
  await expect(page.locator('.compass-needle')).toHaveAttribute('transform','rotate(0)')
})

test('chat applies one batch per step, replaces individual settings and saves a portable replay',async({page,browser})=>{
  const replies=[apply(east,west),apply({...east,percent:250})]
  const requests=await setup(page,()=>replies.shift()!)
  await page.locator('#step').click()
  await send(page,'Duplica las llegadas hacia el oriente y detén las de regreso en Constituyentes.')
  await expect(page.locator('.chat-rule')).toHaveCount(2)
  await expect(page.locator('.chat-rules summary')).toContainText('Pendiente')
  await page.locator('#step').click()
  await send(page,'Un cuarto más al oriente')
  await expect(page.locator('.chat-rule').first()).toContainText('250 %')
  expect(requests[1].active).toEqual([east,west])
  await page.getByRole('button',{name:/Quitar.*Poniente/}).click()
  await expect(page.locator('.chat-rule')).toHaveCount(1)
  await page.locator('#step').click()
  await page.locator('#stop').click()
  await expect(page.locator('#replay')).toBeHidden()
  const [run]=await history(page)
  expect(run.traffic?.events.map(e=>e.tick)).toEqual([20,40,40])
  await page.locator('#save-sequence').click()
  await page.locator('#library form input').fill('Salida de oficinas')
  await page.locator('#library form .primary').click()
  const [file]=await Promise.all([page.waitForEvent('download'),page.locator('#library [aria-label="Exportar JSON"]').click()])
  const fresh=await browser.newPage()
  try {
    let calls=0
    fresh.on('request',request=>{if(request.url().includes('/v1/')) calls++})
    await fresh.goto(trial)
    await fresh.locator('#loading').waitFor({state:'detached'})
    await fresh.locator('#results').click()
    await fresh.locator('#sequences').click()
    const input=fresh.locator('#library input[type=file]')
    await input.setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{}')})
    await expect(fresh.locator('#library [role=status]')).toContainText('incompatible')
    await expect(fresh.locator('.library-list article')).toHaveCount(0)
    await input.setInputFiles(await file.path())
    await fresh.locator('#library form .primary').click()
    await expect(fresh.locator('.library-list article')).toContainText('Salida de oficinas')
    await fresh.reload()
    await fresh.locator('#loading').waitFor({state:'detached'})
    await fresh.locator('#tab-chat').click()
    await expect(fresh.locator('.chat-rule')).toHaveCount(0)
    await fresh.getByRole('button',{name:'Mis secuencias'}).click()
    await fresh.locator('#library article .primary').click()
    await expect(fresh.locator('#analytics')).toBeVisible({timeout:10000})
    expect((await history(fresh))[0].metrics).toEqual(run.metrics)
    await fresh.locator('#batch').click()
    await expect(fresh.locator('#ranking tbody tr')).toHaveCount(5,{timeout:15000})
    for (const item of await history(fresh)) {
      expect(item.metrics.demandId).toBe(run.metrics.demandId)
      expect(item.traffic).toEqual(run.traffic)
    }
    expect(calls).toBe(0)
  } finally {await fresh.close()}
  expect(requests).toHaveLength(2)
})

test('no partial edits on ambiguity or failure, and a local removal wins over a late reply',async({page})=>{
  let release!:()=>void
  const waiting=new Promise<void>(resolve=>{release=resolve})
  const requests=await setup(page,async req=>{
    if(req.message==='A') return {kind:'clarify',question:'¿Cuál vía?',changes:[],explanation:''}
    if(req.message==='B') return apply(east,west)
    if(req.message==='C') return apply({...east,percent:350},{...west,percent:501})
    await waiting
    return apply({...east,percent:310})
  })
  await send(page,'A')
  await expect(page.locator('.chat-log')).toContainText('¿Cuál vía?')
  await expect(page.locator('.chat-rule')).toHaveCount(0)
  await send(page,'B')
  await expect(page.locator('.chat-rule')).toHaveCount(2)
  expect(requests[1].context[0].message).toBe('A')
  await send(page,'C')
  await expect(page.locator('.chat-feedback')).toContainText('Reintentar')
  await expect(page.locator('textarea')).toHaveValue('C')
  await expect(page.locator('.chat-rule').first()).toContainText('200 %')
  await send(page,'D')
  await expect.poll(()=>requests.length).toBe(4)
  await page.locator('.chat-rule button').first().click()
  release()
  await page.locator('#step').click()
  await expect(page.locator('.chat-rule')).toHaveCount(1)
  await expect(page.locator('.chat-rule')).toContainText('Poniente')
  await page.locator('#stop').click()
  expect((await history(page))[0].traffic?.initialDemand).toEqual([west])
})

test('questions leave the timeline intact and undo restores the complete prior batch',async({page})=>{
  const undo:Proposal={kind:'undo',changes:[],question:'',explanation:''}
  const answer:Proposal={kind:'answer',changes:[],question:'',explanation:'El oriente está al 300 %.'}
  const replies=[apply(east),apply({...east,percent:300},west),answer,undo,undo]
  const requests=await setup(page,()=>replies.shift()!)
  await page.locator('#step').click()
  await send(page,'Duplica hacia el oriente')
  await expect(page.locator('.chat-rule')).toContainText('200 %')
  await send(page,'Mejor al triple y de vuelta nada')
  await expect(page.locator('.chat-rule')).toHaveCount(2)
  await send(page,'¿Qué tengo ahorita?')
  await expect(page.locator('.chat-log')).toContainText(answer.explanation)
  await send(page,'Deshaz el último cambio')
  await expect(page.locator('.chat-rule')).toHaveCount(1)
  await expect(page.locator('.chat-rule')).toContainText('200 %')
  await send(page,'Deshaz el anterior también')
  await expect(page.locator('.chat-rule')).toHaveCount(0)
  await page.locator('#step').click()
  await page.locator('#stop').click()
  const [run]=await history(page)
  expect(requests.map(r=>r.canUndo)).toEqual([false,true,true,true,true])
  expect(run.traffic?.events.map(e=>e.changes.length)).toEqual([1,2,2,1])
})

test('desktop and mobile chat movement, sizing, keyboard, minimize and dock preserve the draft',async({page})=>{
  const requests=await setup(page,()=>apply(east))
  const field=page.locator('textarea')
  await field.pressSequentially('r 0fvc.')
  await field.press('Shift+Enter')
  expect(requests).toHaveLength(0)
  await page.getByLabel('Desacoplar chat').click()
  const box=page.locator('#traffic-chat')
  const initial=(await box.boundingBox())!
  const drag=async(selector:string,dx:number,dy:number)=>{
    const bounds=(await page.locator(selector).boundingBox())!
    const x=bounds.x+bounds.width/2,y=bounds.y+bounds.height/2
    await page.mouse.move(x,y)
    await page.mouse.down()
    await page.mouse.move(x+dx,y+dy,{steps:4})
    await page.mouse.up()
  }
  await drag('.chat-bar',-200,24)
  await drag('.chat-resize.se',40,45)
  const moved=(await box.boundingBox())!
  expect(moved.x).toBeLessThan(initial.x-150)
  expect(moved.width).toBeGreaterThan(initial.width+25)
  expect(moved.height).toBeGreaterThan(initial.height+25)
  await page.setViewportSize({width:390,height:800})
  expect((await box.boundingBox())!.width).toBeLessThan(390)
  await page.getByLabel('Acoplar a la derecha').click()
  await expect(page.locator('aside #traffic-chat')).toBeVisible()
  await page.getByLabel('Minimizar chat').click()
  await expect(box).toBeHidden()
  await page.locator('#cameras').click()
  await page.locator('#chat-restore').click()
  await expect(field).toHaveValue('r 0fvc.\n')
  await expect(field).toBeFocused()
  await field.press('Enter')
  await expect(page.locator('.chat-rule')).toHaveCount(1)
  await page.getByLabel('Minimizar chat').click()
  await expect(page.locator('#chat-restore b')).toHaveText('1')
  await page.locator('#step').click()
  expect(await page.evaluate(()=>window.smartTraffic.metrics().time)).toBe(1)
  expect(requests).toHaveLength(1)
})

// Exercise the real microphone processing path with a silent MediaStream.
// Only Scribe and the chat API are mocked so CI needs no secrets or device.
async function voiceSetup(page:Page) {
  await page.addInitScript(()=>{
    navigator.mediaDevices.getUserMedia=async()=>{
      const context=new AudioContext()
      const sink=context.createMediaStreamDestination()
      const [track]=sink.stream.getAudioTracks()
      document.body.dataset.mic='live'
      const stop=track.stop.bind(track)
      track.stop=()=>{
        stop()
        document.body.dataset.mic=track.readyState
        void context.close()
      }
      await context.resume()
      return sink.stream
    }
  })
  let socket:WebSocketRoute
  let commits=0
  let connections=0
  let frames=0
  const emit=(text:string,final=false)=>socket.send(JSON.stringify({
    message_type:final?'committed_transcript':'partial_transcript',text,
  }))
  await page.routeWebSocket('wss://api.elevenlabs.io/**',ws=>{
    socket=ws
    const params=new URL(ws.url()).searchParams
    expect(params.get('token')).toBe('one-use')
    expect(params.get('model_id')).toBe('scribe_v2_realtime')
    expect(params.get('language_code')).toBe('es')
    connections++
    let first=true
    ws.onMessage(message=>{
      const chunk=JSON.parse(String(message))
      expect(chunk.message_type).toBe('input_audio_chunk')
      expect(chunk.sample_rate).toBe(16000)
      if (chunk.commit) {commits++;return}
      if (first) expect(chunk.previous_text).toContain('Constituyentes')
      else expect(chunk.previous_text).toBeUndefined()
      first=false
      frames++
    })
    ws.send(JSON.stringify({message_type:'session_started'}))
  })
  const requests=await setup(page,()=>apply(east))
  const click=(name:string)=>page.getByRole('button',{name,exact:true}).click()
  const start=async(name='Iniciar dictado')=>{
    const previous=frames
    await click(name)
    await expect.poll(()=>frames).toBeGreaterThan(previous)
  }
  const stopped=async(n:number)=>{
    await expect(page.locator('body')).toHaveAttribute('data-mic','ended')
    await expect.poll(()=>commits).toBe(n)
  }
  return {requests,click,start,stopped,emit,field:page.locator('#traffic-chat textarea'),
    connections:()=>connections,disconnect:()=>socket.close()}
}

test('live dictation revises partials, releases the microphone on pause, and stops for review',async({page})=>{
  const v=await voiceSetup(page)
  await v.field.fill('En Constituyentes')
  await v.start()
  v.emit('dupli')
  await expect(v.field).toHaveValue('En Constituyentes dupli')
  v.emit('duplica el tráfico')
  await expect(v.field).toHaveValue('En Constituyentes duplica el tráfico')
  await v.click('Pausar dictado')
  await v.stopped(1)
  v.emit('duplica las llegadas',true)
  await expect(v.field).toHaveValue('En Constituyentes duplica las llegadas')
  await v.start('Reanudar dictado')
  expect(v.connections()).toBe(2)
  v.emit('hacia el')
  await expect(v.field).toHaveValue('En Constituyentes duplica las llegadas hacia el')
  await v.click('Detener dictado')
  await v.stopped(2)
  v.emit('hacia el oriente.',true)
  await expect(v.field).toBeEditable()
  await expect(v.field).toHaveValue('En Constituyentes duplica las llegadas hacia el oriente.')
  expect(v.requests).toHaveLength(0)
  await v.click('Enviar')
  await expect(page.locator('.chat-rule')).toHaveCount(1)
  expect(v.requests[0].message).toBe('En Constituyentes duplica las llegadas hacia el oriente.')
})

test('sending by voice waits for the final wording and never sends an interrupted partial',async({page})=>{
  const v=await voiceSetup(page)
  await v.start()
  v.emit('al poniente')
  await expect(v.field).toHaveValue('al poniente')
  await v.click('Enviar')
  await v.stopped(1)
  expect(v.requests).toHaveLength(0)
  await v.disconnect()
  await expect(v.field).toBeEditable()
  await expect(v.field).toHaveValue('al poniente')
  expect(v.requests).toHaveLength(0)
  await v.field.fill('')
  await v.start()
  v.emit('Duplica')
  await expect(v.field).toHaveValue('Duplica')
  await v.click('Enviar')
  await v.stopped(2)
  // Some spoken commands arrive quoted and would be treated as examples.
  v.emit('"Duplica al oriente".',true)
  await expect(page.locator('.chat-rule')).toHaveCount(1)
  expect(v.requests.map(r=>r.message)).toEqual(['Duplica al oriente.'])
})

test('minimizing closes capture, and denying microphone access leaves typing available',async({page})=>{
  const v=await voiceSetup(page)
  await v.start()
  await v.click('Minimizar chat')
  await v.stopped(1)
  v.emit('Constituyentes',true)
  await v.click('Abrir chat')
  await expect(v.field).toBeEditable()
  await page.evaluate(()=>{
    navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('Denied','NotAllowedError')}
  })
  await v.click('Iniciar dictado')
  await expect(page.locator('.chat-feedback')).toContainText('Permite el acceso al micrófono')
  await expect(v.field).toHaveValue('Constituyentes')
  await v.field.fill('Duplica al oriente')
  await v.field.press('Enter')
  await expect(page.locator('.chat-rule')).toHaveCount(1)
  expect(v.connections()).toBe(1)
})

test('canceling a pending microphone prompt releases a late permission grant',async({page})=>{
  const v=await voiceSetup(page)
  await page.evaluate(()=>{
    const original=navigator.mediaDevices.getUserMedia
    navigator.mediaDevices.getUserMedia=async options=>{
      await new Promise<void>(resolve=>window.addEventListener('grant-mic',()=>resolve(),{once:true}))
      return original(options)
    }
  })
  await v.click('Iniciar dictado')
  await v.click('Detener dictado')
  await expect(v.field).toBeEditable()
  await page.evaluate(()=>window.dispatchEvent(new Event('grant-mic')))
  await expect(page.locator('body')).toHaveAttribute('data-mic','ended')
  expect(v.connections()).toBe(0)
  expect(v.requests).toHaveLength(0)
})
