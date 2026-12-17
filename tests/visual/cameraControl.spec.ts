import { expect, test, type Page } from 'playwright/test'
import type { Controller } from '../../src/sim/signals.ts'

declare global {
  interface Window {
    smartTraffic: {
      metrics(): {time: number}
      history(): unknown[]
      registerController(fn: Controller, options: {name:string}): void
    }
  }
}

// Reproduce the original 50 s trial before flashing was added.
const trial = '/?lang=es&controller=camera&site=cerro-blanco-fray-luis&density=20&seconds=50&seed=42&flashingGreen=0'

async function load(page: Page, url = trial) {
  await page.goto(url)
  await page.waitForFunction(() => !!window.smartTraffic)
}

test('history keeps matching fixed baselines and permits an explicit override', async ({page}) => {
  const errors: Error[] = []
  page.on('pageerror',error => errors.push(error))
  for (const seconds of [17,8]) {
    await load(page,trial + '&avenueGreen=' + seconds + '&crossGreen=' + seconds)
    await page.locator('#compare').click()
    await expect(page.locator('#ranking tbody tr')).toHaveCount(seconds === 17 ? 5 : 10,{timeout:15000})
  }
  const selected = page.locator('#ranking tbody tr').filter({hasText:'Por cámaras'}).filter({hasText:'17 / 17'})
  const delta = selected.locator('td').nth(2)
  await selected.locator('button').click()
  await expect(delta).toHaveText('+4')
  await page.locator('#delta-reference').selectOption({label:'Tiempos fijos · 8 / 8 / 3 s · Verde parpadeante 0 s'})
  await expect(delta).toHaveText('-3')
  await page.locator('#delta-reference').selectOption({index:0})
  await expect(delta).toHaveText('+4')
  expect(errors).toEqual([])
})

test('unchanged phases saved in the editor match the default camera plan in history', async ({page}) => {
  await load(page,trial.replace('controller=camera','controller=fixed'))
  await page.locator('#signal-plan').click()
  await page.locator('#edit-phases').click()
  await page.locator('#save-phases').click()
  await expect(page).toHaveURL(/schedule=1-17_2-17_3-17_4-17/)
  for (const policy of ['fixed','camera']) {
    if (policy === 'camera') await load(page)
    await page.locator('#step').evaluate((button: HTMLButtonElement) => {
      for (let i=0; i<50; i++) button.click()
    })
    await expect(page.locator('#analytics')).toBeVisible()
  }
  const rows = page.locator('#ranking tbody tr')
  await expect(rows).toHaveCount(2)
  await expect(rows.filter({hasText:'Por cámaras'}).locator('td').nth(2)).toHaveText('+4')
})

test('a heavy comparison uses a worker and cancellation leaves no partial results', async ({page}) => {
  await load(page,'/?site=central&density=100&seconds=300&controller=camera')
  const started = page.waitForEvent('worker')
  await page.locator('#compare').click()
  const worker = await started
  const closed = worker.waitForEvent('close')
  await page.waitForFunction(() => document.querySelector('progress')!.value > 1/6)
  await page.locator('#cancel').click()
  await closed
  await expect(page.locator('#analytics')).toBeHidden()
  expect(await page.evaluate(() => window.smartTraffic.history())).toEqual([])
  // A registered callback must retain its page closure after the worker exits.
  await page.evaluate(() => {
    const name = 'Registered on page'
    window.smartTraffic.registerController(s => name ? s.axis : 'next',{name})
  })
  await page.locator('#duration').fill('5')
  await page.locator('#duration').blur()
  await page.locator('#compare').click()
  await expect(page.locator('#ranking tbody tr')).toHaveCount(6,{timeout:15000})
  await expect(page.locator('#ranking')).toContainText('Registered on page')
  expect(await page.evaluate(() => window.smartTraffic.history().length)).toBe(6)
})

test('camera help on a narrow screen shows configured timing and keeps paused playback intact', async ({page}) => {
  await page.setViewportSize({width:360,height:640})
  await load(page,trial + '&yellow=4')
  await page.locator('#step').click()
  await page.locator('#toggle').click()
  await expect(page.locator('#green-limit')).toHaveText('Umbral de cambio con demanda en rojo')
  await expect(page.locator('#flash-note')).toHaveText('El verde pasa directamente a amarillo.')
  const help = page.locator('#camera-help')
  await help.click()
  const dialog = page.locator('#camera-guide')
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText('carriles que permiten esa vuelta')
  await expect(page.locator('#guide-yellow')).toHaveText('4 s')
  await expect(page.locator('#guide-interval')).toHaveText('0.5 s')
  await expect(page.locator('#guide-minimum')).toHaveText('5 s')
  expect(await dialog.evaluate(d => d.scrollWidth <= d.clientWidth)).toBe(true)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(help).toBeFocused()
  expect(await page.evaluate(() => window.smartTraffic.metrics().time)).toBe(1)
})

test('a failing registered callback discards finished worker runs', async ({page}) => {
  await load(page, trial.replace('seconds=50','seconds=5'))
  await page.evaluate(() => {
    window.smartTraffic.registerController(() => { throw new Error('Test failure') },{name:'Broken'})
  })
  await page.locator('#compare').click()
  await expect(page.locator('#toast')).toContainText('resultados parciales',{timeout:10000})
  await expect(page.locator('#analytics')).toBeHidden()
  expect(await page.evaluate(() => window.smartTraffic.history().length)).toBe(0)
})
