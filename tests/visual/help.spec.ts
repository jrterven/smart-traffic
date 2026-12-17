import { expect, test, type Page } from 'playwright/test'

const city = '/?lang=es&site=cerro-blanco-fray-luis&controller=camera&seed=42&density=20'
const grid = '&camera=grid&detections=1'

async function load(page: Page, url: string) {
  await page.goto(url)
  await page.waitForFunction(() => !!window.smartTraffic)
}

async function checkHighlight(page: Page, selector: string) {
  const target = page.locator(selector)
  await expect(target).toBeInViewport()
  await expect(page.locator('#tour-next')).toBeInViewport({ratio:1})
  await expect.poll(() => target.evaluate(el => {
    const r = el.getBoundingClientRect()
    const ring = document.querySelector('#spotlight')!.getBoundingClientRect()
    const card = document.querySelector('#tour-card')!.getBoundingClientRect()
    const inside = r.left >= ring.left && r.right <= ring.right && r.top >= ring.top && r.bottom <= ring.bottom
    return inside && (card.left >= ring.right || card.right <= ring.left ||
      card.top >= ring.bottom || card.bottom <= ring.top)
  }),{message:'Highlight ' + selector + ' without covering it'}).toBe(true)
}

test('city tour reveals all 14 controls, then restores the compact camera layout', async ({page}) => {
  await page.setViewportSize({width:390,height:844})
  await load(page,city + grid)
  const metrics = page.locator('#active, #speed, #wait')
  await expect(page.locator('#active')).toBeHidden()
  await page.locator('#step').click()
  await page.locator('#help').click()
  await expect(page.locator('#tour-intro')).toContainText('14 pasos')
  await page.locator('#tour-start').click()
  await expect(page.locator('#tour-back')).toBeDisabled()
  const targets = ['#scenario','#toggle','#model','.trial-inputs','[data-slider=density]',
    '.vehicle-options','.policy-selector','#signal-plan','.playback','#stats','#cameras',
    '#detections','#compare','#results']
  for (const [i,target] of targets.entries()) {
    await expect(page.locator('#tour-progress')).toHaveText('Paso ' + (i+1) + ' de 14')
    await checkHighlight(page,target)
    if (target === '#stats') {
      await expect(metrics.filter({visible:true})).toHaveCount(3)
      await expect(page.locator('#counts')).toBeVisible()
      await page.setViewportSize({width:844,height:390})
      await checkHighlight(page,target)
      await expect(metrics.filter({visible:true})).toHaveCount(3)
      await expect(page.locator('.map-tools')).toBeHidden()
      await page.setViewportSize({width:390,height:844})
    }
    if (target === '#cameras') await expect(page.locator('#active')).toBeHidden()
    await page.locator('#tour-next').click()
  }
  await expect(page.locator('#tour')).toBeHidden()
  await expect(page.locator('#active')).toBeHidden()
  await expect(page.locator('aside')).toBeHidden()
  await expect(page.locator('#camera-panel')).toBeVisible()
  await expect(page.locator('#detections')).toHaveAttribute('aria-pressed','true')
  expect(await page.evaluate(() => window.smartTraffic.metrics().time)).toBe(1)
})

test('the guide and tour follow the selected scenario without a reload', async ({page}) => {
  await load(page,'/?site=central&tour=1')
  await expect(page.locator('#tour-progress')).toHaveText('Step 1 of 13')
  for (let i=0; i<7; i++) await page.keyboard.press('ArrowRight')
  await expect(page.locator('#tour-title')).toHaveText('Run the simulation')
  await page.locator('#tour-index').click()
  const guide = page.locator('#guide')
  await guide.getByText('Controllers and signal phases').click()
  const phases = guide.getByRole('heading',{name:/Review phases and turns/})
  await expect(guide.getByRole('heading',{name:/Choose a signal controller/})).toBeVisible()
  await expect(phases).toBeHidden()
  await expect(guide.getByText(/Open Phases for/)).toBeHidden()
  await page.keyboard.press('Escape')
  await page.locator('#scenario').click()
  await page.locator('[data-option="cerro-blanco-fray-luis"]').click()
  await expect(page.locator('#signal-plan')).toBeVisible()
  await page.locator('#help').click()
  await expect(phases).toBeVisible()
  await phases.getByRole('button').click()
  await expect(page.locator('#tour-progress')).toHaveText('Step 8 of 14')
  await checkHighlight(page,'#signal-plan')
  await page.locator('#tour-exit').click()
  await expect(page.locator('#tour')).toBeHidden()
})

test('help freezes a running trial through topic jumps and resumes it on Escape', async ({page}) => {
  await load(page,city + grid)
  await page.locator('#camera-size').click()
  await page.locator('#run').click()
  const time = () => page.evaluate(() => window.smartTraffic.metrics().time)
  await expect.poll(time).toBeGreaterThan(0)
  await page.keyboard.press('?')
  await expect(page.locator('#guide')).toBeVisible()
  const frozen = await time()
  const before = page.url()
  await page.getByText('Cámaras y detecciones',{exact:true}).click()
  await page.getByRole('button',{name:'Mostrar · Observa quién está esperando'}).click()
  await checkHighlight(page,'#detections')
  await page.keyboard.press('ArrowLeft')
  await checkHighlight(page,'#cameras')
  await page.keyboard.press('ArrowRight')
  await page.locator('#tour-back').click()
  await expect(page.locator('#tour-title')).toHaveText('Mira desde el semáforo')
  await page.locator('#tour-index').click()
  await page.locator('#tour-start').click()
  expect(await time()).toBe(frozen)
  await page.keyboard.press('Escape')
  await expect(page.locator('#tour')).toBeHidden()
  await expect(page.locator('body')).toHaveClass(/camera-large/)
  await expect(page.locator('#camera-panel')).toBeVisible()
  expect(page.url()).toBe(before)
  await expect.poll(time).toBeGreaterThan(frozen)
})
