// metres. Stage deck y=.85; +x audience right, +y up, +z toward auditorium. Camera level relative to horizon is defined by aim.
export const guitar = [-0.075, 1.625, 0.15]
export const seats = {
  F9: { eye: [0.34, 1.68, 8.6], aim: [0, 1.65, 0], vfov: 39, under: true, price: 36 },
  A3: { eye: [-1.48, 1.13, 2.34], aim: [-0.21, 1.39, 0], vfov: 44, under: false, price: 48 },
}

// Both the slip and the individual blocks of chairs use these centres.
export const rowSize = (row) => (row ? 16 : 10)
export function chairX(row, n) {
  return row ? 0.335 + (n - 8) * 0.552 - (n < 5 ? 0.83 : n >= 11 ? -0.83 : 0) : 0.194 + 0.558 * (n - 5)
}
