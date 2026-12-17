import { expect, test } from 'playwright/test'

test.use({hasTouch:true})

test('compact camera view keeps every map tool clear of playback', async ({page}) => {
  await page.setViewportSize({width:320,height:551})
  await page.goto('/?lang=es&site=cerro-blanco-fray-luis&camera=4&detections=1&seed=42')
  await page.locator('.feed-count:visible').waitFor()
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  for (const height of [551,568,640]) {
    await page.setViewportSize({width:320,height})
    const playback = (await page.locator('.playback').boundingBox())!
    const tools = page.locator('.map-tools button.hud')
    for (const button of await tools.all()) {
      const r = (await button.boundingBox())!
      expect(r.y+r.height).toBeLessThanOrEqual(playback.y)
      await button.tap({trial:true})
    }
  }
  await page.setViewportSize({width:320,height:551})
  await page.locator('#expand').tap()
  await expect(page.locator('body')).toHaveClass(/expanded/)
})
