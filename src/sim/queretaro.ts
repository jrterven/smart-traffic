import type { Timings } from './signals.ts'

// Local coordinates in metres from the center of the selected crossing.
// Positive x is grid east, positive y is grid south (UTM zone 14N).
// Centerline samples approximate the principal movements in the flight imagery.
// Lane counts are modeling assumptions, excluding auxiliary and transit lanes.
export type Point = [number, number]
type Road = {
  name: string
  lanes: number
  median: number
  line: Point[]
}
export type Street = 'four-way' | 'north-arm' | 'south-arm' | 'northbound' | 'southbound'
export interface Site {
  district: string
  flight: keyof typeof flights
  center: Point
  bounds: [number, number, number, number] // west, east, north and south distances
  avenue: Road
  cross: Road
  // Optional mast supports by street. Unspecified streets use the modeled
  // median width. These describe a representative installation per approach.
  supports?: { avenue?: 'median' | 'curb', cross?: 'median' | 'curb' }
  layout: Street
  limit: number
  timing?: Pick<Timings, 'avenueGreen' | 'crossGreen' | 'yellow'>
  northEntryOnly?: boolean
}

export const flights = {
  constituyentes: { title: 'Constituyentes Corregidora / Av. Cimatario', credit: 'Luis Sierra',
    date: '2026-02-19', id: '69af5eba39d11e74fe7f38bc' },
  alameda: { title: 'Alameda', credit: 'geografia_en_viz',
    date: '2025-08-31', id: '68b4d7639fa1293b7dab5ded' },
  carretas: { title: 'Carretas', credit: 'geografia_en_viz',
    date: '2025-07-29', id: '68a76bb827e991e401df05d0' },
  sur: { title: 'Centro Sur', credit: 'geografia_en_viz',
    date: '2026-07-30', id: '6ae3cd364a6a202508c0fd6a' },
}

function road(name: string, lanes: number, median: number, ...line: Point[]): Road {
  return { name, lanes, median, line }
}

export const sites = {
  'constituyentes-pasteur': {
    district: 'Alameda Hidalgo', flight: 'constituyentes', layout: 'four-way', limit: 50,
    center: [20.587019,-100.385826], bounds: [75,75,62,62],
    avenue: road('Constituyentes', 4, 5.5, [-99,38],[-40,15],[0,0],[38,-7],[67,-7],[104,-5]),
    cross: road('Luis Pasteur', 3, 1.4, [-37,-100],[-17,-48],[0,0],[17,50],[34,104]),
  },
  'constituyentes-corregidora': {
    district: 'Alameda Hidalgo', flight: 'constituyentes', layout: 'four-way', limit: 50,
    center: [20.585947,-100.388819], bounds: [72,72,60,60],
    avenue: road('Constituyentes', 3, 6.6, [-98,34],[0,0],[102,-36]),
    cross: road('Corregidora', 3, 9.8, [-43,-101],[-22,-50],[0,0],[20,46],[39,100]),
  },
  'constituyentes-20-noviembre': {
    district: 'San Francisquito', flight: 'constituyentes', layout: 'four-way', limit: 50,
    center: [20.58688,-100.37629], bounds: [76,76,60,60],
    avenue: road('Constituyentes', 3, 8.3, [-92,14],[0,0],[109,-16]),
    cross: road('20 de Noviembre', 1, 0, [-4,-96],[-3,-30],[0,0],[7,30],[13,98]),
  },
  'constituyentes-plateros': {
    district: 'Carretas', flight: 'carretas', layout: 'four-way', limit: 50,
    center: [20.58799,-100.36989], bounds: [78,78,64,64],
    avenue: road('Constituyentes', 3, 7, [-101,14],[0,0],[96,-15]),
    cross: road('Plateros', 2, 5, [-14,-85],[-4,-35],[0,0],[-5,34],[-27,86]),
  },
  'zaragoza-corregidora': {
    district: 'Alameda Hidalgo', flight: 'alameda', layout: 'northbound', limit: 40,
    supports: { avenue: 'curb' },
    center: [20.58891,-100.38990], bounds: [29,64,34,56],
    avenue: road('Zaragoza', 3, 6, [-65,22],[0,0],[91,-31]),
    cross: road('Corregidora', 3, 0, [-31,-78],[0,0],[34,85]),
  },
  'zaragoza-pasteur': {
    district: 'Alameda Hidalgo', flight: 'alameda', layout: 'four-way', limit: 40, northEntryOnly: true,
    supports: { avenue: 'curb' },
    center: [20.58996,-100.38686], bounds: [68,52,35,57],
    avenue: road('Zaragoza', 4, 3.3, [-94,34],[0,0],[92,-32]),
    cross: road('Luis Pasteur', 1, 0, [-58,-88],[-22,-36],[0,0],[11,33],[31,89]),
  },
  'ejercito-acordada': {
    district: 'Carretas', flight: 'carretas', layout: 'north-arm', limit: 40,
    center: [20.589219,-100.373519], bounds: [80,80,66,66],
    avenue: road('Ejército Republicano', 2, 0, [-98,-48],[0,0],[100,48]),
    cross: road('De la Acordada', 1, 2.4, [86,-60],[0,0],[-42,30]),
  },
  'cerro-blanco-fray-luis': {
    district: 'Centro Sur', flight: 'sur', layout: 'four-way', limit: 40,
    supports: { avenue: 'curb', cross: 'median' },
    // Apply the field observation to each approach until separate splits are available.
    timing: {avenueGreen: 17, crossGreen: 17, yellow: 3},
    center: [20.574382,-100.369213], bounds: [83,83,68,68],
    avenue: road('Cerro Blanco', 2, 1.2, [-95,80],[-44,37],[0,0],[40,-34],[87,-63]),
    cross: road('Fray Luis de León', 3, 5.2, [-11,-104],[-15,-62],[-8,-26],[0,0],[16,48],[32,99]),
  },
  'birlain-marques': {
    district: 'Centro Sur', flight: 'sur', layout: 'four-way', limit: 40,
    center: [20.573272,-100.363944], bounds: [82,82,67,67],
    avenue: road('Armando Birlain', 2, 3, [-101,29],[0,0],[95,-26]),
    cross: road('Paseo del Marqués', 2, 4, [-27,-94],[-12,-46],[0,0],[20,48],[42,96]),
  },
  'centro-sur-fray-luis': {
    district: 'Centro Sur', flight: 'sur', layout: 'four-way', limit: 50,
    center: [20.56463,-100.364926], bounds: [84,84,70,70],
    avenue: road('Blvd. Centro Sur', 3, 4.2, [-98,64],[-50,33],[0,0],[51,-31],[102,-54]),
    cross: road('Fray Luis de León', 3, 4.7, [-66,-98],[0,0],[62,100]),
  },
} as const satisfies Record<string,Site>

export type SiteId = keyof typeof sites
export const siteIds = Object.keys(sites) as SiteId[]
export const firstSite: SiteId = 'constituyentes-pasteur'

export function satellite(site: Site) {
  return 'https://www.google.com/maps/@?api=1&map_action=map&center=' + site.center.join('%2C') + '&zoom=19&basemap=satellite'
}

export interface Pose { x: number, y: number, angle: number }
export type Path = (distance: number, offset: number) => Pose

// Piecewise cubic interpolation keeps the lane center and heading continuous.
// Distances are measured along successive chords from the junction origin.
export function streetPath(points: Point[]): Path {
  const lengths = [0]
  for (let i = 1; i < points.length; i++) {
    lengths.push(lengths[i-1] + Math.hypot(points[i][0] - points[i-1][0], points[i][1] - points[i-1][1]))
  }
  const origin = lengths[points.findIndex(([x, y]) => x === 0 && y === 0)]
  const slopes = points.map((_, i) => {
    const a = Math.max(i - 1, 0), b = Math.min(i + 1, points.length - 1)
    return points[i].map((_, k) => (points[b][k] - points[a][k]) / (lengths[b] - lengths[a]))
  })
  return (distance, offset) => {
    const d = origin + distance
    let a = 0
    while (a < points.length - 2 && d > lengths[a + 1]) a++
    const b = a + 1, length = lengths[b] - lengths[a]
    const t = Math.max(0, Math.min(1, (d - lengths[a]) / length))
    const extra = d - lengths[a] - t * length
    function interpolate(k: number) {
      const val = points[a][k], delta = points[b][k] - val
      const v = slopes[a][k] * length, w = slopes[b][k] * length
      const f = 3 * delta - 2 * v - w, g = v + w - 2 * delta
      const slope = (v + (2 * f + 3 * g * t) * t) / length
      return [val + t * (v + t * (f + g * t)) + extra * slope, slope]
    }
    const [x, u] = interpolate(0), [y, v] = interpolate(1)
    const angle = Math.atan2(v, u)
    return { x: x - Math.sin(angle) * offset, y: y + Math.cos(angle) * offset, angle }
  }
}
