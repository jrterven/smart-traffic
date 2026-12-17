import { defineConfig } from 'playwright/test'

const baseURL = 'http://127.0.0.1:5187'
export default defineConfig({
  testDir: '.',
  workers: 1,
  outputDir: '../../output/playwright/regression',
  snapshotPathTemplate: '{testDir}/reference/{arg}{ext}',
  updateSnapshots: 'none',
  use: { browserName: 'chromium', baseURL, viewport: {width:1540, height:920} },
  webServer: {
    cwd: process.cwd(),
    command: 'npm run dev -- --host 127.0.0.1 --port 5187 --strictPort',
    url: baseURL,
  },
})
