import { DT } from '../../sim/signals.ts'
import { coordinates } from '../../sim/network.ts'
import { vehiclePose } from '../../sim/simulation.ts'
import type { Vehicle } from '../../sim/simulation.ts'
import { appearance } from './catalog.ts'

// The detector uses the front of the vehicle class, while each mesh has
// its own length. Sample one pose for the map, hit testing and all feeds.
export function fleetPose(vehicle: Vehicle, fraction: number) {
  const { model, color } = appearance(vehicle)
  const { x, y, angle } = vehiclePose(vehicle, fraction)
  const { lane, turn, clearing, previous, position } = vehicle
  const half = vehicle.length / 2
  const u = Math.cos(angle), r = Math.sin(angle)
  let frontX = x + u * half, frontY = y + r * half
  if (lane.path) {
    // On offset curves a metre along a lane can differ from a metre along
    // its centerline. Use the detector's lane station at the painted bar.
    const center = previous + (position - previous) * fraction
    // As the body enters a turn, transition to the rigid chord fitted by
    // vehiclePose. Reverse the transition on the receiving lane.
    const straight = turn ? (turn.start - center) / half :
      clearing ? (center - clearing.turn.end) / half : 1
    if (straight > 0) {
      const point = coordinates(lane, center + half, turn)
      const weight = Math.min(1, straight)
      frontX += (point.x - frontX) * weight
      frontY += (point.y - frontY) * weight
    }
  }
  return { vehicle, model, color, angle,
    x: frontX - u * model.length / 2, y: frontY - r * model.length / 2 }
}

export type FleetPose = ReturnType<typeof fleetPose>

export function turnIndicator(v: Vehicle, blink: boolean) {
  const stop = v.lane.stops[v.next]
  if (blink && (v.turn || v.clearing || (v.next === v.turnAt && stop && stop.at - v.position < 20))) {
    return (v.intent ?? v.clearing?.turn)?.side === 'left' ? -1 : 1
  }
  return 0
}

// Use the same steering and indicator geometry for color and visibility.
export function cameraInstance(pose: FleetPose, fraction: number, blink: boolean) {
  const {vehicle:v,x,y,angle,model,color} = pose
  const roll = (v.distance - (1-fraction)*v.speed*DT) / model.radius
  let steer = 0
  const turn = v.turn ?? v.clearing?.turn ?? v.transfer?.turn
  if (turn) {
    const arc = turn.radius*Math.PI/2
    const center = v.previous+(v.position-v.previous)*fraction
    const distance = v.turn ? center-turn.start : arc+(center-turn.end)
    const amount = Math.max(0,Math.min(1,distance/2,(arc-distance)/2))
    steer = (turn.side==='left' ? -1 : 1)*amount*Math.min(0.49,Math.atan(model.wheelbase/turn.radius))
  }
  return {model,color,x,y,angle,roll,steer,braking:v.braking,indicator:turnIndicator(v,blink)}
}
