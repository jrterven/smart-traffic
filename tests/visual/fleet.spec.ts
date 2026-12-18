import { expect, test } from 'playwright/test'
import type { Page } from 'playwright/test'

function disableWebGL() {
  HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
    apply: (target, canvas, args) => args[0] === 'webgl2' ? null : Reflect.apply(target,canvas,args)
  })
}

for (const scene of ['crossings', 'indicators', 'steering', 'transit'] as const) {
  test('software rendering · ' + scene, async ({page}) => {
    await page.addInitScript(disableWebGL)
    await page.route('**/fixture', r => r.fulfill({contentType:'text/html', body:'<!DOCTYPE html>'}))
    await page.goto('/fixture')
    const png = await page.evaluate(async ({path, scene}) => {
      const scenes: typeof import('./scenes.ts') = await import(path)
      return scenes[scene]().split(',')[1]
    }, {path:'/tests/visual/scenes.ts', scene})
    expect(Buffer.from(png,'base64')).toMatchSnapshot(scene + '.png', {threshold:0.08, maxDiffPixels:24})
  })
}

test.describe('mobile fleet navigation', () => {
  test.use({hasTouch:true, viewport:{width:390,height:844}})

  test('the same tap targets work with and without paint controls', async ({page}) => {
    await page.goto('/?lang=es&site=cerro-blanco-fray-luis&camera=3&seed=42')
    await page.locator('.camera-header .open-fleet').tap()
    await page.evaluate(()=>document.fonts.ready.then(()=>undefined))
    const model = page.locator('#fleet-model')
    const colors = page.locator('#finishes')
    const next = page.locator('#next-car'), prev = page.locator('#prev-car')
    const right = (await next.boundingBox())!, left = (await prev.boundingBox())!
    const tap = (button: typeof right) =>
      page.touchscreen.tap(button.x+button.width/2,button.y+button.height/2)
    await expect(model).toHaveValue(/QroBus/)
    await expect(colors).toBeHidden()
    await tap(right)
    await expect(model).toHaveValue('Nissan Versa')
    await expect(colors).toBeVisible()
    expect(await next.boundingBox()).toEqual(right)
    expect(await prev.boundingBox()).toEqual(left)
    await tap(right)
    await expect(model).toHaveValue('Nissan Sentra')
    await tap(left)
    await tap(left)
    await expect(model).toHaveValue(/QroBus/)
    await expect(colors).toBeHidden()
    await tap(left)
    await expect(model).toHaveValue('Scania Citywide')
  })

  test('Tesla palettes and steel keep both arrows fixed on compact screens', async ({page}) => {
    await page.goto('/?lang=es&site=cerro-blanco-fray-luis&camera=3&seed=438')
    await page.locator('.camera-header .open-fleet').tap()
    const model = page.locator('#fleet-model')
    await model.selectOption('Tesla Model Y Juniper')
    await page.evaluate(()=>document.fonts.ready.then(()=>undefined))
    const colors = page.locator('#finishes button:visible')
    const next = page.locator('#next-car'), prev = page.locator('#prev-car')
    for (const viewport of [{width:390,height:844},{width:320,height:551}]) {
      await page.setViewportSize(viewport)
      const right = (await next.boundingBox())!, left = (await prev.boundingBox())!
      const tap = (button: typeof right) =>
        page.touchscreen.tap(button.x+button.width/2,button.y+button.height/2)
      await expect(colors).toHaveCount(28)
      expect(await page.locator('#fleet').evaluate(d=>d.scrollHeight-d.clientHeight)).toBe(0)
      await tap(right)
      await expect(model).toHaveValue('Tesla Cybertruck')
      await expect(colors).toHaveCount(0)
      expect(await next.boundingBox()).toEqual(right)
      await tap(right)
      await expect(model).toHaveValue('BYD Song Plus')
      await expect(colors).toHaveCount(20)
      expect(await prev.boundingBox()).toEqual(left)
      await tap(left)
      await tap(left)
      await expect(model).toHaveValue('Tesla Model Y Juniper')
    }
  })
})

declare global {
  interface Window {
    recovery: { loseOnClear: boolean, lost: boolean, restored: boolean, extension: WEBGL_lose_context | null }
  }
}

async function hash(selector: string) {
  const c = document.querySelector<HTMLCanvasElement>(selector)!
  const pixels = c.getContext('2d')!.getImageData(0,0,c.width,c.height)
  const digest = await crypto.subtle.digest('SHA-256',pixels.data)
  return Array.from(new Uint8Array(digest).slice(0,12))
}

// Compare each renderer to a clean replay on the same machine.
async function capture(page: Page) {
  await page.evaluate(() => new Promise<void>(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
  return {
    map: await page.evaluate(hash,'#map'),
    feed: await page.evaluate(hash,'.feed:not([hidden]) canvas'),
    viewer: await page.evaluate(hash,'#fleet canvas'),
    time: await page.locator('time').textContent(),
  }
}

test('a context loss during a sprite draw recovers every paused view without advancing time', async ({page}) => {
  test.setTimeout(60_000)
  await page.addInitScript(() => {
    const state = window.recovery = {loseOnClear:false, lost:false, restored:false, extension:null} as Window['recovery']
    const proto = WebGL2RenderingContext.prototype
    const clear = proto.clear
    proto.clear = function(mask) {
      if (!state.extension) {
        state.extension = this.getExtension('WEBGL_lose_context')
        this.canvas.addEventListener('webglcontextlost', () => state.lost = true)
        this.canvas.addEventListener('webglcontextrestored', () => state.restored = true)
      }
      if (state.loseOnClear) {
        state.loseOnClear = false
        state.extension!.loseContext()
      }
      clear.call(this,mask)
    }
  })
  async function replay(mode: 'gpu' | 'interrupt' | 'cpu') {
    await page.goto('/?site=cerro-blanco-fray-luis&camera=4&seed=42')
    await page.locator('#loading').waitFor({state:'detached'})
    await page.locator('.camera-header .open-fleet').click()
    if (mode !== 'cpu') await page.waitForFunction(() => window.recovery.extension !== null)
    await page.evaluate(lose => {
      window.recovery.loseOnClear = lose
      const step = document.querySelector<HTMLButtonElement>('#step')!
      for (let i=0; i<31; i++) step.click()
    }, mode === 'interrupt')
    await expect(page.locator('time')).toHaveText('00:00:31')
  }
  await replay('gpu')
  const clean = await capture(page)
  await replay('interrupt')
  await page.waitForFunction(() => window.recovery.lost)
  const fallback = await capture(page)
  // The detached WebGL canvas must stay reachable during software rendering.
  await page.requestGC()
  await page.evaluate(() => window.recovery.extension!.restoreContext())
  await page.waitForFunction(() => window.recovery.restored)
  expect.soft(await capture(page)).toEqual(clean)

  await page.addInitScript(disableWebGL)
  await replay('cpu')
  expect(fallback).toEqual(await capture(page))
  expect(fallback.feed).not.toEqual(clean.feed)
})

test('resuming on the tick of a crossing keeps the displayed vehicle and count in place', async ({page}) => {
  await page.clock.install({time: new Date('2026-01-01T00:00:00Z')})
  await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'))
  await page.goto('/?site=cerro-blanco-fray-luis&seed=42')
  await page.locator('#loading').waitFor({state:'detached'})
  await page.evaluate(() => {
    document.querySelector<HTMLButtonElement>('[data-rate="0.5"]')!.click()
    for (let i=0; i<57; i++) document.querySelector<HTMLButtonElement>('#step')!.click()
  })
  await page.clock.runFor(48)
  const count = page.locator('#side-count')
  expect(await count.textContent()).toBe('20')
  const paused = await page.evaluate(hash,'#map')
  await page.evaluate(() => document.querySelector<HTMLButtonElement>('#run')!.click())
  await page.clock.runFor(16)
  expect(await count.textContent()).toBe('20')
  expect(await page.evaluate(hash,'#map')).toEqual(paused)
})

test('software camera detections agree with pixel changes when removing an arrival', async ({page}) => {
  await page.addInitScript(disableWebGL)
  await page.route('**/fixture', r => r.fulfill({contentType:'text/html', body:'<!DOCTYPE html>'}))
  await page.goto('/fixture')
  const results = await page.evaluate(async path => {
    const scenes: typeof import('./scenes.ts') = await import(path)
    return scenes.occlusion()
  }, '/tests/visual/scenes.ts')
  for (const {captured,headless} of results) expect(captured).toEqual(headless)
  expect(results.map(({changed,detected}) => ({changed,detected}))).toEqual([
    {changed:false, detected:false},
    {changed:false, detected:false},
    {changed:true, detected:true},
  ])
})
