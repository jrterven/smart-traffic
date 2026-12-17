import { CarFront, Cctv, ChartColumn, MapPin, Play, Timer } from 'lucide'
import { spanish, t } from './locale.ts'

// The tour uses the first paragraph of each entry. The guide adds an example
// or a detail for readers looking up a particular control.
const text = (en: string, es: string) => spanish ? es : en

export const topics = [
  {
    title: text('Map and controls', 'Mapa y controles'), icon: MapPin,
    steps: [
      {
        target: '#scenario',
        title: text('Choose an intersection', 'Elige un cruce'),
        intro: text('Open this list to choose one of ten Querétaro intersections or a corridor with four junctions. Try Cerro Blanco × Fray Luis de León in Centro Sur.',
          'Abre la lista para elegir uno de los diez cruces de Querétaro o un corredor con cuatro cruces. Para empezar, prueba Cerro Blanco × Fray Luis de León en Centro Sur.'),
        detail: text('Drag to pan and use the wheel or pinch to zoom. Select a junction to see its phase and queues. At city sites, Aerial photo shows the source image. Use Map layers to highlight queues and show junction IDs. The traffic is simulated.',
          'Arrastra el mapa y usa la rueda o dos dedos para acercarte. Selecciona un cruce para ver su fase y sus filas. En Querétaro, Foto aérea muestra la imagen de referencia. En Capas del mapa puedes resaltar filas y mostrar los identificadores de los cruces. El tráfico es simulado.'),
      },
      {
        target: '#toggle',
        title: text('Find the controls', 'Encuentra los controles'),
        intro: text('This button opens or hides the settings panel. On a phone or with cameras open, the panel slides over the map. Close it to return to the intersection.',
          'Este botón muestra u oculta los controles. En el celular o con las cámaras abiertas, el panel aparece sobre el mapa. Ciérralo para volver al cruce.'),
        detail: text('Choose settings before starting. Pausing keeps them locked. Stop saves your progress and unlocks the controls. Reset restores the defaults for the current location. Time of day changes the lighting without changing traffic.',
          'Configura la prueba antes de iniciar. La pausa mantiene los ajustes bloqueados. Detener guarda el avance y permite editar. Restablecer recupera los valores iniciales del lugar. Iluminación cambia la luz sin alterar el tráfico.'),
      },
    ],
  },
  {
    title: text('Traffic, seed and vehicles', 'Tráfico, semilla y vehículos'), icon: CarFront,
    steps: [
      {
        target: '#model',
        title: text('Choose how vehicles arrive', 'Elige cómo llegan los vehículos'),
        intro: text('Mixed urban varies the gaps between vehicles. Uniform spaces them evenly. Poisson allows random gaps and short bursts.',
          'Urbano mixto varía la separación entre vehículos. Uniforme los envía a intervalos regulares. Poisson permite intervalos aleatorios y ráfagas.'),
        detail: text('Platoons sends waves every minute. Rush hour varies avenue demand over five minutes. Event traffic triples side street demand from second 30 to 90 every three minutes.',
          'Grupos de vehículos genera oleadas cada minuto. Hora pico varía la demanda de la avenida en ciclos de cinco minutos. Salida de evento triplica la demanda transversal del segundo 30 al 90 cada tres minutos.'),
      },
      {
        target: '.trial-inputs',
        title: text('Make a repeatable trial', 'Prepara una prueba repetible'),
        intro: text('Try seed 42 and a duration of 300 seconds. Keep the same seed and traffic settings when comparing signals. Tap the die for a new seed.',
          'Prueba la semilla 42 y una duración de 300 segundos. Conserva la semilla y los ajustes de tráfico al comparar semáforos. El dado genera otra semilla.'),
        detail: text('Choose ∞ to stop manually. Compare becomes available after you stop and uses the actual elapsed time. The simulation warms up for 48 seconds before counting, so the map may already have traffic at zero.',
          'Elige ∞ para terminar manualmente. Al detener la prueba, Comparar usa el tiempo transcurrido. El simulador genera 48 segundos de tráfico antes de contar, por eso ya puede haber vehículos al inicio.'),
      },
      {
        target: '[data-slider=density]',
        title: text('Set traffic density', 'Ajusta la densidad'),
        intro: text('Start at 20% to see gaps in traffic, then try 60% to test longer queues. The percentage controls how often vehicles try to enter.',
          'Empieza con 20 % para observar huecos en el tráfico y prueba después 60 % para ver filas más largas. El porcentaje regula con qué frecuencia intentan entrar vehículos.'),
        detail: text('At 100%, the base rate is 1,150 arrivals per hour per avenue lane. The traffic model and side street demand adjust that rate. A full lane can block arrivals.',
          'Al 100 %, la tasa base es de 1,150 llegadas por hora por carril de la avenida. El modelo y la demanda transversal ajustan esa tasa. Si un carril se llena, puede bloquear entradas.'),
      },
      {
        target: '.vehicle-options',
        title: text('Configure the fleet', 'Configura los vehículos'),
        intro: text('Use Vehicle settings to adjust speed, following time, turns, heavy vehicles and side street demand. Use 3D fleet to inspect the models.',
          'En Configurar vehículos ajusta la velocidad, separación, vueltas, proporción de vehículos pesados y demanda transversal. En Flota 3D puedes examinar los modelos.'),
        detail: text('Select a vehicle on the map to inspect it. Paint previews only affect the viewer. With the same traffic seed, change one setting at a time to isolate its effect.',
          'Selecciona un vehículo en el mapa para verlo en detalle. Las muestras de pintura solo cambian el visor. Conserva la semilla y cambia una variable por prueba para aislar su efecto.'),
      },
    ],
  },
  {
    title: text('Controllers and signal phases', 'Algoritmos y fases del semáforo'), icon: Timer,
    steps: [
      {
        target: '.policy-selector',
        title: text('Choose a signal controller', 'Elige un algoritmo'),
        intro: text('Fixed time follows a schedule. Camera counts can shorten green when nobody is approaching on green and a vehicle is stopped at red. Select it and open Help for the full rule.',
          'Tiempos fijos sigue el plan. Por cámaras puede acortar el verde si los accesos en verde están vacíos y hay alguien detenido en rojo. Al elegirlo aparece su propia Ayuda.'),
        detail: text('Vehicle actuated uses detectors within 45 m. Wait priority weighs accumulated delay. Green wave coordinates test corridors. Custom controller runs the queue example or your function registered through the Controller API.',
          'Por demanda usa detectores a 45 m. Prioridad por espera considera el tiempo acumulado. Onda verde coordina los corredores. Control personalizado usa el ejemplo por filas o tu función registrada con la API de control.'),
      },
      {
        target: '#signal-plan', city: true,
        title: text('Review phases and turns', 'Revisa las fases y las vueltas'),
        intro: text('Open Phases for the order, directions and protected turns. Each transition includes yellow and at least one second of all red until the junction clears.',
          'Abre Fases para consultar el orden, los sentidos y las vueltas protegidas. Cada cambio incluye amarillo y al menos un segundo en rojo para todos, hasta liberar el cruce.'),
        detail: text('Fixed time, Camera counts and Vehicle actuated let you reorder phases and set 5 to 180 seconds per phase. Flashing green lasts 2 s by default. Choose 0 to 5 s in Signal control. Fixed time includes the flashes in each green. Other controllers start flashing when they request a change.',
          'Con Tiempos fijos, Por cámaras y Por demanda puedes reordenar fases y asignar de 5 a 180 segundos a cada una. El verde parpadeante dura 2 s por defecto. Ajusta de 0 a 5 s en el control de semáforos. Tiempos fijos incluye el parpadeo en el verde. Los demás algoritmos lo inician al solicitar el cambio.'),
      },
    ],
  },
  {
    title: text('Playback and live metrics', 'Reproducción e indicadores'), icon: Play,
    steps: [
      {
        target: '.playback',
        title: text('Run the simulation', 'Inicia la simulación'),
        intro: text('Press Start to run, pause to inspect, or step one second at a time. Use 5× or 20× to watch a longer trial. Stop saves the elapsed interval.',
          'Pulsa Inicio para arrancar. Puedes pausar, avanzar un segundo a la vez o acelerar a 5× o 20×. Detener guarda el intervalo transcurrido.'),
        detail: text('Playback speed changes how quickly you watch the same simulation. When the timer expires, Results opens automatically. Restart prepares another run with the current settings.',
          'La velocidad de reproducción cambia el ritmo al que ves la misma simulación. Al agotarse el tiempo se abre Resultados. Reiniciar prepara otra prueba con los ajustes actuales.'),
      },
      {
        target: '#stats',
        title: text('Read the live counts', 'Interpreta los indicadores'),
        intro: text('Vehicles counts traffic on the map now. Road totals count vehicles that have crossed the stop line since the start. After closing help, tap the panel for details.',
          'Vehículos muestra cuántos hay ahora en el mapa. Los totales por vialidad cuentan los que pasaron la línea de alto. Al cerrar la ayuda, toca el panel para ver detalles.'),
        detail: text('Speed and wait are averages over active vehicles. Turns count on the incoming road. One vehicle may pass several signals, but counts once in the unique total.',
          'La velocidad y la espera son promedios de los vehículos activos. Una vuelta cuenta en la calle de entrada. El mismo vehículo puede cruzar varios semáforos y contar una sola vez en el total de únicos.'),
      },
    ],
  },
  {
    title: text('Cameras and detection boxes', 'Cámaras y detecciones'), icon: Cctv,
    steps: [
      {
        target: '#cameras',
        title: text('Look through a signal camera', 'Mira desde el semáforo'),
        intro: text('Open Cameras or tap a signal to see its view. The grid shows all approaches at once. The map and cameras share the simulation clock.',
          'Abre Cámaras o toca un semáforo para ver su toma. El mosaico muestra todos los accesos a la vez. El mapa y las cámaras comparten el reloj de la simulación.'),
        detail: text('Choose a direction to focus a feed. On a corridor, pick the junction in the camera header. Pause and step one second to follow the same vehicle on the map and in the feed.',
          'Elige un sentido para ampliar la toma. En un corredor, selecciona el cruce en el encabezado de las cámaras. Pausa y avanza un segundo para seguir el mismo vehículo en el mapa y en la cámara.'),
      },
      {
        target: '#detections',
        title: text('See who is waiting', 'Observa quién está esperando'),
        intro: t('Turn on Detections to outline and count visible vehicles approaching or waiting at each signal. Crossing and departing traffic is excluded.'),
        detail: text('These are simulated detections. A bus can hide a car behind it. A count can drop when a vehicle crosses the line. Hiding the overlays leaves the Camera counts controller active.',
          'Las detecciones son simuladas. Un autobús puede ocultar un auto. El conteo puede bajar al cruzar la línea de alto. Ocultar los recuadros no desactiva el algoritmo Por cámaras.'),
      },
    ],
  },
  {
    title: text('Compare and export results', 'Comparar y exportar resultados'), icon: ChartColumn,
    steps: [
      {
        target: '#compare',
        title: text('Compare signal controllers', 'Compara los algoritmos'),
        intro: text('Compare runs all available controllers with identical arrivals. Try Cerro Blanco, Mixed urban, seed 42, 20% density and 300 s. You can compare without starting playback.',
          'Comparar prueba los algoritmos con las mismas llegadas. Prueba Cerro Blanco, Urbano mixto, semilla 42, densidad 20 % y 300 s. Puedes comparar sin pulsar Inicio.'),
        detail: text('Δ is the difference in unique vehicles versus fixed time for the same plan. A positive number means more passed. Choose a different reference to compare plans. Check blocked arrivals and stopped vehicle-seconds too. Repeat with other seeds.',
          'Δ indica la diferencia de vehículos únicos frente a tiempos fijos del mismo plan. Un valor positivo significa que pasaron más. Puedes elegir otra referencia. Revisa también las entradas bloqueadas y la detención en vehículos-segundo. Repite con otras semillas.'),
      },
      {
        target: '#results',
        title: text('Replay or export a trial', 'Repite o exporta una prueba'),
        intro: text('Open Results to revisit trials. Select a row to see street totals, movements and settings. Use settings prepares a new trial. Export CSV downloads the comparison.',
          'Abre Resultados para consultar el historial. Selecciona una fila para ver conteos por vialidad, movimientos y ajustes. Usar ajustes prepara otra prueba. Exportar CSV descarga la comparación.'),
        detail: text('The browser keeps up to 50 summaries locally. Replay link restores a built-in trial. Export Time series before resetting or reloading to keep the second-by-second data from the current playback.',
          'El navegador conserva hasta 50 resúmenes locales. Enlace para repetir recupera una prueba integrada. Descarga Serie temporal antes de reiniciar o recargar para conservar los datos segundo a segundo de la reproducción actual.'),
      },
    ],
  },
]
