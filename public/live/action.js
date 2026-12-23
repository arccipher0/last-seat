// Metres in the instrument's frame. Heights of supports describe the
// bearing surface, never the centreline of the string resting on it.
export const saddleY = -0.173,
  nutY = 0.477,
  boardEnd = 0.043
export const boardZ = 0.01,
  crownZ = 0.01118,
  nutZ = 0.01202,
  saddleZ = 0.01625
export const stringRadius = (s) => 0.00061 - s * 0.00005
export const stringX = (s, y) => (s - 2.5) * (0.0116 - (0.0031 * (y - saddleY)) / (nutY - saddleY))
export const fretY = (n) => saddleY + (nutY - saddleY) * 2 ** (-n / 12)
export const halfWidth = (y) => 0.026 + (0.004 * (nutY - y)) / (nutY - boardEnd)
export const wireFloor = (s) => crownZ + stringRadius(s)

export function actionZ(s, y, fret = 0, pressure = 0) {
  const open = nutZ + ((saddleZ - nutZ) * (nutY - y)) / (nutY - saddleY)
  if (!fret || !pressure) return open + stringRadius(s)
  const end = fretY(fret)
  const bearing =
    y < end
      ? crownZ + ((saddleZ - crownZ) * (end - y)) / (end - saddleY)
      : crownZ + ((nutZ - crownZ) * (y - end)) / (nutY - end)
  return open + pressure * (bearing - open) + stringRadius(s)
}

// Put a ring exactly on every crown. Uniform tessellation rounds off the
// break at the sounding fret, especially in the upper positions.
export const sections = [nutY]
for (let f = 1; f <= 20; f++) {
  const a = fretY(f - 1),
    b = f === 20 ? saddleY : fretY(f)
  // The long span from the final fret to the saddle includes the pick.
  // Resolve its moving apex under the nail even on a strong treble stroke.
  const step = f === 20 ? 0.00185 : 0.0045
  const count = Math.ceil((a - b) / step)
  for (let k = 1; k < count; k++) sections.push(a + ((b - a) * k) / count)
  sections.push(b)
}

// Stops on one string, ordered from bridge to nut. Between two fully
// stopped frets the string runs at crown height. When the higher finger
// lifts, the lower one is still bearing the string, so it never springs
// back to its open height between notes.
export function soundingZ(s, y, grip) {
  if (!grip?.length) return actionZ(s, y)
  if (grip.length === 1) return actionZ(s, y, grip[0].f, grip[0].pressure)
  let z = wireFloor(s),
    free = 1
  for (const stop of grip) {
    const end = fretY(stop.f)
    if (y < end) z += (free * stop.pressure * (saddleZ - crownZ) * (end - y)) / (end - saddleY)
    free *= 1 - stop.pressure
  }
  z += free * (actionZ(s, y) - wireFloor(s))
  free = 1
  for (let i = grip.length - 1; i >= 0; i--) {
    const stop = grip[i],
      end = fretY(stop.f)
    if (y > end) z += (free * stop.pressure * (nutZ - crownZ) * (y - end)) / (nutY - end)
    free *= 1 - stop.pressure
  }
  return z
}
