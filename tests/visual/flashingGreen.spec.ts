import { expect, test, type Page } from 'playwright/test'

const city = '/?lang=es&site=cerro-blanco-fray-luis&density=0'

test('adaptive controls distinguish the request threshold from the start of yellow', async ({page}) => {
  await page.goto(city + '&controller=camera')
  await expect(page.locator('#green-limit')).toHaveText('Umbral de cambio con demanda en rojo')
  await expect(page.locator('#flash-note')).toContainText('se suma al tiempo de verde')
  await page.locator('#camera-help').click()
  await expect(page.locator('#guide-example')).toContainText('17 s, el verde parpadea durante 2 s y el amarillo empieza a los 19 s')
  await page.keyboard.press('Escape')
  await page.locator('#flashingGreen').press('ArrowRight')
  await page.locator('#camera-help').click()
  await expect(page.locator('#guide-example')).toContainText('el amarillo empieza a los 20 s')
  await page.keyboard.press('Escape')
  await page.locator('#signal-plan').click()
  await expect(page.locator('#plan-timing')).toContainText('antes del parpadeo')
  await page.locator('#edit-phases').click()
  await expect(page.locator('#plan-timing')).toContainText('antes del parpadeo')
  await page.goto(city.replace('lang=es','lang=en') + '&controller=actuated')
  await expect(page.locator('#green-limit')).toHaveText('Change threshold with demand on red')
  await expect(page.locator('#flash-note')).toContainText('adds to green time')
})

test('near-integer replay values fall back without blocking startup', async ({page}) => {
  const errors: Error[] = []
  page.on('pageerror',error=>errors.push(error))
  await page.goto(city + '&flashingGreen=2.000000001&seed=1e-10')
  expect(errors).toEqual([])
  await expect(page.locator('#flashingGreen')).toHaveValue('2')
  await page.locator('#step').click()
  expect(await page.evaluate(()=>window.smartTraffic.metrics().time)).toBe(1)
})

// The empty map starts 15 seconds into a 17-second green after warmup.
// Read the actual overhead lamp paint, independently from the feed DOM.
async function greenPixels(page: Page) {
  return page.locator('#map').evaluate((canvas: HTMLCanvasElement) => {
    const pixels = canvas.getContext('2d')!.getImageData(0,0,canvas.width,canvas.height).data
    let count = 0
    for (let i=0; i<pixels.length; i+=4) {
      if (pixels[i] === 16 && pixels[i+1] === 255 && pixels[i+2] === 145) count++
    }
    return count
  })
}

test('map, feed and selector flash active arrows and lamps together and freeze on pause', async ({page}) => {
  await page.goto(city + '&camera=grid')
  const lamps = page.locator('.feed-id i[data-flashing], #camera-picker i[data-flashing]')
  await expect(lamps).toHaveCount(4)
  await expect(lamps.first()).toHaveAccessibleName(/Verde parpadeante/)
  const lit = await greenPixels(page)
  expect(lit).toBeGreaterThan(0)
  await page.evaluate(() => new Promise<void>(resolve => {
    document.querySelector<HTMLButtonElement>('#run')!.click()
    function check() {
      if (window.smartTraffic.metrics().time < 0.5) return requestAnimationFrame(check)
      document.querySelector<HTMLButtonElement>('#run')!.click()
      resolve()
    }
    requestAnimationFrame(check)
  }))
  await expect(page.locator('.camera-lamps [data-dim]')).toHaveCount(4)
  await expect(page.locator('.camera-lamps [data-color=red][data-dim]')).toHaveCount(0)
  await expect(lamps.first()).toHaveCSS('opacity','0.16')
  expect(await greenPixels(page)).toBeLessThan(lit)
  await page.waitForTimeout(550)
  await expect(page.locator('.camera-lamps [data-dim]')).toHaveCount(4)
  await page.locator('#step').click()
  await expect(lamps).toHaveCount(4)
  await page.locator('#step').click()
  await expect(lamps).toHaveCount(0)
  await expect(page.locator('.feed-id i[data-color=yellow]')).toHaveCount(2)
})

test('city slider updates replay links, supports zero and disappears on corridors', async ({page}) => {
  await page.goto(city)
  const slider = page.getByRole('slider',{name:'Verde parpadeante'})
  await expect(slider).toHaveValue('2')
  await slider.press('ArrowRight')
  await expect(page).toHaveURL(/flashingGreen=3/)
  await page.reload()
  await expect(slider).toHaveValue('3')
  await slider.press('Home')
  await expect(page).toHaveURL(/flashingGreen=0/)
  await page.locator('#cameras').click()
  await expect(page.locator('.feed-id i[data-color=green]')).toHaveCount(2)
  await expect(page.locator('.camera-lamps [data-flashing]')).toHaveCount(0)
  await page.locator('#scenario').click()
  await page.locator('[data-option=central]').click()
  await expect(page).toHaveURL(/site=central/)
  await expect(page.locator('[data-slider=flashingGreen]')).toBeHidden()
  await expect(page).not.toHaveURL(/flashingGreen/)
})
