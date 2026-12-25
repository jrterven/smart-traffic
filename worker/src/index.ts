import { jwtVerify, SignJWT } from 'jose'
import { interpret, readInput } from './interpret.ts'
import type { TrafficRequest } from '../../src/trafficProtocol.ts'

const encoder = new TextEncoder()
const digest = (s: string) => crypto.subtle.digest('SHA-256', encoder.encode(s))
const issuer = 'smart-traffic'
const maxBytes = 24576

async function readBody(request: Request) {
  if (!request.body || Number(request.headers.get('content-length')) > maxBytes) throw new RangeError()
  const reader = request.body.getReader()
  const bytes = new Uint8Array(maxBytes)
  let length = 0
  while (true) {
    const {value,done} = await reader.read()
    if (done) break
    if (length + value.length > maxBytes) {
      await reader.cancel()
      throw new RangeError()
    }
    bytes.set(value,length)
    length += value.length
  }
  return JSON.parse(new TextDecoder().decode(bytes.subarray(0,length)))
}

async function handle(request: Request, env: Env) {
  const origin = request.headers.get('Origin')
  if (!origin || !env.ALLOWED_ORIGINS.split(',').includes(origin)) return new Response(null,{status:403})
  const headers = {'Access-Control-Allow-Origin':origin,'Vary':'Origin','Cache-Control':'no-store',
    'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type, Authorization'}
  const reply = (status: number, body: object = {status}) => Response.json(body,{status,headers})
  const path = new URL(request.url).pathname
  const login = path === '/v1/session'
  const dictation = path === '/v1/traffic/dictation-token'
  if (!login && !dictation && path !== '/v1/traffic/interpret') return reply(404)
  if (request.method === 'OPTIONS') return new Response(null,{status:204,headers})
  if (request.method !== 'POST') return reply(405)
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return reply(415)
  if (!env.ACCESS_CODE || !env.SESSION_SECRET || env.SESSION_SECRET.length < 32 || !env.OPENAI_API_KEY) return reply(503)
  const key = encoder.encode(JSON.stringify([env.SESSION_SECRET, env.ACCESS_CODE]))
  let session: string
  if (login) {
    if (!(await env.LOGIN.limit({key:request.headers.get('CF-Connecting-IP') ?? 'local'})).success) return reply(429)
  } else {
    const auth = request.headers.get('Authorization')
    if (!auth?.startsWith('Bearer ') || auth.length > 1024) return reply(401)
    try {
      const {payload} = await jwtVerify(auth.slice(7),key,{algorithms:['HS256'],issuer,audience:origin,requiredClaims:['exp','jti']})
      session = payload.jti!
    } catch { return reply(401) }
    const limiter = dictation ? env.DICTATION : env.MESSAGES
    if (!(await limiter.limit({key:session})).success) return reply(429)
  }
  let input
  try { input = await readBody(request) } catch (error) { return reply(error instanceof RangeError ? 413 : 400) }
  if (login) {
    if (typeof input?.code !== 'string' || input.code.length > 128 ||
      !crypto.subtle.timingSafeEqual(await digest(input.code),await digest(env.ACCESS_CODE))) return reply(401)
    const expires = Math.floor(Date.now() / 1000) + 3600
    const token = await new SignJWT({}).setProtectedHeader({alg:'HS256'}).setIssuer(issuer)
      .setAudience(origin).setIssuedAt().setExpirationTime(expires).setJti(crypto.randomUUID()).sign(key)
    return reply(200,{token,expires})
  }
  if (dictation) {
    if (!env.ELEVEN_LABS_API_KEY) return reply(503)
    if (!(await env.DICTATION_TOTAL.limit({key:'dictation'})).success) return reply(429)
    // The browser sends audio directly to Scribe. Never forward provider error bodies or credentials.
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(8000)])
    try {
      signal.throwIfAborted()
      const result = await fetch('https://api.elevenlabs.io/v1/single-use-token/realtime_scribe',{
        method:'POST', headers:{'xi-api-key':env.ELEVEN_LABS_API_KEY}, redirect:'manual', signal,
      })
      if (!result.ok) return reply(result.status === 429 ? 429 : 502)
      const {token} = await result.json() as {token:unknown}
      if (typeof token !== 'string' || !token.trim()) return reply(502)
      return reply(200,{token})
    } catch { return reply(signal.aborted ? 504 : 502) }
  }
  let validated
  try { validated = readInput(input) } catch { return reply(400) }
  if (!(await env.TOTAL.limit({key:'traffic'})).success) return reply(429)
  const {requestId,runId,revision,scenario} = input as TrafficRequest
  const start = Date.now()
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(25000)])
  try {
    signal.throwIfAborted()
    const {result,tokens} = await interpret(validated,env.OPENAI_API_KEY,signal)
    console.log({kind:result.kind,ms:Date.now()-start,tokens})
    return reply(200,{requestId,runId,revision,scenario,result})
  } catch {
    const status = signal.aborted ? 504 : 502
    console.warn({status,ms:Date.now()-start})
    return reply(status)
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try { return await handle(request,env) }
    catch { return new Response(null,{status:503}) }
  },
}
