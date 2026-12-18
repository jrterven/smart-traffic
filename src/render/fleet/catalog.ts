import { models } from '../../sim/simulation.ts'
import type { Kind, Vehicle } from '../../sim/simulation.ts'

type Style = 'Sedan' | 'Hatchback' | 'Fastback' | 'Coupe' | 'Crossover' | 'SUV' | 'Off-road' | 'Pickup' |
  'Minivan' | 'Van' | 'Bus' | 'Truck'
type Nose = 'wing' | 'hex' | 'shield' | 'electric' | 'split' | 'round' | 'slots' | 'bars' | 'sport'
type Roof = 'solid' | 'glass' | 'contrast' | 'rails' | 'twin'

// Original styling guides, not factory specifications. The dimensions in cm
// describe proportions before fitting the simulation's existing collision box.
type Profile = [name: string, style: Style, length: number, width: number, height: number,
  wheelbase: number, hood: number, deck: number, nose: Nose, roof: Roof]

const profiles: Record<Kind, Profile[]> = {
  car: [
    ['Nissan Versa', 'Sedan', 450,174,146,262,116,54,'shield','solid'],
    ['Nissan Sentra', 'Sedan', 465,182,144,271,130,52,'shield','contrast'],
    ['Nissan March', 'Hatchback', 383,167,152,245,100,23,'round','solid'],
    ['Nissan Tsuru', 'Sedan', 432,166,138,243,128,73,'bars','solid'],
    ['Nissan Altima', 'Sedan', 490,185,144,282,144,65,'shield','glass'],
    ['Nissan Z', 'Coupe', 438,185,132,255,161,38,'sport','contrast'],
    ['Volkswagen Jetta', 'Sedan', 473,180,146,269,134,70,'bars','glass'],
    ['Volkswagen Virtus', 'Sedan', 456,175,148,265,121,62,'bars','solid'],
    ['Volkswagen Polo', 'Hatchback', 407,175,146,256,113,27,'bars','solid'],
    ['Volkswagen Golf GTI', 'Hatchback', 429,179,145,263,124,24,'sport','glass'],
    ['Volkswagen Beetle', 'Coupe', 428,181,149,254,132,36,'round','glass'],
    ['Mazda 2', 'Hatchback', 407,170,150,257,121,29,'shield','solid'],
    ['Mazda 3', 'Sedan', 466,180,144,273,149,58,'shield','glass'],
    ['Mazda MX-5 RF', 'Coupe', 392,174,124,231,157,66,'wing','contrast'],
    ['Toyota Yaris', 'Sedan', 443,174,149,262,115,55,'hex','solid'],
    ['Toyota Corolla', 'Sedan', 463,178,144,270,126,59,'wing','glass'],
    ['Toyota Camry', 'Sedan', 489,184,144,282,141,67,'hex','twin'],
    ['Toyota Prius', 'Fastback', 460,178,142,275,119,33,'electric','contrast'],
    ['Toyota GR86', 'Coupe', 427,178,131,258,150,62,'sport','solid'],
    ['Honda City', 'Sedan', 455,175,148,260,117,63,'wing','solid'],
    ['Honda Civic', 'Fastback', 456,180,142,274,137,38,'wing','glass'],
    ['Honda Accord', 'Sedan', 497,186,145,283,150,63,'hex','glass'],
    ['Honda Fit', 'Hatchback', 406,170,153,253,91,24,'wing','solid'],
    ['Kia K3', 'Sedan', 455,177,148,267,118,53,'split','contrast'],
    ['Kia Rio', 'Hatchback', 406,173,145,258,112,24,'wing','solid'],
    ['Kia Forte', 'Sedan', 464,180,144,270,132,62,'sport','glass'],
    ['Kia K4', 'Fastback', 471,185,142,272,128,48,'split','twin'],
    ['Hyundai Grand i10', 'Hatchback', 382,168,152,245,94,22,'hex','contrast'],
    ['Hyundai Accent', 'Sedan', 444,173,146,260,113,60,'hex','solid'],
    ['Hyundai Elantra', 'Sedan', 468,183,142,272,138,47,'hex','glass'],
    ['Chevrolet Aveo', 'Sedan', 449,169,150,255,110,62,'split','solid'],
    ['Chevrolet Spark', 'Hatchback', 364,160,151,238,92,19,'split','solid'],
    ['Chevrolet Onix', 'Sedan', 447,173,147,260,122,64,'bars','solid'],
    ['Chevrolet Camaro', 'Coupe', 478,190,134,281,174,58,'sport','glass'],
    ['Ford Fiesta', 'Hatchback', 405,173,148,249,105,24,'hex','solid'],
    ['Ford Focus', 'Hatchback', 438,182,146,270,131,22,'hex','glass'],
    ['Ford Mustang', 'Coupe', 481,191,138,272,180,64,'sport','solid'],
    ['Suzuki Swift', 'Hatchback', 386,174,150,245,110,21,'hex','contrast'],
    ['Suzuki Ignis', 'Hatchback', 370,169,159,244,102,22,'round','rails'],
    ['Suzuki Baleno', 'Hatchback', 399,175,150,252,109,28,'wing','solid'],
    ['SEAT Ibiza', 'Hatchback', 406,178,144,256,117,20,'sport','glass'],
    ['SEAT León', 'Hatchback', 437,180,145,269,130,26,'sport','twin'],
    ['Renault Kwid', 'Hatchback', 373,158,148,242,102,20,'split','rails'],
    ['Renault Logan', 'Sedan', 435,173,152,264,105,65,'bars','solid'],
    ['Peugeot 208', 'Hatchback', 405,175,143,254,119,22,'shield','contrast'],
    ['Fiat 500', 'Hatchback', 357,163,149,230,86,24,'round','twin'],
    ['MINI Cooper', 'Hatchback', 388,173,142,250,119,19,'round','contrast'],
    ['BMW 330i', 'Sedan', 471,183,144,285,151,63,'slots','glass'],
    ['Audi A3', 'Sedan', 450,182,143,264,131,60,'hex','twin'],
    ['Audi A5', 'Fastback', 476,184,139,282,152,37,'hex','glass'],
    ['Mercedes-Benz C 200', 'Sedan', 475,182,144,286,156,67,'bars','twin'],
    ['Tesla Model 3', 'Fastback', 472,185,144,288,120,34,'electric','twin'],
    ['Tesla Model S', 'Fastback', 502,198,143,296,149,54,'electric','twin'],
    ['BYD Dolphin', 'Hatchback', 413,177,157,270,90,21,'electric','contrast'],
    ['BYD Seal', 'Fastback', 480,188,146,292,139,47,'electric','twin'],
    ['MG 5', 'Sedan', 460,182,149,268,125,57,'shield','solid'],
    ['Dodge Attitude', 'Sedan', 469,185,143,274,136,48,'sport','contrast'],
  ],
  suv: [
    ['Nissan Kicks', 'Crossover', 430,176,161,262,124,27,'shield','contrast'],
    ['Nissan X-Trail', 'SUV', 468,184,173,271,133,25,'split','rails'],
    ['Nissan Pathfinder', 'SUV', 502,198,180,290,148,24,'shield','rails'],
    ['Nissan Frontier', 'Pickup', 526,185,179,315,149,150,'shield','solid'],
    ['Toyota RAV4', 'SUV', 460,186,169,269,137,23,'hex','rails'],
    ['Toyota Corolla Cross', 'Crossover', 446,183,162,264,126,26,'hex','glass'],
    ['Toyota Highlander', 'SUV', 495,193,173,285,142,28,'wing','rails'],
    ['Toyota Hilux', 'Pickup', 532,186,181,309,147,154,'bars','solid'],
    ['Toyota Tacoma', 'Pickup', 541,195,185,335,157,157,'hex','glass'],
    ['Volkswagen Taos', 'Crossover', 447,184,164,269,127,24,'bars','rails'],
    ['Volkswagen Tiguan', 'SUV', 473,184,168,279,134,24,'bars','twin'],
    ['Volkswagen Nivus', 'Crossover', 427,176,151,257,122,42,'wing','contrast'],
    ['Volkswagen Saveiro', 'Pickup', 449,172,155,275,120,179,'bars','solid'],
    ['Mazda CX-30', 'Crossover', 440,180,154,266,141,29,'shield','glass'],
    ['Mazda CX-5', 'SUV', 458,185,168,270,145,25,'shield','glass'],
    ['Mazda CX-50', 'SUV', 472,192,162,282,154,28,'shield','rails'],
    ['Mazda CX-90', 'SUV', 510,199,175,312,165,27,'shield','twin'],
    ['Honda CR-V', 'SUV', 469,187,168,270,134,25,'hex','glass'],
    ['Honda HR-V', 'Crossover', 457,184,161,266,131,33,'wing','solid'],
    ['Kia Seltos', 'Crossover', 438,180,162,263,128,25,'split','contrast'],
    ['Kia Sportage', 'SUV', 466,187,166,276,138,28,'split','twin'],
    ['Kia Sorento', 'SUV', 481,190,170,282,144,23,'wing','rails'],
    ['Hyundai Creta', 'Crossover', 433,179,164,261,116,22,'split','contrast'],
    ['Hyundai Tucson', 'SUV', 463,187,166,275,134,28,'hex','glass'],
    ['Chevrolet Tracker', 'Crossover', 427,179,163,257,118,24,'split','glass'],
    ['Chevrolet Suburban', 'SUV', 573,206,192,341,170,22,'bars','rails'],
    ['Chevrolet Silverado', 'Pickup', 589,206,192,375,179,186,'split','solid'],
    ['Ford Escape', 'Crossover', 458,188,168,271,131,30,'hex','twin'],
    ['Ford Bronco', 'Off-road', 481,193,188,295,156,17,'round','contrast'],
    ['Ford Lobo', 'Pickup', 589,203,195,369,177,175,'bars','twin'],
    ['Ford Ranger', 'Pickup', 537,191,188,327,158,155,'split','solid'],
    ['Jeep Wrangler', 'Off-road', 478,189,186,301,157,16,'slots','contrast'],
    ['Jeep Compass', 'SUV', 440,182,165,264,130,25,'slots','rails'],
    ['Suzuki Jimny', 'Off-road', 365,165,172,225,121,14,'round','contrast'],
    ['Suzuki Vitara', 'SUV', 418,178,161,250,120,19,'slots','rails'],
    ['Renault Duster', 'SUV', 434,180,169,267,124,22,'bars','rails'],
    ['SEAT Arona', 'Crossover', 415,178,154,257,121,23,'sport','contrast'],
    ['CUPRA Formentor', 'Crossover', 445,184,152,268,143,39,'sport','twin'],
    ['Peugeot 3008', 'Crossover', 445,184,163,268,121,31,'shield','contrast'],
    ['BMW X3', 'SUV', 471,189,168,286,153,27,'slots','rails'],
    ['Audi Q5', 'SUV', 468,189,166,282,141,28,'hex','twin'],
    ['Volvo XC40', 'Crossover', 444,186,165,270,132,23,'bars','contrast'],
    ['Tesla Model X', 'SUV', 505,200,168,297,125,39,'electric','glass'],
    ['Tesla Model Y', 'Crossover', 475,192,162,289,116,35,'electric','twin'],
    ['Tesla Model Y Juniper', 'Crossover', 479,192,162,289,119,35,'electric','twin'],
    ['Tesla Cybertruck', 'Pickup', 568,203,170,364,135,180,'electric','glass'],
    ['BYD Song Plus', 'SUV', 478,189,167,277,147,31,'electric','twin'],
  ],
  van: [
    ['Toyota Sienna', 'Minivan', 517,199,176,306,120,26,'hex','rails'],
    ['Honda Odyssey', 'Minivan', 521,199,177,300,115,29,'wing','glass'],
    ['Kia Carnival', 'Minivan', 516,199,175,309,133,24,'split','rails'],
    ['Chrysler Pacifica', 'Minivan', 519,202,178,309,118,26,'wing','twin'],
    ['Volkswagen Transporter', 'Van', 490,191,199,300,78,16,'bars','solid'],
    ['Nissan Urvan', 'Van', 523,188,228,294,58,14,'shield','solid'],
    ['Ford Transit', 'Van', 598,202,249,375,99,14,'hex','solid'],
    ['Mercedes-Benz Sprinter', 'Van', 593,202,256,366,94,14,'bars','solid'],
  ],
  truck: [
    ['Isuzu ELF', 'Truck', 720,226,312,381,34,495,'bars','solid'],
    ['Hino 500', 'Truck', 830,245,335,470,40,598,'hex','solid'],
    ['Freightliner M2', 'Truck', 860,247,349,510,92,584,'split','solid'],
    ['International MV', 'Truck', 858,249,338,490,111,563,'slots','solid'],
  ],
  bus: [
    ['Mercedes-Benz Citaro', 'Bus', 1200,255,319,590,39,18,'wing','solid'],
    ['Volvo 7900', 'Bus', 1200,255,329,600,45,19,'bars','solid'],
    ['MAN Lion’s City', 'Bus', 1050,250,309,490,38,21,'hex','solid'],
    ['Scania Citywide', 'Bus', 1130,255,326,530,41,24,'split','solid'],
  ],
}

function design(kind: Kind, [name, style, l, w, h, wb, hood, deck, nose, roof]: Profile) {
  const scale = Math.min(1, models[kind].length * 100 / l, models[kind].width * 100 / w)
  const length = l * scale / 100
  const width = w / 100 * (0.6 + scale * 0.4)
  const height = h / 100 * (0.7 + scale * 0.3)
  const tall = kind === 'bus' || kind === 'truck'
  const square = tall || style === 'Off-road' || style === 'Van'
  const pickup = style === 'Pickup'
  const sport = style === 'Coupe' || style === 'Fastback'
  const tesla = name.startsWith('Tesla ')
  const teslaSX = name==='Tesla Model S' || name==='Tesla Model X'
  const lightBar = tesla && (pickup || name.endsWith(' Juniper'))
  const radius = teslaSX ? (sport ? .351 : .412) : tesla ? (pickup ? .426 : sport ? .371 : .403) :
    tall ? 0.48 : kind === 'car' ? Math.min(0.34, width * 0.18) : Math.min(0.416, height * 0.214)
  const wheelbase = wb / l * length
  const bias = teslaSX ? .098 : tesla ? (pickup ? .128 : .05) :
    (length - wheelbase) * (style === 'Sedan' || pickup ? 0.05 : style === 'Hatchback' ? -0.1 : 0)
  const front = length / 2 - hood / l * length
  const back = deck / l * length - length / 2
  const rake = square ? (style === 'Off-road' ? 0.42 : tall ? 0.21 : 0.49) :
    Math.min(0.97, (front - back) * (sport ? 0.404 : pickup ? 0.29 : style === 'SUV' ? 0.285 : 0.34))
  const upright = name==='MINI Cooper' || name==='Suzuki Ignis'
  const sweep = pickup || square ? 0.08 : (front - back) *
    (upright ? 0.073 : sport ? 0.376 : style === 'Sedan' ? 0.30 :
      style === 'Hatchback' ? 0.151 : style === 'Crossover' ? 0.21 : 0.125)
  const belt = tall ? kind === 'truck' ? 1.57 : 1.26 :
    Math.max(radius * 2 + 0.15, Math.min(height * (sport ? 0.68 : 0.622), 1.12))
  return { name, style, kind, nose, roof, length, width, height, radius, wheelbase, tesla, teslaSX, lightBar,
    frontAxle: wheelbase / 2 + bias, rearAxle: bias - wheelbase / 2, hubOffset: width / 2 - 0.13, front, back,
    roofFront: front - rake, roofBack: back + sweep, belt, square, pickup, sport }
}

export type Design = ReturnType<typeof design>
// The four international buses remain available for comparison in the viewer.
export const qrobus = design('bus', ['QroBus · Mercedes-Benz / Busscar', 'Bus',
  1060,255,318,545,38,20,'wing','solid'])
export const transitBlue = 0x168bea
const kinds = Object.keys(profiles) as Kind[]
const designs = kinds.flatMap(kind => profiles[kind].map(profile => design(kind, profile)))
export const catalog = [qrobus,...designs]

// Keep existing model intervals stable for shared replays. Give each new
// design one equal share of its class before sampling the original fleet.
const additions = new Set(['Tesla Model S', 'Tesla Model X', 'Tesla Model Y Juniper', 'Tesla Cybertruck'])
const fleet = Object.fromEntries(kinds.map(kind => {
  const group = designs.filter(d => d.kind===kind)
  return [kind,{original:group.filter(d=>!additions.has(d.name)), added:group.filter(d=>additions.has(d.name))}]
})) as Record<Kind,{original:Design[], added:Design[]}>

// Neutrals appear more frequently in traffic. A paint draw already belongs
// to each offered arrival, even when a controller changes admission order.
export const finishes = [
  0xf4f4ed,0xd7dfe5,0xa4aab1,0x626c76,0x292f37,0x131820,0x0c3662,0x1979bc,0x48a9b7,0x154842,
  0x838b61,0xd9bf98,0xf9b531,0xe76724,0xc71526,0x8e1a30,0x634378,0x586b99,0x2754b5,0xf6eee2,
]
const palette = [0,0,0,1,1,2,2,3,4,5,6,7,8,9,10,11,12,13,14,14,15,16,17,18,19]
const commercial = [0,0,0,0,1,2,3,6,7,12,14]
export const steel = finishes[2]
export const teslaFinishes = [
  0xf1f5fc, 0xb8bdc6, 0x535967, 0x191a20, 0x143f84, 0x88a9c4, 0xb20e23, 0x73152f,
]
export function appearance({kind, paint}: Pick<Vehicle, 'kind' | 'paint'>) {
  if (kind === 'bus') return {model:qrobus, color:transitBlue}
  // Mix high and low bits so adjacent lane streams don't create matching liveries.
  const bits = Math.imul(paint * 2**32, 0x9e3779b1)
  const {original,added} = fleet[kind]
  const row = ((bits ^ (bits >>> 16)) >>> 0) / 2**32 * original.length
  const model = added[Math.floor(paint*(original.length+added.length))] ?? original[Math.floor(row)]
  if (model.tesla && model.pickup) return {model, color:steel}
  if (model.tesla) return {model,color:teslaFinishes[Math.floor((row%1)*teslaFinishes.length)]}
  const colors = model.style === 'Van' || kind === 'truck' ? commercial : palette
  const color = finishes[colors[Math.floor((row % 1) * colors.length)]]
  return {model, color}
}
