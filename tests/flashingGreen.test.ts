import assert from 'node:assert/strict'
import { test } from 'node:test'
import { presetURL, readPreset, switchPreset } from '../src/preset.ts'
import { advanceTrial, comparisonRows, controllers, result } from '../src/sim/backtest.ts'
import { csvRow } from '../src/sim/export.ts'
import { siteIds } from '../src/sim/queretaro.ts'
import { dimGreen, greenTime, HZ, light, MIN_GREEN } from '../src/sim/signals.ts'
import { TrafficSimulation } from '../src/sim/simulation.ts'

const site = 'cerro-blanco-fray-luis'

test('complete pre-flashing replay URLs reproduce the original camera trial', () => {
  // Frozen output of the old link generator, independent of today's sliders.
  const params = new URLSearchParams('lang=es&site=cerro-blanco-fray-luis&model=urban&seed=42&seconds=50' +
    '&controller=camera&density=20&speedLimit=40&avenueGreen=17&crossGreen=17&turnGreen=10&yellow=3' +
    '&heavy=12&turns=25&leftTurns=25&variation=12&headway=1.4&sideDemand=55')
  const {settings,policy,seconds} = readPreset(params,site)
  assert.equal(settings.flashingGreen,0)
  const sim = new TrafficSimulation(site,settings,controllers[policy])
  advanceTrial(sim,seconds!*HZ,seconds!*HZ)
  const {demandId,passed,stoppedSeconds} = sim.metrics()
  assert.deepEqual([demandId,passed,stoppedSeconds],['f14681ca',22,634.9])
  const migrated = presetURL(new URL('https://example.org'),site,settings,policy,seconds)
  assert.equal(migrated.searchParams.get('flashingGreen'),'0')
  params.delete('controller')
  assert.equal(readPreset(params,site).settings.flashingGreen,0)
  params.set('flashingGreen','4')
  assert.equal(readPreset(params,site).settings.flashingGreen,4)
  const partial = new URLSearchParams('site='+site+'&model=urban&seed=42&seconds=50&controller=camera&density=20')
  assert.equal(readPreset(partial,site).settings.flashingGreen,2)
})

test('near-integer URL parameters cannot send fractional warnings or seeds to reset', () => {
  for (const raw of ['1e-10','2.000000001','3.999999999']) {
    const {settings} = readPreset(new URLSearchParams('flashingGreen='+raw+'&seed='+raw+'&headway=1.4'),site)
    assert.equal(settings.flashingGreen,2)
    assert.equal(settings.headway,1.4)
    assert.doesNotThrow(()=>new TrafficSimulation(site,settings))
  }
})

test('explicit actions own the first tick even when warmup ends inside a fixed warning', () => {
  const manual = new TrafficSimulation(site,{seed:42,density:20})
  const callback = new TrafficSimulation(site,manual.settings,s=>s.axis)
  assert.equal(manual.observe()[0].flashingRemaining,2)
  for (let tick=0;tick<3*HZ;tick++) {
    manual.step(['avenue'])
    callback.step()
    assert.deepEqual(manual.observe(),callback.observe())
  }
  assert.equal(manual.signals[0].stage,'green')
  manual.reset()
  manual.step(['next'])
  assert.equal(manual.observe()[0].flashingRemaining,2)
  for (let i=0;i<2*HZ;i++) manual.step(['avenue'])
  assert.equal(manual.signals[0].stage,'yellow')
  manual.reset()
  manual.step()
  for (let i=1;i<2*HZ;i++) manual.step(['avenue'])
  assert.equal(manual.signals[0].stage,'yellow')
})

test('switching controllers before the first tick refreshes the fixed warning preview', () => {
  const sim = new TrafficSimulation(site,{density:0})
  sim.controller = controllers.camera
  assert.equal(sim.observe()[0].flashingRemaining,0)
  sim.controller = controllers.fixed
  assert.equal(sim.observe()[0].flashingRemaining,2)
  sim.step()
  sim.controller = controllers.camera
  assert.equal(sim.observe()[0].flashingRemaining,2-1/HZ)
})

test('with competing demand, fixed includes the warning and adaptive thresholds precede it', () => {
  for (const policy of ['fixed','actuated','camera'] as const) {
    const sim = new TrafficSimulation(site,{density:100,seed:42},controllers[policy])
    const [signal] = sim.signals
    const warningStart = (policy==='fixed' ? 15 : 17)*HZ
    const remaining = warningStart - signal.ticks
    assert.ok(remaining>0)
    advanceTrial(sim,remaining-1,remaining)
    assert.equal(sim.observe()[0].flashingRemaining,0)
    sim.step()
    assert.equal(signal.ticks,warningStart)
    assert.equal(sim.observe()[0].flashingRemaining,2)
    for (let i=0;i<2*HZ;i++) {
      assert.equal(signal.stage,'green')
      sim.step()
    }
    assert.equal(signal.stage,'yellow')
  }
})

test('each fixed city phase flashes twice inside its green and then keeps yellow and all red', () => {
  for (const id of siteIds) {
    const sim = new TrafficSimulation(id,{density:0})
    sim.reset(42,0)
    const [signal] = sim.signals
    for (const [index,phase] of sim.network.plan.entries()) {
      assert.equal(signal.index,index)
      const duration = greenTime(phase,sim.settings) * HZ
      for (let tick=0; tick<duration; tick++) {
        const remaining = duration-tick
        assert.equal(signal.stage,'green')
        assert.equal(signal.flashTicks,remaining <= 2*HZ ? remaining : 0)
        assert.equal(dimGreen(signal),remaining <= 2*HZ && tick % HZ >= HZ/2)
        assert.equal(light(signal,phase.axis,phase.dir || 1,true),phase.left ? 'green' : 'red')
        sim.step()
      }
      for (let tick=0; tick<sim.settings.yellow*HZ; tick++) {
        assert.equal(signal.stage,'yellow')
        assert.equal(dimGreen(signal),false)
        sim.step()
      }
      for (let tick=0; tick<HZ; tick++) {
        assert.equal(signal.stage,'clearance')
        sim.step()
      }
    }
  }
})

test('custom plans, warmup and every allowed warning duration keep fixed playback deterministic', () => {
  for (let seconds=0; seconds<=5; seconds++) {
    const sim = new TrafficSimulation(site,{flashingGreen:seconds,schedule:'3-5_1-5_2-5_4-5',density:0})
    sim.reset(42,0)
    for (let i=0; i<4; i++) {
      let flashing = 0
      for (let tick=0;tick<9*HZ;tick++) {
        if (sim.observe()[0].flashingRemaining) flashing++
        sim.step()
      }
      assert.equal(flashing,seconds*HZ)
    }
    assert.equal(sim.time,36)
  }
  const sim = new TrafficSimulation(site,{density:0})
  assert.equal(sim.observe()[0].flashingRemaining,2)
  sim.controller = controllers.camera
  sim.reset()
  assert.equal(sim.observe()[0].flashingRemaining,0)
  for (const flashingGreen of [-1,1.5,NaN,6]) assert.throws(() => new TrafficSimulation(site,{flashingGreen}),RangeError)
})

test('a single adaptive request commits the warning without restarting it or accepting an early change', () => {
  for (const flashingGreen of [0,1,3,5]) {
    const sim = new TrafficSimulation(site,{density:0,flashingGreen},()=>'next')
    sim.reset(42,0)
    for (let i=0;i<MIN_GREEN*HZ;i++) sim.step()
    for (let i=flashingGreen*HZ;i>0;i--) {
      const [state] = sim.observe()
      assert.equal(state.stage,'green')
      assert.equal(state.flashingRemaining,i/HZ)
      assert.equal(state.approaches.find(a=>a.dir===1 && a.axis==='avenue')!.leftLamp,'green')
      sim.step([i%2 ? 'avenue' : 'next'])
    }
    assert.equal(sim.signals[0].stage,'yellow')
    assert.equal(sim.signals[0].ticks,0)
  }
})

test('warnings are city-only and survive URLs, history matching and CSV', () => {
  const read = (value:string) => readPreset(new URLSearchParams('flashingGreen='+value),site).settings
  assert.equal(read('6').flashingGreen,2)
  assert.equal(read('1.5').flashingGreen,2)
  const settings = read('3')
  assert.equal(settings.flashingGreen,3)
  const url = presetURL(new URL('https://example.org'),site,settings,'camera',60)
  assert.equal(readPreset(url.searchParams,site).settings.flashingGreen,3)
  const corridor = switchPreset(site,'central',settings)
  assert.equal(corridor.flashingGreen,0)
  assert.equal(readPreset(url.searchParams,'central').settings.flashingGreen,0)
  assert.equal(switchPreset('central',site,corridor).flashingGreen,2)
  const sim = new TrafficSimulation(site,settings)
  const fixed = result(sim,'fixed')
  const camera = result(new TrafficSimulation(site,read('0'),controllers.camera),'camera')
  assert.equal(comparisonRows([camera,fixed])[0].baseline,undefined)
  const row = csvRow(fixed,sim.observe())
  assert.equal(row.line.split(',')[row.header.split(',').indexOf('flashing_green_s')],'3')
})
