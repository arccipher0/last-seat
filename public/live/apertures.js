import { Vector3 } from '../vendor/three.module.min.js'

// Tangent coordinates around the two fixed lanterns in the portrait.
// x travels with a turn of the head, y with the dipping of the chin.
export function aperture(x, y, z) {
  const centre = new Vector3(x, y, z).normalize()
  const right = new Vector3(0, 1, 0).cross(centre).normalize()
  const up = centre.clone().cross(right)
  return {
    centre,
    right,
    up,
    at(a, b) {
      return centre.clone().addScaledVector(right, a).addScaledVector(up, b).normalize()
    },
  }
}
export const key = aperture(-0.48, 0.817, 0.32)
export const rim = aperture(0.566, 0.54, -0.628)
export const dx = 0.43,
  dy = 0.285,
  arc = 0.265
