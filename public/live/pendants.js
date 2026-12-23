import * as T from '../vendor/three.module.min.js'
import { articulate } from './support.js'

// Small-angle response to acceleration of the attachment. Integrating
// the decaying impulse over score time keeps both drops at the correct
// point of their swing after a pause, a dropped frame or a backwards seek.
const hz = 40
const history = 68
const length = 0.036
const frequency = Math.sqrt(9.81 / length)
const decay = frequency * 0.235
const omega = Math.sqrt(frequency ** 2 - decay ** 2)
const weights = new Float64Array(history + 1)
for (let i = 1; i < history; i++) {
  const t = i / hz
  const response = (-Math.exp(-decay * t) * Math.sin(t * omega) * hz) / (length * omega)
  // Centre the acceleration difference on the impulse.
  weights[i - 1] += response
  weights[i] -= 2 * response
  weights[i + 1] += response
}
const down = new T.Vector3(0, -1, 0)

export function pendants(head, drops) {
  const inverse = new T.Quaternion()
  const temp = new T.Vector3(),
    v = new T.Vector3()
  const body = new T.Group(),
    neck = new T.Group(),
    mask = new T.Group()
  body.add(neck)
  neck.add(mask)
  let source
  const n = history + 4
  const cache = Array.from({ length: n }, () => ({
    k: NaN,
    points: drops.map(() => new T.Vector3()),
  }))
  function at(k) {
    const frame = cache[((k % n) + n) % n]
    if (k !== frame.k) {
      articulate(source(k / hz), body, neck, mask)
      body.updateMatrixWorld(true)
      drops.forEach((e, i) => frame.points[i].copy(e.position).applyMatrix4(mask.matrixWorld))
      frame.k = k
    }
    return frame.points
  }
  return (t, sample) => {
    if (source !== sample) {
      source = sample
      for (const f of cache) f.k = NaN
    }
    head.getWorldQuaternion(inverse).invert()
    const k = Math.floor(t * hz),
      a = t * hz - k
    for (const [i, e] of drops.entries()) {
      v.set(0, 0, 0)
      for (let j = 0; j <= history; j++) {
        temp.lerpVectors(at(k - j)[i], at(k + 1 - j)[i], a)
        v.addScaledVector(temp, weights[j])
      }
      v.y = -1
      v.x = 0.136 * Math.tanh(v.x / 0.136)
      v.z = 0.136 * Math.tanh(v.z / 0.136)
      e.quaternion.setFromUnitVectors(down, v.normalize().applyQuaternion(inverse))
    }
  }
}
