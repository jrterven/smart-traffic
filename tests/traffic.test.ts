import assert from 'node:assert/strict'
import { test } from 'node:test'
import { advanceTrial, compare, result, sameDemand } from '../src/sim/backtest.ts'
import { trafficModels } from '../src/sim/demand.ts'
import { network, scenarios, type ScenarioId } from '../src/sim/network.ts'
import { fixed, HZ } from '../src/sim/signals.ts'
import { TrafficSimulation } from '../src/sim/simulation.ts'
import { bearings, flowTargets, headingArrow, screenCompass, screenSide, validChanges, type TrafficPlan } from '../src/sim/traffic.ts'
import { replay, sequence, validateSequence } from '../src/sequences.ts'
import { proposal } from '../src/trafficProtocol.ts'

const site = 'constituyentes-pasteur'
const east = {targetId:'avenue:1',percent:200}
const west = {targetId:'avenue:-1',percent:0}
const restore = {...east,percent:100}
const plan:TrafficPlan = {initialDemand:[west],events:[
  {tick:1200,order:0,changes:[east]}, {tick:3600,order:1,changes:[restore]},
]}

test('screen-relative arrows rotate clockwise while geographic bearings stay fixed',()=>{
  assert.deepEqual(screenCompass(0),{up:'N',right:'E',down:'S',left:'W'})
  assert.deepEqual(screenCompass(90),{up:'W',right:'N',down:'E',left:'S'})
  assert.equal(bearings.map(b=>headingArrow(b,0)).join(''),'→↘↓↙←↖↑↗')
  assert.equal(bearings.map(b=>headingArrow(b,90)).join(''),'↓↙←↖↑↗→↘')
  assert.equal(screenSide('NW',90),'up-right')
  assert.equal(screenSide('SE',90),'down-left')
})

test('each source belongs to one real direction, including T junctions and one way roads',()=>{
  let total=0
  for (const id of Object.keys(scenarios) as ScenarioId[]) {
    const net=network(id), groups=flowTargets(net)
    assert.deepEqual(groups.flatMap(t=>t.laneIds).sort((a,b)=>a-b),net.lanes.filter(l=>l.source).map(l=>l.id))
    total+=groups.length
    const sim=new TrafficSimulation(id)
    sim.step()
    assert.equal(sequence(result(sim,'fixed'),'x').scenarioId,id)
  }
  assert.equal(total,70)
  assert.equal(flowTargets(network('zaragoza-corregidora')).length,3)
  assert.equal(flowTargets(network('zaragoza-pasteur')).filter(g=>g.mustTurn).length,1)
  assert.deepEqual(flowTargets(network(site)).map(t=>[t.from,t.toward]),[['W','E'],['E','W'],['N','S'],['S','N']])
  const sim=new TrafficSimulation('central')
  sim.demand.queue([{targetId:'cross:J2:-1',percent:500}])
  sim.step()
  for(const lane of sim.network.lanes) assert.equal(sim.demand.factors[lane.id], lane.street===1 && lane.dir===-1 ? 5 : 1)
})

test('atomic proposal validation, same-step edits and independent restoration',()=>{
  const sim=new TrafficSimulation(site)
  const {demand}=sim
  for (const invalid of [east,{...west,targetId:'absent'},...[Infinity,NaN,-1,501].map(percent=>({...west,percent}))]) {
    assert.throws(()=>demand.queue([east,invalid]))
    assert.deepEqual(demand.active,[])
  }
  assert.throws(()=>proposal({kind:'clarify',changes:[east],question:'?',explanation:''},demand.targets))
  assert.throws(()=>validChanges([{...east,code:'unexpected'}],demand.targets))
  demand.queue([east,west])
  demand.queue([{...east,percent:250}])
  demand.queue([{...west,percent:100}])
  assert.equal(demand.waiting,true)
  assert.equal(result(sim,'fixed',true).traffic,undefined)
  assert.deepEqual(demand.active,[{...east,percent:250}])
  sim.step()
  assert.deepEqual(demand.snapshot()!.events.map(e=>[e.tick,e.order]),[[0,0],[0,1],[0,2]])
  assert.deepEqual(demand.queue([{...east,percent:250}]),[])
  sim.settings.model='event'
  sim.reset()
  assert.deepEqual(sim.demand.snapshot(),{initialDemand:[{...east,percent:250}],events:[]})
})

test('zero stops new arrivals without deleting vehicles or creating a backlog across models',()=>{
  for (const model of trafficModels) {
    const sim=new TrafficSimulation(site,{model})
    const all=sim.demand.targets.map(({targetId})=>({targetId,percent:0}))
    const vehicles=sim.vehicles.slice()
    sim.demand.queue(all)
    sim.step()
    assert.ok(vehicles.some(v=>sim.vehicles.includes(v)))
    advanceTrial(sim,200,200)
    assert.equal(sim.metrics().offered,0)
    sim.demand.queue(all.map(c=>({...c,percent:100})))
    sim.step()
    assert.ok(sim.metrics().offered<5)
    sim.reset(42,48,{initialDemand:all,events:[]})
    assert.equal(sim.vehicles.length,0)
    sim.demand.queue(all.map(c=>({...c,percent:500})))
    advanceTrial(sim,1200,1200)
    assert.ok(sim.metrics().blocked>0)
    sim.settings.density=0
    sim.reset()
    advanceTrial(sim,200,200)
    assert.equal(sim.metrics().offered,0)
  }
})

test('five minutes with seed 42, replay, independent clocks and policy comparisons',()=>{
  const sim=new TrafficSimulation(site,{seed:42,model:'rush'},fixed,{initialDemand:[west],events:[]})
  for (const event of plan.events) {
    advanceTrial(sim,event.tick,Infinity)
    sim.demand.queue(event.changes)
  }
  advanceTrial(sim,300*HZ,Infinity)
  const original=result(sim,'fixed')
  assert.deepEqual(original.traffic,plan)
  const saved=sequence(original,'Salida de oficinas')
  const run=replay(JSON.parse(JSON.stringify(saved)))
  for (const speed of [1,20]) {
    const copy=new TrafficSimulation(run.scenario,run.settings,fixed,run.traffic)
    while(!advanceTrial(copy,300*HZ,speed)) { /* advance until end */ }
    assert.deepEqual(result(copy,'fixed'),original)
  }
  const job=compare(site,sim.settings,300,{name:'example',fn:fixed},['fixed','actuated','custom'],run.traffic)
  let step=job.next()
  while(!step.done) step=job.next()
  for(const other of step.value) assert.ok(sameDemand(original,other))
  assert.ok(!sameDemand(original,{...original,traffic:undefined}))
  const branch=new TrafficSimulation(site,sim.settings,fixed,plan)
  advanceTrial(branch,1500,Infinity)
  assert.throws(()=>branch.demand.queue([west]))
  branch.demand.continueLive()
  assert.equal(branch.demand.remaining,0)
  assert.equal(branch.demand.snapshot()!.events.length,1)
  assert.equal(saved.events.length,2)
})

test('import validates versions, settings, time, order and targets, strips non-replay data',()=>{
  const sim=new TrafficSimulation(site,{},fixed,plan)
  advanceTrial(sim,4000,Infinity)
  const data=sequence(result(sim,'fixed'),'Test')
  assert.deepEqual(validateSequence({...data,token:'private',conversation:[]}),data)
  for(const patch of [{schemaVersion:2},{engineVersion:2},{ticksPerSecond:1},{policy:'wave'},{name:''},
    {scenarioId:'__proto__'},{durationTicks:3600},{initialDemand:[east,east]},
    {events:[{tick:-1,order:0,changes:[west]}]}, {events:plan.events.slice().reverse()},
    {events:[{tick:1,order:0,changes:[{...west,percent:501}]}]},
    {events:[{tick:1,order:0,changes:[{...west,targetId:'cross:J9:1'}]}]}]) {
    assert.throws(()=>validateSequence({...data,...patch}))
  }
  for(const settings of [{density:120},{speedLimit:22},{schedule:'1-0'},{seed:-1},{model:'x'},{code:'unused'}]) {
    assert.throws(()=>validateSequence({...data,settings:{...data.settings,...settings}}))
  }
})
