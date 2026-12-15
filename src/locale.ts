// English is the source language. The locale travels with the shared scenario URL.
export const spanish = new URLSearchParams(location.search).get('lang') === 'es'
const messages: Record<string, string> = {
  'Test corridors': 'Corredores de prueba',
  'Simulating': 'Simulando',
  'Paused': 'En pausa',
  'GitHub repository': 'Repositorio en GitHub',
  'Simulator help': 'Ayuda del simulador',
  'Simulator help (?)': 'Ayuda del simulador (?)',
  'Toggle controls': 'Mostrar u ocultar controles',
  'Toggle controls (C)': 'Mostrar u ocultar controles (C)',
  'Interactive traffic map': 'Mapa interactivo del tránsito',
  'Loading simulation…': 'Cargando simulación…',
  'View metrics and export data': 'Ver indicadores y exportar datos',
  'Vehicles': 'Vehículos',
  'Avg. speed': 'Vel. media',
  'Avg. wait': 'Espera media',
  'View aerial photograph and map': 'Ver fotografía aérea y mapa',
  'Aerial photo': 'Foto aérea',
  'Map layers': 'Capas del mapa',
  'Traffic lights': 'Semáforos',
  'Junction IDs': 'Identificar cruces',
  'Highlight queues': 'Resaltar filas',
  'Expand map': 'Ampliar mapa',
  'Expand map (F)': 'Ampliar mapa (F)',
  'Exit expanded view': 'Salir de la vista ampliada',
  'Exit expanded view (F)': 'Salir de la vista ampliada (F)',
  'Close junction': 'Cerrar detalle del cruce',
  'Restart simulation': 'Reiniciar simulación',
  'Restart simulation (R)': 'Reiniciar simulación (R)',
  'Pause simulation': 'Pausar simulación',
  'Play simulation': 'Reanudar simulación',
  'Pause (Space)': 'Pausar (Espacio)',
  'Play (Space)': 'Reanudar (Espacio)',
  'Step one second': 'Avanzar un segundo',
  'Step one second (.)': 'Avanzar un segundo (.)',
  'Simulation speed': 'Velocidad de simulación',
  'Zoom in': 'Acercar',
  'Zoom in (+)': 'Acercar (+)',
  'Zoom out': 'Alejar',
  'Zoom out (-)': 'Alejar (-)',
  'Recenter': 'Centrar',
  'Recenter (0)': 'Centrar (0)',
  'Close controls': 'Cerrar controles',
  'Controls': 'Controles',
  'Reset': 'Restablecer',
  'Restore defaults': 'Restablecer valores iniciales',
  'Traffic': 'Tránsito',
  'Traffic density': 'Densidad de tránsito',
  'Speed limit': 'Límite de velocidad',
  'Vehicle settings': 'Configurar vehículos',
  'Signal control': 'Control de semáforos',
  'Fixed time': 'Tiempos fijos',
  'Preset green times for each street': 'Cada calle tiene un tiempo de verde fijo',
  'Green wave': 'Onda verde',
  'Offset signals for eastbound traffic': 'Coordina los semáforos hacia el este',
  'Vehicle actuated': 'Por demanda',
  'Switch based on approaching vehicles': 'Ajusta las fases según los vehículos que se acercan',
  'Custom controller': 'Control personalizado',
  'Run your own signal policy': 'Prueba tu propio algoritmo',
  'Running the queue example. Edit src/sim/custom.ts or connect a function with the Controller API.':
    'Ejemplo basado en las filas de espera. Edita src/sim/custom.ts o conecta una función con la API de control.',
  'Your registered controller is active.': 'Tu algoritmo está activo.',
  'Avenue green': 'Verde en avenida',
  'Cross street green': 'Verde en calle transversal',
  'Yellow light': 'Luz amarilla',
  'Time of day': 'Iluminación',
  'Day': 'Día',
  'Dusk': 'Ocaso',
  'Night': 'Noche',
  'Controller API': 'API de control',
  'Español': 'English',
  'Restart this scenario in Spanish': 'Reiniciar este escenario en inglés',
  'Close': 'Cerrar',
  'Roads and signals are modeled over an aerial photograph. Lane counts, speeds, traffic demand and timings are simulation settings. They require field verification.':
    'Las calles y los semáforos se modelan sobre una fotografía aérea. Los carriles, las velocidades, la demanda y los tiempos son supuestos de simulación que requieren verificación en campo.',
  'Fleet and route changes apply to new arrivals. Restart to repopulate the entire avenue.':
    'Los cambios se aplican a los vehículos que llegan. Reinicia para aplicarlos desde el principio.',
  'Buses and trucks': 'Autobuses y camiones de carga',
  'Right turns from curb lane': 'Vueltas a la derecha desde el carril exterior',
  'Speed variation': 'Variación de velocidad',
  'Following time': 'Tiempo de separación',
  'Side street demand relative to avenue': 'Demanda transversal respecto a la avenida',
  'Random seed': 'Semilla aleatoria',
  'Restart with settings': 'Reiniciar con ajustes',
  'Done': 'Listo',
  'Using Smart Traffic': 'Cómo usar Smart Traffic',
  'Choose a Querétaro intersection or a test corridor in the top bar. Select a junction to inspect signals and queues. Drag to pan and scroll or pinch to zoom.':
    'Elige un cruce de Querétaro o un corredor de prueba en la barra superior. Selecciona el cruce para ver sus fases y filas. Arrastra para moverte y usa la rueda o dos dedos para acercarte.',
  'Open Aerial photo to see the source image and a Google Maps link. All traffic and signal plans are simulated.':
    'Abre Foto aérea para ver la imagen original y el enlace a Google Maps. El tránsito y los tiempos de los semáforos son simulados.',
  'Choose a signal controller, then restart for a repeatable run. Open the metrics in the map to compare results or download a CSV.':
    'Elige un algoritmo y reinicia para repetir el experimento. Abre los indicadores del mapa para comparar resultados o descargar un CSV.',
  'Play or pause': 'Reanudar o pausar',
  'Space': 'Espacio',
  'Restart scenario': 'Reiniciar escenario',
  'Inspect junction': 'Ver cruce',
  'View the project on GitHub': 'Ver el proyecto en GitHub',
  'Traffic metrics': 'Indicadores de tránsito',
  'Active vehicles': 'Vehículos en la red',
  'Stopped vehicles': 'Vehículos detenidos',
  'Completed trips': 'Viajes terminados',
  'Blocked arrivals': 'Entradas bloqueadas',
  'Total stopped time': 'Tiempo total detenido',
  'Average speed': 'Velocidad media',
  'Average wait': 'Espera media',
  'Speed and accumulated wait are averages over vehicles currently in the network. Stopped vehicles travel below 0.5 m/s.':
    'La velocidad y la espera acumulada se promedian entre los vehículos en la red. Se consideran detenidos los que circulan a menos de 0.5 m/s.',
  'Export CSV': 'Exportar CSV',
  'Unable to load the scenery. Check your connection and reload.': 'No se pudo cargar el mapa. Revisa tu conexión y recarga la página.',
  'Could not load the aerial photograph. Try again.': 'No se pudo cargar la foto aérea. Vuelve a intentarlo.',
  'Simulation restarted': 'Simulación reiniciada',
  'Default settings restored': 'Valores iniciales restablecidos',
  'Controller error. Paused and restored fixed time.': 'Error del algoritmo. La simulación se pausó y volvió a tiempos fijos.',
  'Four signalized intersections': 'Cuatro cruces con semáforos',
  'Six lanes · Four-way intersections': 'Seis carriles · Cruces de cuatro accesos',
  'Four lanes · Two T-junctions': 'Cuatro carriles · Dos cruces en T',
  'Four lanes · One-way side streets': 'Cuatro carriles · Calles de un sentido',
  'Two lanes · Local streets': 'Dos carriles · Calles locales',
  'Avenue': 'Avenida',
  'Cross street': 'Transversal',
  'Junction': 'Cruce',
  'green': 'verde',
  'yellow': 'amarillo',
  'red': 'rojo',
  'All red': 'Todo en rojo',
  'queued': 'en fila',
}

export function t(text: string) {
  return spanish ? messages[text] ?? text : text
}

// Translate only the original markup. Dynamic labels call t() when updated.
export function localizePage() {
  if (!spanish) return
  document.documentElement.lang = 'es-MX'
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const node = walker.currentNode as Text
    const label = node.data.trim()
    if (label && Object.hasOwn(messages, label)) node.data = node.data.replace(label, t(label))
  }
  for (const element of document.querySelectorAll('[title], [aria-label]')) {
    for (const attr of ['title', 'aria-label']) {
      const label = element.getAttribute(attr)
      if (label) element.setAttribute(attr, t(label))
    }
  }
}
