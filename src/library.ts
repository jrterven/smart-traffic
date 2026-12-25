import { createElement, X, Pencil, Trash2, Download, type IconNode } from 'lucide'
import { t, spanish } from './locale.ts'
import { clock, profiles } from './labels.ts'
import { library, maxFileSize, replay, sequence, validateSequence, type Replay, type Sequence, type Stored } from './sequences.ts'
import { scenarios } from './sim/network.ts'
import type { Result } from './sim/backtest.ts'
import { HZ } from './sim/signals.ts'

const tr = (en:string, es:string) => spanish ? es : en
function node<K extends keyof HTMLElementTagNameMap>(type:K, text='') {
  const el = document.createElement(type)
  el.textContent = text
  return el
}
function button(title:string, action:()=>void, icon?:IconNode) {
  const el = node('button',icon ? '' : title)
  el.type = 'button'
  el.className = icon ? 'icon-button' : 'action'
  if (icon) {
    el.append(createElement(icon))
    el.title = title
    el.setAttribute('aria-label',title)
  }
  el.onclick = action
  return el
}
function describe(data:Sequence) {
  return [scenarios[data.scenarioId].name,t(profiles[data.settings.model][0]),clock(data.durationTicks/HZ,true),
    data.events.length + tr(' changes',' cambios'), data.initialDemand.length + tr(' initial',' iniciales')].join(' · ')
}
export function exportJSON(data:Sequence) {
  const link = node('a')
  link.href = URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}))
  link.download = data.name.replace(/[^\p{L}\p{N} _-]/gu,'-') + '.json'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
const errors:Record<string,string> = {
  'Invalid time or event order':'Tiempo u orden de eventos inválido',
  'Invalid duration':'Duración inválida','Invalid settings':'Configuración inválida',
  'Unknown or repeated direction':'Sentido inexistente o repetido','Invalid demand percentage':'Porcentaje fuera de 0 a 500',
  'Invalid number of changes':'Cantidad de cambios inválida','Invalid timeline':'Secuencia incompleta',
  'Incompatible sequence version':'Versión incompatible','Unknown scenario':'Escenario desconocido',
  'Invalid sequence name':'Nombre inválido','File exceeds 1 MB':'El archivo supera 1 MB',
  'Invalid controller':'Controlador inválido','Unknown setting':'Ajuste desconocido','Invalid setting':'Ajuste inválido',
}
function reason(error:unknown) {
  const [message,key] = error instanceof Error ? error.message.split(' · ') : []
  return Object.hasOwn(errors,message) ? tr(message,errors[message]) + (key ? ' · ' + key : '') :
    tr('Unable to read this file. Check the JSON.','No se pudo leer el archivo. Revisa el JSON.')
}

export function sequenceLibrary(options:{
  locked:()=>boolean, start:(run:Replay)=>void, compare:(run:Replay)=>void, custom:()=>string,
}) {
  const dialog = node('dialog')
  dialog.id = 'library'
  const head = node('div')
  head.className = 'dialog-title'
  const title = node('h2',tr('My sequences','Mis secuencias'))
  title.id = 'library-title'
  dialog.setAttribute('aria-labelledby',title.id)
  head.append(title,button(t('Close'),()=>dialog.close(),X))
  const file = node('input')
  file.type = 'file'
  file.accept = '.json,application/json'
  file.hidden = true
  const form = node('form')
  const name = node('input')
  name.placeholder = tr('Sequence name','Nombre de la secuencia')
  name.required = true
  name.maxLength = 80
  name.setAttribute('aria-label',name.placeholder)
  const save = node('button',tr('Save','Guardar'))
  save.className = 'action primary'
  const cancel = button(t('Cancel'),()=>{form.hidden=true;status.textContent=''})
  const details = node('p')
  form.append(details,name,save,cancel)
  const actions = node('div')
  const search = node('input')
  search.type = 'search'
  search.placeholder = tr('Search by name or road','Buscar nombre o vía')
  search.setAttribute('aria-label',search.placeholder)
  actions.append(search,button(tr('Import JSON','Importar JSON'),()=>file.click()),file)
  actions.className = 'library-tools'
  const status = node('p')
  status.setAttribute('role','status')
  const list = node('div')
  list.className = 'library-list'
  dialog.append(head,actions,form,status,list)
  document.body.append(dialog)
  let rows:Stored[] = []

  function edit(data:Sequence,id?:string) {
    name.value = data.name
    details.textContent = describe(data)
    status.textContent = ''
    form.hidden = false
    name.focus()
    name.select()
    dialog.scrollTop = 0
    form.onsubmit = async e => {
      e.preventDefault()
      const next = {...data,name:name.value.trim()}
      if (!next.name) {name.focus();return}
      const used = (n:string) => rows.some(r=>r.id !== id && r.data.name === n)
      if (used(next.name)) {
        let i = 2
        do { name.value = next.name.slice(0,70) + ' (' + i++ + ')' } while (used(name.value))
        status.textContent = tr('Name in use. Save again to keep a copy.','Ese nombre ya existe. Guarda de nuevo para conservar una copia.')
        return
      }
      save.disabled = true
      try {
        await library.put(next,id)
        form.hidden = true
        await load()
        status.textContent = tr('Saved on this browser · ','Guardada en este navegador · ') + next.name
      } catch {
        status.replaceChildren(tr('Could not save locally. ','No se pudo guardar en este navegador. '),
          button(tr('Download JSON','Descargar JSON'),()=>exportJSON(next)))
      } finally {save.disabled = false}
    }
  }

  function launch(data:Sequence,compare:boolean) {
    if (options.locked()) {
      status.textContent = tr('Stop the current trial first.','Detén primero la prueba en curso.')
      return
    }
    const run = replay(data)
    if (run.policy === 'custom' && run.customName !== options.custom()) {
      if (!confirm(tr('Original controller unavailable. Continue with fixed time as reference?',
        'Falta el controlador original. ¿Continuar con tiempo fijo como referencia?'))) return
      run.policy='fixed'
      run.customName=''
    }
    dialog.close()
    if (compare) options.compare(run)
    else options.start(run)
  }
  function render() {
    list.replaceChildren()
    for (const {id,data} of rows) {
      if (!(data.name + ' ' + describe(data)).toLowerCase().includes(search.value.toLowerCase())) continue
      const item = node('article')
      const toolbar = node('div')
      const start = button(tr('Replay','Repetir'),()=>launch(data,false))
      start.classList.add('primary')
      toolbar.append(start,button(t('Compare'),()=>launch(data,true)),
        button(tr('Export JSON','Exportar JSON'),()=>exportJSON(data),Download),
        button(tr('Rename','Renombrar'),()=>edit(data,id),Pencil),
        button(tr('Delete','Eliminar'),async()=>{
          if (!confirm(tr('Delete ','¿Eliminar ') + data.name + '?')) return
          try {await library.remove(id); form.hidden = true; await load()}
          catch {status.textContent=tr('Could not delete.','No se pudo borrar.')}
        },Trash2))
      item.append(node('strong',data.name),node('p',describe(data)),toolbar)
      list.append(item)
    }
    if (!list.childElementCount) list.append(node('p',rows.length ? tr('No matches','Sin coincidencias') :
      tr('Save a run from Results or import a JSON file.','Guarda una prueba desde Resultados o importa un archivo JSON.')))
  }
  async function load() {
    rows = []
    try {rows = (await library.all()).map(r=>({...r,data:validateSequence(r.data)}))}
    catch {status.textContent=tr('Local storage unavailable.','Almacenamiento local no disponible.')}
    search.value=''
    render()
  }
  search.oninput = render
  file.onchange = async()=>{
    const source = file.files?.[0]
    file.value = ''
    if (!source) return
    try {
      if (source.size > maxFileSize) throw Error('File exceeds 1 MB')
      edit(validateSequence(JSON.parse(await source.text())))
    } catch (error) {status.textContent=reason(error)}
  }
  return async function open(run?:Result) {
    form.hidden = true
    status.textContent = ''
    dialog.showModal()
    await load()
    if (run) {
      try { edit(sequence(run,scenarios[run.scenario].name)) }
      catch (error) {status.textContent=reason(error)}
    }
  }
}
