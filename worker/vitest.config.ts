import { defineConfig } from 'vitest/config'
import { cloudflareTest } from '@cloudflare/vitest-plugin'

export default defineConfig({
  plugins: [cloudflareTest({config: false, miniflare: {compatibilityDate:'2026-12-19', compatibilityFlags:['nodejs_compat']}})],
})
