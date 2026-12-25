# Simulación guiada por chat

En **Controles**, selecciona el modelo y la semilla. Abre **Chat** en la misma columna. En un teléfono o en las cámaras también puedes usar el botón de conversación sobre el mapa. El código de acceso habilita el chat y el dictado durante una hora. Para enviar, pulsa la flecha o presiona Enter. Mayús + Enter agrega un renglón.

## Orientación del mapa

La aguja roja de la brújula señala el norte. La cabecera del chat también muestra hacia dónde apunta el norte cuando el panel tapa el mapa. Los cruces de Querétaro mantienen el norte arriba. Los corredores de prueba pueden girar para aprovechar el espacio, incluso al abrir las cámaras.

Las indicaciones «arriba», «abajo», «izquierda» y «derecha» se interpretan según la vista al enviar la orden. Si la brújula marca **N →**, «hacia la derecha» significa hacia el norte y «desde la derecha» significa desde el norte. Los puntos cardinales conservan su significado. Si giras la pantalla, las flechas de los ajustes se actualizan y el tráfico sigue en el mismo sentido geográfico.

## Dictado en vivo

Pulsa el micrófono y permite su uso en el navegador. Cuando veas **Escuchando**, dicta en el idioma de la interfaz. El texto aparece al final del borrador y puede corregirse mientras hablas. **Pausar** libera el micrófono. **Reanudar** abre otra conexión y continúa el mismo mensaje.

Pulsa el cuadrado **Detener dictado** para revisar o editar el texto. Si prefieres enviarlo de inmediato, pulsa la flecha durante el dictado. El chat espera la transcripción final antes de interpretar la orden. Si la conexión se interrumpe, revisa el borrador. Minimizar el chat u ocultar la pestaña detiene el micrófono. Cada dictado admite dos minutos de voz y el mensaje completo admite 1,200 caracteres.

Usa HTTPS o localhost con un navegador compatible con AudioWorklet. El navegador solicita al Worker un [token de un solo uso](https://elevenlabs.io/docs/api-reference/tokens/create) y transmite el audio mono de 16 kHz por una conexión directa a [ElevenLabs Scribe V2 Realtime](https://elevenlabs.io/docs/api-reference/speech-to-text/v-1-speech-to-text-realtime). Para ayudar a reconocer nombres y cantidades, el primer fragmento incluye el tema y el nombre de la avenida principal del escenario. El simulador no guarda audio en la biblioteca ni lo envía al Worker o a OpenAI. Puedes seguir escribiendo si no das permiso al micrófono.

## Prueba con Hora pico

1. En Constituyentes × Luis Pasteur, inicia la simulación y escribe «Duplica las llegadas al oriente por Constituyentes y corta las de regreso».
2. Verifica **Oriente 200 %** y **Poniente 0 %**. El porcentaje multiplica la tasa del modelo en cada instante. El 0 % detiene las nuevas llegadas de ese origen. Siguen circulando los coches existentes y los que giran desde otra vía.
3. Pide «Aumenta otro 25 % lo que ya llega al oriente». Pasa del 200 al 250 %. Pulsa la × del poniente para recuperar el 100 % únicamente en ese sentido.
4. Desacopla el chat con la flecha diagonal. Arrástralo por la barra superior y redimensiónalo por los bordes o las esquinas. Puedes minimizarlo y regresar desde el botón con la cantidad de ajustes.
5. Detén la prueba. En **Resultados → Guardar secuencia** dale un nombre. En **Mis secuencias** puedes buscarla, renombrarla, exportarla como JSON, importarla, repetirla o comparar los controladores. La comparación conserva las llegadas solicitadas. Las entradas admitidas, las colas y los tiempos de espera pueden cambiar.

Puedes consultar los ajustes o hacer preguntas hipotéticas sin modificar la prueba. Para recuperar los porcentajes anteriores a la última instrucción completa o al uso de la ×, pide «Deshaz mi último cambio». Cada acción deshecha queda registrada en la secuencia cuando se aplica.

Si una orden combina destinos, el simulador valida todos antes de cambiar la demanda. Ante una duda, el chat pide una aclaración. El modelo puede elegir la intensidad entre 0 y 500 % si no indicas una cantidad. Revisa siempre los sentidos y porcentajes mostrados. Cinco veces la demanda puede saturar los accesos. Una tasa base de cero seguirá en cero aunque la multipliques por cinco.

## Qué se conserva

El simulador avanza 20 pasos por segundo. Una orden en marcha se aplica antes de generar las llegadas del siguiente paso. En pausa se muestra como pendiente. Al detener la prueba antes de avanzar, el resultado excluye los cambios pendientes. Reiniciar o cambiar de modelo mantiene los porcentajes para los 48 segundos de preparación de la siguiente prueba. Cambiar de escenario, restablecer valores o recargar la pestaña vacía los ajustes.

La biblioteca usa IndexedDB en este navegador y origen. Es independiente de los últimos 50 resultados. Exporta un respaldo antes de borrar datos del navegador, cambiar de equipo o cerrar una sesión privada. Al importar, revisa el nombre y pulsa **Guardar**. Si ya existe, se sugiere una copia. **Continuar en vivo** durante una reproducción descarta los eventos futuros de la ejecución actual. Puedes guardar la variante con otro nombre.

Un archivo v1 contiene versiones de formato y motor, nombre, escenario, ajustes con semilla, controlador y nombre de controlador personalizado, pasos de preparación y duración, frecuencia, porcentajes iniciales y eventos. Cada evento lleva paso, orden y valores absolutos por sentido. El límite de importación es 1 MiB y 24 horas simuladas. El archivo excluye conversación, credenciales y código. Para repetir un controlador personalizado necesitas registrar la misma función y nombre. Si falta, puedes usar tiempo fijo como referencia.

## Configuración y operación

El sitio estático usa un Worker independiente. En desarrollo, `npm run dev` en localhost o 127.0.0.1, puerto 5173, apunta al Worker de pruebas. La compilación de producción apunta al de producción y acepta el origen de GitHub Pages. Ajusta los orígenes exactos en [cloudflare.config.ts](../worker/cloudflare.config.ts) al cambiar el alojamiento.

Para trabajar con otro servicio, configura `VITE_CHAT_API` con su URL sin barra final antes de compilar. Usa `off` para desactivar las consultas y mantener disponible la biblioteca. Para GitHub Actions se puede configurar la variable de repositorio `SMART_TRAFFIC_CHAT_API`. El navegador solo necesita una URL pública. Nunca guardes credenciales en variables VITE ni en archivos distribuidos.

En el directorio `worker` usa Node 24 actualizado y ejecuta estas comprobaciones.

```sh
npm ci
npm run check
npm test
npm run build
```

Las pruebas automáticas simulan al proveedor. `node tests/evaluate.mjs` realiza consultas de pago con casos sintéticos si existe `OPENAI_API_KEY` en el entorno. Compara razonamiento bajo y medio por sentido, cantidad, aclaraciones, latencia y tokens. El servicio utiliza razonamiento medio. En el mismo directorio, `node tests/prompts.mjs` evalúa el modelo real con una colección más amplia de instrucciones y termina con error si una respuesta se desvía del resultado esperado. Puedes pasar una expresión regular para seleccionar casos, por ejemplo `node tests/prompts.mjs "diagonal|pregunta"`. Estas pruebas también consumen la API.

Para desarrollo aislado crea un archivo ignorado `worker/.dev.vars` con credenciales de prueba, ejecuta `npm run dev` en ese directorio y apunta el cliente a la URL local anunciada por el servicio. Para publicar usa la cuenta correcta en `npx cf auth whoami`, después `npx cf deploy --mode staging --dry-run` y `npx cf deploy --mode staging`. Verifica el acceso y una orden compuesta antes de repetir ambos comandos con `--mode production`. Para el primer despliegue, proporciona `--secrets-file` con la ruta de un archivo JSON privado fuera del proyecto. Elimina esa copia temporal al terminar.

Guarda por separado los [secretos del Worker](https://developers.cloudflare.com/workers/configuration/secrets/) para pruebas y producción.

- `ACCESS_CODE` es el código aleatorio compartido solo con usuarios autorizados.
- `SESSION_SECRET` es un secreto aleatorio de al menos 32 bytes para firmar sesiones.
- `OPENAI_API_KEY` es la clave del proyecto de OpenAI. Limita su presupuesto y permisos desde el proveedor.
- `ELEVEN_LABS_API_KEY` permite emitir tokens para `realtime_scribe`. Si no está configurada, el chat de texto sigue disponible. El inicio y la reanudación cuentan para el límite independiente de 12 tokens por sesión y 50 en conjunto por minuto y ubicación. El dictado consume la cuota de la cuenta de ElevenLabs.

Para revocar las sesiones cambia el código o el secreto de firma en la configuración del Worker y despliega la revisión. Si debes suspender el servicio, retira la clave del Worker o deshabilita el endpoint en el sitio y recompila. La reproducción local sigue funcionando. Para volver a la versión anterior, usa el historial de despliegues del Worker y verifica de nuevo los secretos y el origen.

El servicio permite 6 intentos de acceso por IP, 12 mensajes por sesión y 50 consultas en conjunto por minuto y ubicación. Los [límites de Cloudflare](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) son aproximados. Cada mensaje admite 1,200 caracteres, hasta tres intercambios recientes y un cuerpo de 24 KiB. El servicio espera hasta 25 segundos y limita la salida a 1,600 tokens.

El Worker envía a OpenAI el texto, el contexto reciente y las vías disponibles con sus porcentajes y parámetros de demanda. Las [llamadas de función](https://developers.openai.com/api/docs/guides/function-calling) se restringen a una propuesta estructurada. El motor decide cuándo aplicarla. El servicio usa `store: false`. Consulta los [controles de datos de OpenAI](https://developers.openai.com/api/docs/guides/your-data) para las condiciones de retención. Los registros de aplicación solo incluyen tipo de resultado, duración, estado de error y tokens. Las sesiones firmadas quedan en memoria de la pestaña.
