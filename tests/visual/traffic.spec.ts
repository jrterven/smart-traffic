import { expect, test, type Page } from 'playwright/test'
import type { Result } from '../../src/sim/backtest.ts'
import type { Proposal, TrafficRequest } from '../../src/trafficProtocol.ts'

const trial = '/?lang=es&site=constituyentes-pasteur&model=rush&seconds=12'
const east = {targetId:'avenue:1',percent:200}
const west = {targetId:'avenue:-1',percent:0}
function apply(...changes:Proposal['changes']):Proposal {
  return {kind:'apply',changes,question:'',explanation:''}
}

async function setup(page:Page, respond:(input:TrafficRequest)=>Proposal|Promise<Proposal>) {
  const requests:TrafficRequest[]=[]
  await page.route('**/v1/**',async route=>{
    const request=route.request()
    const headers={'Access-Control-Allow-Origin':'*'}
    if (request.url().endsWith('session')) {
      await route.fulfill({headers,json:{token:'fake',expires:Date.now()/1000+500}})
      return
    }
    const body:TrafficRequest=request.postDataJSON()
    requests.push(body)
    const {requestId,revision,scenario,runId}=body
    await route.fulfill({headers,json:{requestId,revision,scenario,runId,result:await respond(body)}})
  })
  await page.goto(trial)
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
