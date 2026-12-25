import { afterEach, expect, test, vi } from 'vitest'
import worker from '../src/index.ts'

const origin = 'https://example.com'
const ok = {limit:async () => ({success:true})}
const env = {ACCESS_CODE:'test-only', SESSION_SECRET:'a'.repeat(40), OPENAI_API_KEY:'test-key',
  ALLOWED_ORIGINS:origin, LOGIN:ok, MESSAGES:ok, TOTAL:ok} as unknown as Env
const payload = {requestId:'a',runId:'b',revision:3,scenario:'constituyentes-pasteur',model:'rush',
  density:60,sideDemand:55,active:[],context:[],message:'Un poco más al oriente en Constituyentes',language:'es'}
const call = {kind:'apply',changes:[{entry:'Constituyentes · → hacia este / oriente (E)',percent:145}]}
const output = (value:unknown) => ({type:'function_call',name:'propose_traffic_changes',arguments:JSON.stringify({decision:value})})
function post(body:unknown, auth?:string, bindings=env, site=origin, signal?:AbortSignal) {
  return worker.fetch(new Request('https://api.test/v1/' + (auth ? 'traffic/interpret' : 'session'), {
    method:'POST',headers:{origin:site,'Content-Type':'application/json',Authorization:'Bearer ' + auth},
    body:JSON.stringify(body),signal,
  }),bindings)
}
async function token() {
  const response = await post({code:env.ACCESS_CODE})
  expect(response.status).toBe(200)
  return (await response.json() as {token:string}).token
}
afterEach(()=>vi.unstubAllGlobals())
test('preflight, session lifetime and per-origin access',async()=>{
  const preflight = await worker.fetch(new Request('https://api.test/v1/session',{
    method:'OPTIONS',headers:{origin},
  }),env)
  expect(preflight.status).toBe(204)
  expect(preflight.headers.get('Access-Control-Allow-Origin')).toBe(origin)
  const jwt = await token()
  const second = 'https://second.example.com'
  expect((await post(payload,jwt,{...env,ALLOWED_ORIGINS:origin+','+second} as Env,second)).status).toBe(401)
  vi.useFakeTimers({toFake:['Date']})
  try {
    vi.setSystemTime(Date.now()+3601*1000)
    expect((await post(payload,jwt)).status).toBe(401)
  } finally {vi.useRealTimers()}
})
test('denies untrusted origins, oversized bodies, incorrect and rotated credentials before contacting OpenAI',async()=>{
  const fetch = vi.fn()
  vi.stubGlobal('fetch',fetch)
  expect((await post({},undefined,env,'https://other.test')).status).toBe(403)
  expect((await post({code:'bad'})).status).toBe(401)
  expect((await post('x'.repeat(25000))).status).toBe(413)
  expect((await post(payload,'invalid')).status).toBe(401)
  const jwt = await token()
  expect((await post(payload,jwt,{...env,ACCESS_CODE:'new'})).status).toBe(401)
  expect((await post({...payload,scenario:'__proto__'},jwt)).status).toBe(400)
  expect((await post({...payload,active:[{targetId:'x',percent:50}]},jwt)).status).toBe(400)
  expect((await post(payload,jwt,{...env,MESSAGES:{limit:async()=>({success:false})}})).status).toBe(429)
  expect(fetch).not.toHaveBeenCalled()
})
test('limits context and echoes the caller revision with exactly one validated proposal',async()=>{
  const fetch = vi.fn(async (_url:string,_init:RequestInit) => Response.json({status:'completed',output:[output(call)]}))
  vi.stubGlobal('fetch',fetch)
  const jwt = await token()
  const response = await post({...payload,code:'private-value'},jwt)
  expect(await response.json()).toMatchObject({revision:3,requestId:'a',result:{
    kind:'apply',changes:[{targetId:'avenue:1',percent:145}],
  }})
  const sent = JSON.parse(String(fetch.mock.calls[0][1].body))
  expect(sent).toMatchObject({store:false,parallel_tool_calls:false,tools:[{strict:true}]})
  expect(sent.input).not.toContain(jwt)
  expect(sent.input).not.toContain('private-value')
})
test('equivalent entry aliases produce one edit',async()=>{
  const same={...call,changes:[...call.changes,{entry:'Constituyentes · desde oeste / poniente (W)',percent:145}]}
  vi.stubGlobal('fetch',async()=>Response.json({status:'completed',output:[output(same)]}))
  const response=await post(payload,await token())
  const {result}=await response.json() as {result:{changes:unknown[]}}
  expect(result.changes).toEqual([{targetId:'avenue:1',percent:145}])
})
test('a global reset covers the whole network even after a local correction',async()=>{
  vi.stubGlobal('fetch',async()=>Response.json({status:'completed',output:[output({kind:'resetAll'})]}))
  const response=await post({...payload,active:[{targetId:'avenue:1',percent:50},{targetId:'cross:J1:-1',percent:40}],
    message:'Ahora deja todo normal otra vez',context:[{message:'Quitar Poniente',reply:'Constituyentes al 100% hacia el oeste'}]},await token())
  const {result}=await response.json() as {result:{changes:{percent:number}[]}}
  expect(result.changes.map(c=>c.percent)).toEqual([100,100,100,100])
})
test('a missing or inconsistent cross street blocks the entire corridor edit',async()=>{
  const jwt=await token()
  const changes=['Central Avenue · → hacia este / oriente (E)','Cross street J2 · ↓ hacia sur (S)']
    .map(entry=>({entry,percent:200}))
  for (const crossScope of ['unspecified','none','J1','J2']) {
    const args={crossScope,decision:{kind:'apply',changes}}
    const item={...output(call),arguments:JSON.stringify(args)}
    vi.stubGlobal('fetch',async()=>Response.json({status:'completed',output:[item]}))
    const response=await post({...payload,scenario:'central'},jwt)
    const {result}=await response.json() as {result:{kind:string,changes:unknown[]}}
    expect(result.kind).toBe(crossScope==='J2'?'apply':'clarify')
    expect(result.changes).toHaveLength(crossScope==='J2'?2:0)
  }
})
test('rejects duplicates, invalid batches, cancellations and provider failures',async()=>{
  const jwt = await token()
  for (const items of [[],[output({kind:'undo'})],[output({...call,kind:'answer',explanation:'Extra edits'})],
    [output(call),output(call)],[output({...call,changes:[...call.changes,{entry:'Constituyentes · ← hacia oeste / poniente (W)',percent:501}]})],
    [output({...call,changes:[...call.changes,{entry:'Constituyentes · desde oeste / poniente (W)',percent:50}]})],
    [output({...call,kind:'clarify',question:'Where?'})]]) {
    vi.stubGlobal('fetch',async()=>Response.json({status:'completed',output:items}))
    expect((await post(payload,jwt)).status).toBe(502)
  }
  vi.stubGlobal('fetch',async()=>new Response(null,{status:429}))
  expect((await post(payload,jwt)).status).toBe(502)
  expect((await post(payload,jwt,env,origin,AbortSignal.abort())).status).toBe(504)
})

test('only a valid chat session can request single-use Scribe access, with separate quotas',async()=>{
  const fetch=vi.fn(async (_url:string,_options:RequestInit)=>Response.json({token:'temporary',other:'private'}))
  vi.stubGlobal('fetch',fetch)
  const blocked={limit:async()=>({success:false})}
  const voice={...env,ELEVEN_LABS_API_KEY:'test-voice',DICTATION:ok,DICTATION_TOTAL:ok,MESSAGES:blocked} as Env
  const request=(jwt:string,bindings=voice)=>worker.fetch(new Request('https://api.test/v1/traffic/dictation-token',{
    method:'POST',headers:{origin,'Content-Type':'application/json',Authorization:'Bearer '+jwt},body:'{}',
  }),bindings)
  const jwt=await token()
  expect((await request('invalid')).status).toBe(401)
  expect((await request(jwt,{...voice,ELEVEN_LABS_API_KEY:''})).status).toBe(503)
  expect((await request(jwt,{...voice,DICTATION:blocked})).status).toBe(429)
  expect((await request(jwt,{...voice,DICTATION_TOTAL:blocked})).status).toBe(429)
  expect(fetch).not.toHaveBeenCalled()
  const result=await request(jwt)
  expect(result.headers.get('Cache-Control')).toBe('no-store')
  expect(await result.json()).toEqual({token:'temporary'})
  expect(fetch).toHaveBeenCalledWith('https://api.elevenlabs.io/v1/single-use-token/realtime_scribe',
    expect.objectContaining({method:'POST',headers:{'xi-api-key':'test-voice'},redirect:'manual'}))
  for (const status of [200,403,429]) {
    fetch.mockResolvedValueOnce(Response.json({error:'private'},{status}))
    const failure=await request(jwt)
    expect(failure.status).toBe(status===429 ? 429 : 502)
    expect(await failure.text()).not.toContain('private')
  }
})

test('rotated screen sides reach the model and a rightward arrow resolves to geographic north',async()=>{
  const args={crossScope:'J2',decision:{kind:'apply',changes:[{entry:'Cross street J2 · → hacia norte (N)',percent:200}]}}
  const fetch=vi.fn(async (_url:string,_init:RequestInit)=>Response.json({status:'completed',output:[
    {...output(call),arguments:JSON.stringify(args)},
  ]}))
  vi.stubGlobal('fetch',fetch)
  const jwt=await token()
  const rotated={...payload,scenario:'central',mapRotation:90,
    message:'En J2 duplica los que van a la derecha',context:[{message:'¿Dónde está el norte?',reply:'Arriba',mapRotation:0}]}
  const response=await post(rotated,jwt)
  expect(await response.json()).toMatchObject({result:{changes:[{targetId:'cross:J2:-1',percent:200}]}})
  const sent=JSON.parse(String(fetch.mock.calls[0][1].body))
  const input=JSON.parse(sent.input)
  expect(input.screenCompass).toEqual({up:'W',right:'N',down:'E',left:'S'})
  expect(input.recent[0].screenCompass).toEqual({up:'N',right:'E',down:'S',left:'W'})
  expect(input.entries[0]).toMatchObject({screenFrom:'up',screenToward:'down'})
  expect(input.entries).toContainEqual(expect.objectContaining({
    screenFrom:'left',screenToward:'right',aliases:expect.arrayContaining([args.decision.changes[0].entry]),
  }))
  const options=sent.tools[0].parameters.properties.decision.anyOf[0].properties.changes.items.properties.entry.enum
  expect(options).toContain(args.decision.changes[0].entry)
  expect(options).not.toContain('Cross street J2 · ↑ hacia norte (N)')
  for (const mapRotation of [null,45,'90',180]) expect((await post({...rotated,mapRotation},jwt)).status).toBe(400)
  expect((await post({...payload,mapRotation:90},jwt)).status).toBe(400)
  expect((await post({...payload,context:[{message:'a',reply:'b',mapRotation:180}]},jwt)).status).toBe(400)
  expect(fetch).toHaveBeenCalledTimes(1)
})
