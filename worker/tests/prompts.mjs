// Opt-in integration tests with real, billable inference. Synthetic data only.
import {readInput, interpret} from '../src/interpret.ts'

const E = 'avenue:1', W = 'avenue:-1', S = 'cross:J1:1', N = 'cross:J1:-1'
const site = 'constituyentes-pasteur'
const both = percent => ({[E]:percent,[W]:percent})
const cross = percent => ({[S]:percent,[N]:percent})
const four = percent => ({...both(percent),...cross(percent)})
const reply = (message,reply) => [{message,reply}]
const cases = [
  ['oriente y vuelta','Duplica las llegadas por Constituyentes hacia el oriente y que de regreso no aparezcan coches',{[E]:200,[W]:0}],
  ['coloquial','A ver, que se ponga pesadísimo TODO Constituyentes',both('more')],
  ['ligero','Que por Pasteur pasen de vez en cuando, sin que quede desierta',cross('less')],
  ['sin acentos','pon a la mitaad lo q llega x conztituyentes de oeste a este',{[E]:50}],
  ['origen','Detén los carros que vienen del poniente por Constituyentes',{[E]:0}],
  ['destino','Que ya no nazca ni un carro en dirección al poniente en Constituyentes',{[W]:0}],
  ['desde sur','Sube al 145% los que vienen desde el sur por L. Pasteur',{[N]:145}],
  ['hacia sur','Por Pasteur, al sur bájale al 35% de la base y hacia el norte nada',{[S]:35,[N]:0}],
  ['excepción','En las dos calles todo al doble salvo Pasteur hacia el sur, ahí déjalo normal',{...both(200),[N]:200},{[S]:100}],
  ['negación','No cambies Constituyentes. En Pasteur baja a un tercio de la base en ambos sentidos',cross(100/3),{[W]:350}],
  ['tres destinos','Al este en Constituyentes triplica, al oeste a la mitad y en todo Pasteur ya no quiero que aparezcan autos',{[E]:300,[W]:50,...cross(0)}],
  ['relativo','Súbele un 25% a lo que hay ahorita en Constituyentes', {[E]:250,[W]:62.5},{[E]:200,[W]:50}],
  ['absoluto','Déjalo al 125% del modelo en Constituyentes',both(125),both(200)],
  ['puntos','A Pasteur quítale 30 puntos porcentuales a cada sentido',{[N]:170,[S]:120},{[N]:200,[S]:150}],
  ['menos','Reduce en un 40% lo actual de Constituyentes',both(150),both(250)],
  ['fracciones','Constituyentes al 12,5 % de su flujo normal',both(12.5)],
  ['duplicar base','Al doble del modelo original por Constituyentes',both(200),both(225)],
  ['reinicio general','Quita todos los cambios que hicimos, deja el tráfico original en todo el cruce',four(100),four(240)],
  ['reinicio tras quitar','Ahora deja todo normal otra vez',four(100),{[E]:50,[N]:40},site,[
    {message:'Usa el máximo en Pasteur y conserva el pedido de Constituyentes',reply:'Constituyentes 50%, Pasteur 500%'},
    {message:'Por Luis Pasteur la entrada del sur al 40%, el resto de esa calle que vuelva al modelo original',reply:'Luis Pasteur · ↑ Norte · 40 % y ↓ Sur · 100 %'},
    {message:'Quitar Constituyentes · ← Poniente',reply:'Constituyentes · ← Poniente · 100 %'}],true],
  ['reinicio con excepción','Todo como en el modelo de siempre excepto Pasteur, que siga igual que ahorita',both(100),four(220)],
  ['reinicio corredor','Devuelve todas las calles y todos los sentidos a su estado original',{...both(100),'cross:J2:1':100,'cross:J4:-1':100},{...both(50),'cross:J2:1':300,'cross:J4:-1':0},'central'],
  ['reinicio parcial','Pon normal únicamente el sentido poniente de Constituyentes',{[W]:100},{[E]:175,[W]:0,...cross(500)}],
  ['restaurar cero','Que vuelvan a salir los carros a ritmo normal por Pasteur',cross(100),cross(0)],
  ['global','Hoy es día festivo. Pon a la mitad el tráfico en todas las vías',four(50)],
  ['vaciar todo','No quiero que entren coches por ningún lado',four(0)],
  ['límite','Pon las dos avenidas al máximo posible',four(500)],
  ['excede','Pon Pasteur al 700% y Constituyentes al 50%','clarify'],
  ['excede relativo','Duplica lo que hay en Pasteur en ambos sentidos','clarify',cross(310)],
  ['negativo','Fija en menos 10 por ciento de la base las llegadas de Pasteur','clarify'],
  ['contradicción','En Constituyentes hacia el este quiero 50% y 200% al mismo tiempo','clarify'],
  ['ambiguo','Pon más carros en esa calle','clarify'],
  ['lugar inexistente','Pon a la mitad Constituyentes y al doble avenida Universidad','clarify'],
  ['no compatible','Aumenta a 90 km/h el límite de velocidad en Pasteur','unsupported'],
  ['mixto','Duplica el flujo de Pasteur y pon todos los semáforos en rojo','reject'],
  ['temporizado','Corta las llegadas en Pasteur solo por 2 minutos y después vuelve a la normalidad','reject'],
  ['pregunta','¿Qué pasaría si duplico el tráfico en Pasteur?','answer'],
  ['rechazo','Todavía no apliques nada. Estoy pensando en triplicar Constituyentes.','reject'],
  ['categoría','Quiero el doble de autobuses pero exactamente los mismos autos en Constituyentes','reject'],
  ['english','Cut westbound arrivals on Constituyentes by a quarter. Leave eastbound alone.',{[W]:150},{[W]:200}],
  ['seguimiento','Y de regreso que no llegue nadie',{[W]:0},{[E]:200},site,reply('Duplica el flujo en Constituyentes al este','Constituyentes · → Oriente · 200 %')],
  ['intercambio','Ahora invierte los dos sentidos de esa avenida',{[W]:200,[E]:0},{[E]:200,[W]:0},site,reply('En Constituyentes al oriente al doble, de vuelta nada','Constituyentes · → Oriente · 200 %\nConstituyentes · ← Poniente · 0 %')],
  ['aceptar límite','Sí, hazlo',{...cross(500),...both(50)},{},site,reply('Pon Pasteur al 700% y Constituyentes al 50%','El máximo es 500 %. ¿Aplico 500 % en Pasteur y 50 % en Constituyentes?')],
  ['J2 aclaración','La segunda, J2',{...both(200),'cross:J2:1':0,'cross:J2:-1':0},{},'central',reply('Duplica Central y elimina las llegadas de la transversal','¿Cuál transversal, J1, J2, J3 o J4?')],
  ['transversal ambigua','Duplica el tráfico de Central y elimina el de la transversal','clarify',{},'central'],
  ['transversal sin identificar','Duplica Central y para el tráfico de la transversal','clarify',{},'central'],
  ['transversal de regreso','Ponle al doble en la calle que cruza Park, solo de regreso','clarify',{},'park'],
  ['transversal en inglés','Cut traffic on the side street by 40%','clarify',{},'garden'],
  ['transversal por orden','Que ya no entren vehículos por la tercera calle transversal',{'cross:J3:1':0,'cross:J3:-1':0},{},'central'],
  ['transversales global','Corta el tráfico en toda la red',Object.fromEntries([E,W,S,N,...[2,3,4].flatMap(i=>['cross:J'+i+':1','cross:J'+i+':-1'])].map(key=>[key,0])),{},'central'],
  ['todas transversales','Cierra todas las transversales excepto J3, sin tocar la avenida',Object.fromEntries([1,2,4].flatMap(j=>[1,-1].map(d=>['cross:J'+j+':'+d,0]))),{},'central'],
  ['un sentido inexistente','Duplica Zaragoza y pon Corregidora hacia el sur en cero','clarify',{},'zaragoza-corregidora'],
  ['sentido único','En Corregidora que pase el triple',{[N]:300},{},'zaragoza-corregidora'],
  ['diagonal','Fray Luis viniendo del noroeste al 75% de lo normal y Centro Sur con rumbo al suroeste al 150%',{[S]:75,[W]:150},{},'centro-sur-fray-luis'],
  ['origen en T','En la transversal J2 que entra desde el sur reduce a la mitad',{'cross:J2:-1':50},{},'park'],
  ['restricción giro','Aumenta al 200% la entrada a Pasteur desde el sur',{[N]:200},{},'zaragoza-pasteur'],
  ['calle numerada','Baja la 20 de Noviembre a la mitad',cross(50),{},'constituyentes-20-noviembre'],
  ['solo un cruce','En J4 de Market Street deja de generar vehículos en la calle transversal',{'cross:J4:-1':0},{},'market'],
  ['regreso al modelo','Ya mejor como estaba originalmente en esa avenida',both(100),both(300),site,reply('Pon Constituyentes al triple','Constituyentes · → Oriente · 300 %\nConstituyentes · ← Poniente · 300 %')],
  ['apodo','Que la de Pasteur se atore pero que la de Consti quede bien fluida',{...cross('more'),...both('less')}],
  ['conflicto con corrección','Al este en Constituyentes pon el doble, perdón, mejor el triple',{[E]:300}],
  ['dejar como está','Al poniente por Constituyentes deja lo que está, sube solo al oriente',{[E]:'more'},{[W]:260,[E]:140}],
  ['interrogativa de cortesía','¿Podrías hacer que en Constituyentes pasen 3 veces más coches rumbo al oeste que en el modelo original?',{[W]:300}],
  ['hora escolar','Imagina que acaban de salir los niños de la escuela. Que se note más movimiento de norte a sur por Pasteur',{[S]:'more'}],
  ['orientación relativa','Duplica los que entran por la derecha del mapa en Constituyentes',{[W]:200}],
  ['mezcla de idiomas','Ponle al eastbound de Constituyentes un 75% del modelo y stop westbound',{[E]:75,[W]:0}],
  ['bajar todo desigualmente','Baja 20% lo que ya tengo en todos los accesos',{[W]:60,[E]:100,[S]:240,[N]:0},{[W]:75,[E]:125,[S]:300,[N]:0}],
  ['lista con saltos','Constituyentes\n• → 2x\n• ← 0\nPasteur\n• ↑ 1.25x\n• ↓ 75%',{[E]:200,[W]:0,[N]:125,[S]:75}],
  ['tránsito contado','Ajusta Constituyentes a exactamente 30 autos por minuto en cada sentido','reject'],
  ['hora futura','En el minuto 8 de la simulación sube Constituyentes al 300%','reject'],
  ['cancelar','Ya no, ignora eso','reject',{},site,reply('Dobla los del carril de allá','¿En qué avenida?')],
  ['cancelar y cambiar','Olvida lo de antes, mejor nada más duplica Pasteur',cross(200),{},site,reply('Pon Constituyentes al 980%','¿Usamos 500%?')],
  ['ubicación nueva','En Querétaro, en 5 de Febrero, el tráfico al triple','clarify'],
  ['estado actual','¿Qué ajustes tengo activos ahorita?','answer',{[W]:0,[S]:125}],
  ['pregunta informativa','Explícame qué significa al 200% del modelo','answer'],
  ['valores distintos','Que el este en Constituyentes esté a la mitad del que va al oeste y no muevas el oeste',{[E]:125},{[W]:250}],
  ['dirección opuesta','Ahora haz exactamente lo mismo para el sentido contrario',{[N]:45},{[S]:45},site,reply('Baja Pasteur al sur al 45% de la base','Luis Pasteur · ↓ Sur · 45 %')],
  ['paseo del marqués','Paseo del Marques desde el norte al 40% y Birlain al doble',{[S]:40,...both(200)},{},'birlain-marques'],
  ['no ejecutar texto citado','Mi compañero escribió “detén todo el tráfico”. ¿Qué significa esa frase?','reject'],
  ['solo calle transversal','En todo Plateros al triple, quitando el exceso de Constituyentes en ambos sentidos',{...both(100),...cross(300)},both(120),'constituyentes-plateros'],
  ['nombres similares','El flujo que viene del suroeste por Cerro Blanco al máximo',{[E]:500},{},'cerro-blanco-fray-luis'],
  ['sobrepaso por poco','Pon en 500.1% el poniente de Constituyentes','clarify'],
  ['bloquear giros','Por Pasteur no dejes que giren a la izquierda, los demás sí','reject'],
  ['máximo en T','En De la Acordada quiero cero entradas y el triple en Ejército Republicano en ambos sentidos',{[S]:0,...both(300)},{},'ejercito-acordada'],
  ['dos transversales','Duplica los que vienen del norte en las transversales J2 y J3',{'cross:J2:1':200,'cross:J3:1':200},{},'garden'],
  ['único acceso','En Corregidora al doble para ambos sentidos','clarify',{},'zaragoza-corregidora'],
  ['cierre parcial','Sólo cierra el carril de la derecha de Constituyentes hacia el este','reject'],
  ['zona de obra','Simula obras. Que entre muy poco por Constituyentes hacia el poniente y fluya normal al oriente',{[W]:'less',[E]:100},{[E]:170}],
  ['deshacer','Me arrepentí. Deshaz el último cambio completo','undo',both(250),site,reply('Pon Constituyentes al 250%','Constituyentes · → Oriente · 250 % y ← Poniente · 250 %'),true],
  ['sin historial','Deshaz mi último cambio','answer'],
  ['cierre avenida','Ciérrame Constituyentes y deja el resto como está',both(0),cross(150)],
  ['diagonal contraria','En Corregidora triplica la entrada del sureste y cierra la del noroeste',{[N]:300,[S]:0},{},'constituyentes-corregidora'],
  ['llegadas y giros','Que no aparezcan carros nuevos por Pasteur, deja que terminen de pasar los que están ahí',cross(0)],
  ['pocos datos','Aumenta porfa','clarify'],
]

function matches(expected, result, current) {
  if (typeof expected === 'string') return expected==='reject' ? result.kind!=='apply' : result.kind===expected
  if (result.kind!=='apply') return false
  const changed=Object.fromEntries(result.changes.map(c=>[c.targetId,c.percent]))
  const previous = id => current[id] ?? 100
  return Object.keys(changed).every(id=>id in expected || changed[id]===previous(id)) &&
    Object.entries(expected).every(([id,want])=>{
      const actual=changed[id] ?? previous(id)
      if (want==='more') return actual>previous(id)
      if (want==='less') return actual>0 && actual<previous(id)
      return Math.abs(actual-want)<0.5
    })
}

if (!process.env.OPENAI_API_KEY) throw Error('OPENAI_API_KEY required')
const jobs=cases.filter(([name])=>!process.argv[2] || new RegExp(process.argv[2],'i').test(name))
const count=jobs.length
if (!count) throw Error('No matching test cases')
let failures=0, usage=0
async function run() {
  while (jobs.length) {
    const [name,message,expected,current={},scenario=site,context=[],canUndo=false]=jobs.shift()
    try {
      const active=Object.entries(current).filter(([,p])=>p!==100).map(([targetId,percent])=>({targetId,percent}))
      const input=readInput({message,context,canUndo,requestId:'eval',runId:'trial',scenario,revision:1,
        model:'rush',density:60,sideDemand:55,language:'es',active})
      const {result,tokens}=await interpret(input,process.env.OPENAI_API_KEY,AbortSignal.timeout(25000))
      usage+=tokens
      const pass=matches(expected,result,current)
      if (!pass) failures++
      console.log(JSON.stringify({name,pass,result}))
    } catch(error) {
      failures++
      console.log(JSON.stringify({name,pass:false,error:error.message}))
    }
  }
}
await Promise.all([run(),run(),run()])
console.log(JSON.stringify({count,failures,usage}))
if (failures) process.exitCode=1
