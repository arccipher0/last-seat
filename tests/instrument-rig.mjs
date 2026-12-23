import { createGuitar } from '../public/live/guitar.js'

// Skip painting textures in Node. All meshes and deformations come from the app.
export function instrument() {
  const ctx = new Proxy(
    {
      createImageData: (w, h) => ({ data: new Uint8ClampedArray(4 * w * h) }),
      createRadialGradient: () => ({ addColorStop() {} }),
    },
    { get: (t, k) => t[k] ?? (() => {}) },
  )
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
  try {
    return createGuitar()
  } finally {
    delete globalThis.document
  }
}
