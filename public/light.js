// Sparse dust in the stage spot. Particles stay in world space across cuts.
import { seats } from './room.js'
export function light(canvas, seat) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return () => {}
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const points = Array.from({ length: 230 }, (_, i) => [
    Math.sin(345 * i) * 1.45,
    Math.cos(247 * i) * 1.5 + 2.14,
    Math.sin(i * 316) * 0.9,
    i * 0.29,
  ])
  let then = 0,
    raf
  function draw(ms = 0) {
    if (motion.matches || document.hidden) return
    raf = requestAnimationFrame(draw)
    if (ms && ms - then < 40) return
    then = ms
    const t = ms / 1000,
      w = canvas.width,
      h = canvas.height
    ctx.clearRect(0, 0, w, h)
    const pose = seats[seat()],
      [a, b, c] = pose.eye,
      [u, v, l] = pose.aim
    const yaw = Math.atan2(u - a, c - l),
      pitch = Math.atan2(v - b, Math.hypot(u - a, c - l))
    const f =
      (Math.max(h, w / (matchMedia('(max-aspect-ratio:4/5)').matches ? 0.635 : 1.96)) * 0.5) /
      Math.tan((pose.vfov * Math.PI) / 360)
    ctx.fillStyle = '#ffdc96'
    for (const [x, y, z, q] of points) {
      const X = x - a + 0.09 * Math.sin(q + t * 0.53),
        Y = y - b + Math.sin(q + t * 0.31) * 0.24,
        Z = c - z
      const depth = X * Math.sin(yaw) + Z * Math.cos(yaw)
      const k = f / (depth * Math.cos(pitch) + Y * Math.sin(pitch))
      const px = w / 2 + k * (X * Math.cos(yaw) - Z * Math.sin(yaw)),
        py = h / 2 - k * (Y * Math.cos(pitch) - depth * Math.sin(pitch))
      const alpha = Math.max(0, 1 - ((x + 0.3 * (y - 1.3)) ** 2 + z * z) * 0.65)
      if (!alpha || py < 0 || py > h * 0.69 || px < 0 || px > w) continue
      ctx.globalAlpha = alpha * (0.23 + 0.21 * Math.sin(t * 0.8 + q * 7))
      ctx.beginPath()
      ctx.arc(px, py, Math.min(2.2, 0.52 + k * 0.0013), 0, Math.PI * 2)
      ctx.fill()
    }
  }
  function restart() {
    cancelAnimationFrame(raf)
    const scale = Math.min(devicePixelRatio, 1.5, 1600 / canvas.clientWidth)
    const w = Math.round(canvas.clientWidth * scale),
      h = Math.round(canvas.clientHeight * scale)
    if (w !== canvas.width || h !== canvas.height) {
      canvas.width = w
      canvas.height = h
    } else ctx.clearRect(0, 0, w, h)
    then = 0
    draw(performance.now())
  }
  new ResizeObserver(restart).observe(canvas)
  motion.addEventListener('change', restart)
  document.addEventListener('visibilitychange', restart)
  return restart
}
