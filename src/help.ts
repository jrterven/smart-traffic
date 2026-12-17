import { ChevronDown, ScanEye, createElement } from 'lucide'
import { topics } from './helpTopics.ts'
import { spanish, t } from './locale.ts'

const get = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!
const visibleSteps = () => topics.flatMap(topic => topic.steps)
  .filter(step => !('city' in step && step.city) || document.body.classList.contains('city'))

function buildTopics(start: (target: string) => void) {
  const root = get('#guide-topics')
  for (const topic of topics) {
    const group = document.createElement('details')
    group.className = 'guide-section'
    const heading = document.createElement('summary')
    heading.append(createElement(topic.icon),topic.title,createElement(ChevronDown))
    group.append(heading)
    for (const step of topic.steps) {
      const entry = document.createElement('section')
      const title = document.createElement('h4')
      title.textContent = step.title
      const show = document.createElement('button')
      const label = spanish ? 'Mostrar' : 'Show me'
      show.append(createElement(ScanEye),label)
      show.setAttribute('aria-label',label + ' · ' + step.title)
      show.onclick = () => start(step.target)
      if ('city' in step && step.city) entry.className = 'city-only'
      title.append(show)
      entry.append(title)
      for (const text of [step.intro,step.detail]) {
        const p = document.createElement('p')
        p.textContent = text
        entry.append(p)
      }
      group.append(entry)
    }
    root.append(group)
  }
}

// Keep the highlighted control readable even on a short phone in landscape.
function place(target: HTMLElement, card: HTMLElement, ring: HTMLElement) {
  const r = target.getBoundingClientRect()
  const w = innerWidth, h = innerHeight, gap = 17, pad = 10
  const left = Math.max(3,r.left-5), right = Math.min(w-3,r.right+5)
  const top = Math.max(3,r.top-5), bottom = Math.min(h-3,r.bottom+5)
  Object.assign(ring.style,{left:left+'px',top:top+'px',width:right-left+'px',height:bottom-top+'px'})
  const sideRoom = Math.floor(Math.max(left,w-right)-gap-pad)
  card.style.width = h < 540 && sideRoom >= 218 ? Math.min(348,sideRoom)+'px' : ''
  const width = card.offsetWidth
  const side = left >= width+gap+pad ? 'left' : w-right >= width+gap+pad ? 'right' : ''
  const above = top > h-bottom
  const space = side ? h-2*pad : Math.max(top,h-bottom)-gap-pad
  card.style.maxHeight = Math.max(0,space) + 'px'
  const height = card.offsetHeight
  const x = side === 'left' ? left-gap-width : side === 'right' ? right+gap :
    Math.min(w-width-pad,Math.max(pad,(left+right-width)/2))
  const y = side ? Math.min(h-height-pad,Math.max(pad,(top+bottom-height)/2)) :
    above ? top-gap-height : bottom+gap
  Object.assign(card.style,{left:x+'px',top:y+'px'})
  card.dataset.side = side || (above ? 'above' : 'below')
  const offset = side ? (top+bottom)/2-y : (left+right)/2-x
  card.style.setProperty('--pointer',Math.max(18,Math.min((side ? height : width)-18,offset))+'px')
}

export function simulatorHelp(closeMenus: () => void) {
  const guide = get<HTMLDialogElement>('#guide')
  const tour = get<HTMLDialogElement>('#tour')
  const card = get('#tour-card')
  const ring = get('#spotlight')
  const next = get<HTMLButtonElement>('#tour-next')
  const back = get<HTMLButtonElement>('#tour-back')
  const panel = get('aside')
  const classes = document.body.classList
  let steps = visibleSteps()
  let index = 0
  let savedScroll = 0

  function position() {
    if (!tour.open) return
    const target = get(steps[index].target)
    classes.toggle('tour-panel',panel.contains(target))
    classes.toggle('tour-header',!!target.closest('header'))
    classes.toggle('tour-stats',target.id === 'stats')
    if (panel.contains(target)) {
      const rect = target.getBoundingClientRect()
      const bounds = panel.getBoundingClientRect()
      panel.scrollTop += rect.top - bounds.top - (bounds.height - rect.height)/2
    }
    place(target,card,ring)
  }

  function display(i: number) {
    index = i
    const step = steps[i]
    const final = i === steps.length-1
    get('#tour-title').textContent = step.title
    get('#tour-description').textContent = step.intro
    get('#tour-progress').textContent = spanish ? `Paso ${i+1} de ${steps.length}` : `Step ${i+1} of ${steps.length}`
    get('#tour-track div').style.width = (i+1)/steps.length*100+'%'
    back.disabled = i === 0
    get('#tour-next span').textContent = t(final ? 'Finish tour' : 'Next')
    get('#tour-card [aria-live]').scrollTop = 0
    position()
    if (!i || document.activeElement !== back) next.focus({preventScroll:true})
  }

  function start(selector?: string) {
    closeMenus()
    steps = visibleSteps()
    guide.close()
    savedScroll = panel.scrollTop
    classes.add('touring')
    tour.showModal()
    display(Math.max(0,steps.findIndex(step => step.target === selector)))
  }

  function exit() {
    tour.close()
    classes.remove('touring','tour-panel','tour-header','tour-stats')
    panel.scrollTop = savedScroll
  }

  function openGuide() {
    closeMenus()
    const count = visibleSteps().length
    get('#tour-intro').textContent = spanish ? count + ' pasos para conocer los controles' : count + ' steps on the live interface'
    guide.showModal()
  }

  buildTopics(start)
  get('#help').onclick = openGuide
  get('#tour-start').onclick = () => start()
  get('#tour-index').onclick = () => { exit(); openGuide() }
  get('#tour-exit').onclick = exit
  tour.oncancel = event => { event.preventDefault(); exit() }
  next.onclick = () => index+1 === steps.length ? exit() : display(index+1)
  back.onclick = () => display(index-1)
  tour.onkeydown = event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    if (event.key === 'ArrowRight') next.click()
    else if (event.key === 'ArrowLeft') back.click()
    else return
    event.preventDefault()
  }
  window.addEventListener('resize',position)
  const observer = new ResizeObserver(position)
  observer.observe(card)
  observer.observe(panel)
  return {start,open: () => guide.open || tour.open}
}
