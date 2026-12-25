import { bindings, defineConfig } from 'cf/config'
import * as entrypoint from './src/index.ts' with { type: 'cf-worker' }

export default defineConfig(ctx => {
  const production = ctx.mode === 'production'
  const limit = (id: number, limit: number) => bindings.rateLimit({
    namespace: String((production ? 78210 : 78220) + id), simple: {limit, period: 60},
  })
  return {worker: {
    name: production ? 'smart-traffic-chat' : 'smart-traffic-chat-test',
    compatibilityDate: '2026-12-19',
    entrypoint,
    workersDev: true,
    observability: {enabled:true, logs:{enabled:true, headSamplingRate:0.25}, traces:{enabled:true, headSamplingRate:0.01}},
    env: {
      ACCESS_CODE: bindings.secret(),
      SESSION_SECRET: bindings.secret(),
      OPENAI_API_KEY: bindings.secret(),
      ELEVEN_LABS_API_KEY: bindings.secret(),
      ALLOWED_ORIGINS: bindings.text(production ? 'https://jrterven.github.io' :
        'http://127.0.0.1:5173,http://localhost:5173,http://127.0.0.1:5187,https://jrterven.github.io'),
      LOGIN: limit(1, 6), MESSAGES: limit(2, 12), TOTAL: limit(3, 50),
      DICTATION: limit(4, 12), DICTATION_TOTAL: limit(5, 50),
    },
  }}
})
