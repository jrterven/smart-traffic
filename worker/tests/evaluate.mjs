// Opt-in, paid calls. Only synthetic scenarios are sent to the provider.
import {readInput,interpret} from '../src/interpret.ts'
const cases = [
  ['Que lleguen el doble de coches al oriente por Constituyentes y ninguno de regreso',{'avenue:1':200,'avenue:-1':0}],
  ['En constituyntes manda un 25% más de lo que llega desde el poniente',{'avenue:1':250}],
  ['Mejor deja al de regreso como estaba en el modelo',{'avenue:-1':100},[
    {message:'En Constituyentes duplica rumbo al este y para la vuelta',reply:'Constituyentes E 200%, W 0%'}]],
  ['Llena Pasteur y duplica la otra por el lado del parque', 'clarify'],
  ['Pon Pasteur al 700% y Constituyentes al 50%', 'clarify'],
  ['Carga toda Pasteur al triple salvo rumbo al sur, ahí solo la mitad del modelo base',{'cross:J1:1':50,'cross:J1:-1':300}],
  ['Que Constituyentes parezca salida de estadio al oriente', 'increase'],
]
if (!process.env.OPENAI_API_KEY) throw Error('OPENAI_API_KEY required')
for (const effort of ['low','medium']) {
  for (const [i,[message,expected,context=[]]] of cases.entries()) {
    const start = Date.now()
    const input = readInput({message,context,requestId:'eval',runId:'test',revision:1,scenario:'constituyentes-pasteur',
      model:'rush',density:60,sideDemand:55,language:'es',active:i===0 ? [] : [{targetId:'avenue:1',percent:200},{targetId:'avenue:-1',percent:0}]})
    try {
      const {result,tokens} = await interpret(input,process.env.OPENAI_API_KEY,AbortSignal.timeout(25000),effort)
      const values = Object.fromEntries(result.changes.map(c=>[c.targetId,c.percent]))
      const pass = expected === 'increase' ? values['avenue:1'] > 200 && result.changes.length === 1 :
        typeof expected === 'string' ? expected === result.kind :
        Object.keys(expected).length === result.changes.length && Object.entries(expected).every(([k,v])=>values[k]===v)
      console.log({effort,i,pass,tokens,ms:Date.now()-start,...(!pass && {result:JSON.stringify(result)})})
    } catch (e) { console.log({effort,i,error:e.message}) }
  }
}
