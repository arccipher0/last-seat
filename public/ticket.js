// One physical print design for the receipt and the downloadable file.
export function drawTicket(canvas, t, info) {
  const c = canvas.getContext('2d'),
    ink = '#302019',
    russet = '#802817',
    bronze = '#a17949'
  c.setTransform(3, 0, 0, 3, 0, 0)
  c.clearRect(0, 0, 360, 440)
  c.save()
  c.beginPath()
  c.moveTo(0, 0)
  c.lineTo(360, 0)
  c.lineTo(360, 320)
  c.arc(360, 330, 10, -Math.PI / 2, Math.PI / 2, true)
  c.lineTo(360, 440)
  c.lineTo(0, 440)
  c.arc(0, 330, 10, Math.PI / 2, -Math.PI / 2, true)
  c.closePath()
  c.clip()
  const g = c.createLinearGradient(0, 0, 280, 440)
  g.addColorStop(0, '#ebd5b3')
  g.addColorStop(0.52, '#fcf0d7')
  g.addColorStop(1, '#e8cfaa')
  c.fillStyle = g
  c.fillRect(0, 0, 360, 440)
  function line(x, y, X, Y, color = bronze, w = 0.7) {
    c.strokeStyle = color
    c.lineWidth = w
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(X, Y)
    c.stroke()
  }
  function text(value, x, y, font, color = ink, align = 'left', spacing = 0) {
    c.fillStyle = color
    c.font = font
    c.textAlign = align
    c.letterSpacing = spacing + 'px'
    c.fillText(value, x, y)
    c.letterSpacing = '0px'
  }
  function rosette(x, y, r) {
    c.save()
    c.translate(x, y)
    c.lineWidth = 0.47
    c.strokeStyle = bronze
    for (let j = 0; j < 68; j++) {
      c.rotate(Math.PI / 34)
      c.beginPath()
      c.ellipse(r * 0.3, 0, r * 0.67, r * 0.29, 0.45, 0, Math.PI * 2)
      c.stroke()
    }
    c.restore()
  }
  c.globalAlpha = 0.29
  rosette(341, 107, 111)
  rosette(43, 406, 108)
  c.globalAlpha = 1
  c.strokeStyle = russet
  c.lineWidth = 0.8
  c.strokeRect(10, 10, 340, 307)
  c.strokeRect(10, 343, 340, 87)
  c.lineWidth = 0.4
  c.strokeRect(13, 13, 334, 301)
  text('LUMEN HALL', 28, 41, '600 11px DM', russet, 'left', 2.3)
  text('ADMIT ONE', 332, 41, '600 10px DM', russet, 'right', 1.6)
  line(28, 53, 332, 53, russet)
  text('Gran', 25, 116, '59px Recital')
  text('Vals', 158, 116, 'italic 59px Recital')
  text('Elena Vela    /    Classical guitar', 29, 144, '500 14px DM')
  line(28, 164, 332, 164)
  text('FRI   16 APR   2027', 29, 190, '600 13px DM', ink, 'left', 1.6)
  text('7:30 PM', 331, 190, '600 13px DM', ink, 'right', 1.3)
  line(28, 206, 332, 206)
  text('SEAT', 30, 234, '600 10px DM', russet, 'left', 1.5)
  text(t.seat, 27, 291, '54px Baskerville, Georgia, serif', russet)
  text(info[0], 125, 248, '24px Recital')
  text(t.seat === 'A3' ? '2 steps to seat' : 'Step-free', 126, 272, '13px DM')
  text('$' + t.price + '.00 including fees', 126, 293, '13px DM')
  c.setLineDash([2, 3])
  line(12, 330, 348, 330, ink, 0.6)
  c.setLineDash([])
  text(t.seat, 29, 403, '41px Baskerville, Georgia, serif', russet)
  text('DEMO  ·  NO CHARGE', 331, 376, '700 14px DM', russet, 'right', 1.1)
  text(
    'LAST SEAT   /   ' + t.id.slice(0, 8).toUpperCase(),
    331,
    405,
    '500 12px DM',
    ink,
    'right',
    1.6,
  )
  let seed = 135
  for (let i = 0; i < 51000; i++) {
    seed = (seed * 16807) % 2147483647
    const x = (seed / 2147483647) * 360
    seed = (seed * 16807) % 2147483647
    c.fillStyle = i % 2 ? '#4e130d13' : '#ffffff22'
    c.fillRect(x, (seed / 2147483647) * 440, 0.67, 0.55)
  }
  c.restore()
}
