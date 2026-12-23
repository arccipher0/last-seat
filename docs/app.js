import { createAudio } from './audio.js'
import { seats, rowSize, chairX } from './room.js'
import { drawTicket } from './ticket.js'
import { light } from './light.js'
const $ = (sel) => document.querySelector(sel)
const all = (sel) => Array.from(document.querySelectorAll(sel))
const label = (sel, value) => ($(sel).textContent = value)
const seatInfo = {
  A3: ['Front left', 'Low, angled view of the guitar · 2 steps to seat', 'String detail'],
  F9: ['Under balcony', 'Centered view of the stage · Step-free', 'Full room sound'],
}
let current = 'F9',
  state = 'idle',
  frame
const music = createAudio((next) => {
  state = next
  transport()
})
let air = () => {},
  live,
  flat = false
function fallback(e) {
  console.warn('3D unavailable', e)
  flat = true
  $('#scene').removeAttribute('aria-hidden')
  live = null
  document.body.classList.remove('live')
  document.body.dataset.mode = 'seat'
  document.body.classList.add('flat')
  for (const el of all('[data-srcset]')) el.srcset = el.dataset.srcset
  for (const el of all('[data-src]')) el.src = el.dataset.src
  music.select(current)
  air = light($('#air'), () => current)
  view()
}

function tick() {
  $('#progress').style.strokeDashoffset = 100 - (100 * music.time()) / music.duration()
  if (!music.score?.() && music.time() > 5.5 && $('#motif').hidden) $('#motif').hidden = false
  if (state === 'playing') frame = requestAnimationFrame(tick)
}
function transport() {
  document.body.dataset.audio = state
  const personal = !!music.score?.()
  $('#original').hidden = !personal
  $('h1').innerHTML = music.joined()
    ? 'Our <em>Vals</em>'
    : personal
      ? 'Your <em>take</em>'
      : 'Gran <em>Vals</em>'
  $('.intro .eyebrow').innerHTML = music.joined()
    ? '<i></i>You &amp; Elena Vela'
    : personal
      ? '<i></i>Played by Elena Vela'
      : '<i></i>Elena Vela &nbsp;·&nbsp; Classical guitar'

  const verbs = {
    idle: 'Listen from ',
    playing: 'Pause · ',
    paused: 'Resume from ',
    ended: 'Replay from ',
    loading: 'Loading…',
    error: 'Retry audio',
  }
  label('#verb', verbs[state] + (['loading', 'error'].includes(state) ? '' : current))
  if (state !== 'idle')
    label(
      '#hint',
      state === 'error'
        ? 'Audio unavailable · booking open'
        : state === 'loading'
          ? 'Tap to cancel'
          : 'Rehearsal · ' + seatInfo[current][2],
    )
  for (const button of all('.sound-toggle')) {
    button.hidden = !['playing', 'paused', 'loading'].includes(state)
    button.textContent = state === 'paused' ? 'Resume music' : 'Pause music'
  }
  $('#replay').hidden = !['playing', 'paused'].includes(state)
  cancelAnimationFrame(frame)
  tick()
}
$('#listen').onclick = () => (
  live?.exitStrings(),
  ['playing', 'loading'].includes(state) ? music.pause() : music.play()
)
$('#replay').onclick = () => (live?.exitStrings(), music.replay())
$('#original').onclick = () => {
  music.original()
  music.play()
}
const choices = all('[data-seat]')
let available = Object.keys(seats)
function map() {
  const plan = $('#plan')
  if (!plan.firstChild) drawPlan(plan)
  for (const point of plan.querySelectorAll('[data-marker]')) {
    const id = point.dataset.marker
    const sold = !available.includes(id)
    point.dataset.location = sold ? 'sold' : id === current ? 'active' : 'inactive'
    point.querySelector('title').textContent = id + ' · ' + (sold ? 'Sold' : seatInfo[id][0])
  }
}
function drawPlan(plan) {
  let s =
    '<text x="70" y="10" text-anchor="middle">STAGE</text><path d="M25 14Q70 22 115 14" stroke="currentColor" stroke-width="1.4" fill="none"/>'
  let marks = ''
  for (let r = 0; r < 8; r++)
    for (let i = 0; i < rowSize(r); i++) {
      const offset = chairX(r, i)
      const x = 70 + offset * 12.4,
        y = 25 + r * 7.5 - 0.1 * offset ** 2
      const name = r === 0 && i === 2 ? 'A3' : r === 5 && i === 8 ? 'F9' : ''
      if (name)
        marks += `<g data-marker="${name}" transform="translate(${x} ${y})">
          <title></title><circle r="4.05"/><rect class="hit" x="-4" y="-4" width="8" height="8" rx="4"/>
        </g>`
      else s += `<circle cx="${x}" cy="${y}" r="2.15" opacity=".54"/>`
    }
  // The small plan is a second hit area for the existing seat buttons.
  // Keep one source of truth for keyboard, touch and sold-seat behaviour.
  plan.innerHTML = s + marks
  for (const point of plan.querySelectorAll('[data-marker]')) {
    const control = choices.find((choice) => choice.dataset.seat === point.dataset.marker)
    point.onclick = () => control.click()
  }
}
const shots = all('[data-camera]')
function view() {
  if (!flat) return
  const img = $('[data-camera="' + current + '"] img')
  const missing = img.complete && !img.naturalWidth
  label(
    '#viewnote',
    missing ? 'View unavailable · ' + seatInfo[current][0] : img.complete ? '' : 'Loading view…',
  )
  img.style.visibility = missing ? 'hidden' : ''
  $('#air').hidden = missing
}
for (const shot of shots) {
  const img = shot.querySelector('img')
  img.onload = img.onerror = view
}
function select(id) {
  current = id
  if (!live && id === 'A3') {
    const shot = $('[data-camera="A3"]')
    shot.querySelector('source').srcset = shot.querySelector('source').dataset.srcset
    shot.querySelector('img').src = shot.querySelector('img').dataset.src
  }
  document.body.dataset.current = id
  music.select(id)
  for (const shot of shots) shot.setAttribute('aria-hidden', shot.dataset.camera !== id)
  for (const b of choices) {
    const seat = b.dataset.seat
    b.setAttribute('aria-pressed', seat === id)
    b.disabled = !available.includes(seat)
    b.querySelector('.price').textContent = b.disabled ? 'Sold' : '$' + seats[seat].price
    b.setAttribute(
      'aria-label',
      seat +
        ', ' +
        seatInfo[seat][0] +
        ', ' +
        b.querySelector('small').textContent +
        ', ' +
        (b.disabled ? 'sold' : '$' + seats[seat].price + ' including fees'),
    )
  }
  label(
    '#count',
    ticket ? 'Ticket issued' : ['Sold out', 'One seat left', 'Two seats left'][available.length],
  )
  label(
    '#prompt',
    ticket
      ? 'Seat ' + ticket.seat + ' reserved'
      : available.length === 2
        ? 'Switch seats to hear the difference'
        : available.length
          ? 'Listen before you choose'
          : 'Start a new demo to try again',
  )
  label(
    '#review span',
    ticket
      ? 'View ' + ticket.seat + ' ticket'
      : pending
        ? 'Recover ticket'
        : available.length
          ? 'Reserve ' + current
          : 'Try again',
  )
  view()
  map()
  transport()
  air()
  live?.seatChange(current)
}
for (const b of choices) {
  b.onclick = () => select(b.dataset.seat)
  b.onkeydown = (e) => {
    if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
      const other = choices.find((c) => c !== b && !c.disabled)
      if (other) {
        other.focus()
        other.click()
        e.preventDefault()
      }
    }
  }
}
const box = $('#box'),
  receipt = $('#receipt')
for (const dialog of all('dialog')) {
  dialog.querySelector('.close').onclick = () => dialog.close()
  dialog.onclick = (event) => {
    if (event.target === dialog) dialog.close()
  }
}
for (const dialog of all('dialog')) {
  const b = document.createElement('button')
  b.className = 'sound-toggle'
  b.hidden = true
  b.onclick = () => $('#listen').click()
  ;(dialog.querySelector('#encore') || dialog.firstElementChild).append(b)
}
$('#program').onclick = () => $('#info').showModal()
document.addEventListener('keydown', (e) => {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || $('dialog[open]')) return
  if (e.code === 'Space' && e.target === document.body) {
    e.preventDefault()
    $('#listen').click()
  }
  if (e.key.toLowerCase() === 'r') $('#replay').click()
})
// This static edition stores its ticket only in the current tab.
const storage = 'last-seat.pages.v1'
function restore() {
  try {
    return JSON.parse(sessionStorage.getItem(storage)) ?? {}
  } catch {
    return {}
  }
}
let { showId, pending, ticket } = restore(),
  opening,
  busy = false
function keep() {
  try {
    sessionStorage.setItem(storage, JSON.stringify({ showId, pending, ticket }))
    return true
  } catch {
    return false
  }
}
// A local souvenir for a static website. No shared inventory or API calls.
// The app persists the selected seat and printed ticket in sessionStorage.
async function request(path = '', data) {
  if (!path) return { showId: crypto.randomUUID() }
  if (path === '/' + showId) return { available: Object.keys(seats) }
  if (path !== '/' + showId + '/reservations' || !Object.hasOwn(seats, data?.seat))
    return { error: 'missing' }
  const { seat, key } = data
  return { ticket: { id: key, seat, price: seats[seat].price } }
}

function inventory() {
  if (!showId)
    return (opening ??= request('', {})
      .then((r) => {
        showId = r.showId
        keep()
      })
      .finally(() => {
        opening = null
      }))
  return Promise.resolve()
}
function panel(title, body, cta, action, review = false) {
  label('#boxTitle', title)
  label('#report', body)
  $('#summary').hidden = !review
  label('#confirm', cta)
  $('#confirm').onclick = action
  if (!box.open) box.showModal()
}
function review() {
  label('.line .number', current)
  label('.line b', seatInfo[current][0])
  label('.line small', seatInfo[current][1])
  label('.total b', '$' + seats[current].price + '.00')
  panel('Your seat', '', 'Confirm ' + current, () => reserve(current), true)
}
function reset() {
  receipt.close()
  box.close()
  pending = ticket = showId = null
  keep()
  available = Object.keys(seats)
  select('F9')
  inventory().catch(() => {})
}
function sold(id) {
  available = available.filter((x) => x !== id)
  const alt = available[0]
  select(alt || id)
  if (!alt)
    return panel(
      'Sold out',
      'Both seats have been reserved. You can try again in a new demo.',
      'Try again',
      reset,
    )
  panel(
    id + ' just sold',
    alt +
      ' is still available for $' +
      seats[alt].price +
      '. We’ve moved your preview there. No seat has been reserved for you.',
    'Try ' + alt,
    () => box.close(),
  )
}
async function reserve(id) {
  if (busy) return
  busy = true
  panel('Checking ' + id, 'Please wait for the box office.', 'Checking…', null)
  $('#confirm').disabled = true
  try {
    await inventory()
    pending ??= { seat: id, key: crypto.randomUUID() }
    if (!keep()) {
      pending = null
      return panel(
        'Storage blocked',
        'Allow session storage to keep your ticket safe across reloads. No request was sent.',
        'Back to seats',
        () => box.close(),
      )
    }
    const result = await request('/' + showId + '/reservations', pending)
    if (result.error === 'sold') {
      pending = null
      keep()
      const status = await request('/' + showId).catch(() => null)
      if (status?.available) available = status.available
      return sold(id)
    }
    if (result.error)
      return panel(
        'Ticket unavailable',
        'This request no longer matches the box office records. Existing bookings are unchanged.',
        'Start a new demo',
        reset,
      )
    const t = result.ticket
    if (!t?.id || t.seat !== pending.seat || t.price !== seats[pending.seat].price) throw Error()
    ticket = t
    pending = null
    keep()
    select(ticket.seat)
    showTicket(true)
  } catch {
    panel(
      'Reply interrupted',
      pending
        ? 'Your seat may already be booked. Check the original request to recover your ticket.'
        : 'The box office is offline. No reservation was sent.',
      'Try again',
      () => reserve(id),
    )
  } finally {
    busy = false
    $('#confirm').disabled = false
    select(current)
  }
}
box.addEventListener('cancel', (event) => {
  if (busy) event.preventDefault()
})
box.addEventListener('close', () => {
  if (busy && !ticket) box.showModal()
})
function showTicket(animate = false) {
  box.close()
  const t = ticket
  label('#received', 'Your ticket · ' + t.seat)
  const sheet = $('#paper')
  sheet.setAttribute(
    'aria-label',
    'Demo · Gran Vals · Lumen Hall · April 16 2027 at 7:30 PM · ' +
      t.seat +
      ' · ' +
      seatInfo[t.seat].join(' · ') +
      ' · $' +
      t.price +
      ' · no charge',
  )
  drawTicket(sheet, t, seatInfo[t.seat])
  receipt.classList.toggle('advance', animate)
  receipt.showModal()
  document.fonts.ready.then(() => drawTicket(sheet, t, seatInfo[t.seat]))
}
$('#watch').onclick = () => {
  if (!ticket || !live) return
  receipt.close()
  select(ticket.seat)
  $('#dedication').click()
}
$('#reset').onclick = reset
$('#save').onclick = () => {
  const a = document.createElement('a')
  a.href = $('#paper').toDataURL('image/png')
  a.download = 'Last-Seat-' + ticket.seat + '-DEMO.png'
  a.click()
}
$('#review').onclick = () =>
  ticket ? showTicket() : pending ? reserve(pending.seat) : available.length ? review() : reset()
select(ticket?.seat || pending?.seat || 'F9')
if (ticket) showTicket()
else if (pending) reserve(pending.seat)
else if (showId)
  request('/' + showId)
    .then((r) => {
      if (r.available && !ticket && !pending && !box.open) {
        available = r.available
        select(available.includes(current) ? current : available[0] || current)
      }
    })
    .catch(() => {})
else inventory().catch(() => {})
performance.mark('controls-ready')

if (
  $('#live').getContext('webgl2', {
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  })
) {
  import('./live/stage.js')
    .then(async ({ perform }) => {
      live = await perform({ music, state: () => state, current: () => current, select, fallback })
    })
    .catch(fallback)
} else fallback('WebGL2')
