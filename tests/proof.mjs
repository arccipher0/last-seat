// Render the results of a fresh run. Only the test client can drop a reply.
import { chromium } from 'playwright'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { boxOfficeServer } from '../server.mjs'
const folder = 'private/cuts/engineering'
mkdirSync(folder, { recursive: true })
const server = boxOfficeServer(':memory:')
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const origin = 'http://127.0.0.1:' + server.address().port
const browser = await chromium.launch({ channel: 'chrome' })
const a = await browser.newPage(),
  b = await browser.newPage()
const screen = await browser.newPage({ viewport: { width: 1440, height: 810 } })
const endpoint = origin + '/api/shows'
const show = async () => (await (await a.request.post(endpoint, { data: {} })).json()).showId
const book = (p, id, key, seat) =>
  p.request.post(endpoint + '/' + id + '/reservations', { data: { key, seat } })
let clips = ['ffconcat version 1.0']
const lines = []
async function result(title, step, what, status, detail, conclusion, duration) {
  lines.push({ what, status, detail })
  await screen.evaluate(
    ({ title, step, lines, conclusion }) => {
      document.querySelector('h1').textContent = title
      document.querySelector('small').textContent = step
      document.querySelector('footer').textContent = conclusion
      const tbody = document.querySelector('tbody')
      tbody.replaceChildren()
      for (const line of lines) {
        const tr = tbody.insertRow()
        for (const value of Object.values(line)) tr.insertCell().textContent = value
      }
    },
    { title, step, lines, conclusion },
  )
  await screen.evaluate(() => document.fonts.ready)
  const name = String(clips.length) + '.png'
  await screen.screenshot({ path: folder + '/' + name })
  clips.push('file ' + name, 'duration ' + duration)
  console.log(what, status, detail)
}
try {
  await screen.goto(origin)
  await screen.setContent(`<!doctype html><link rel="stylesheet" href="/style.css">
 <style>
 body{background:linear-gradient(120deg,#130d0a,#21130d);padding:64px 92px;height:100vh}
 header{padding:0;color:var(--gold);border-bottom:1px solid #85634a;padding-bottom:29px}
 small{font:600 17px DM;letter-spacing:3px}h1{font-size:80px;margin:55px 0 45px;letter-spacing:-.04em;word-spacing:0}
 table{width:100%;border-collapse:collapse;font-size:27px;font-weight:400;text-align:left}
 th{text-transform:uppercase;letter-spacing:.18em;font-weight:500;font-size:16px;color:#dfc79f;padding-bottom:15px}
 td{border-top:1px solid #664531;padding:20px 0}
 tr>*:nth-child(1){width:35%}tr>*:nth-child(2){width:27%}td:nth-child(2){color:var(--gold);font:24px Menlo,monospace}
 footer{position:absolute;bottom:64px;font:italic 39px Recital;padding:0}
 </style><header><div class="brand"><img src="/mark.svg">Last Seat</div><small></small></header>
 <h1></h1><table><thead><tr><th>Request</th><th>HTTP result</th><th>Box office</th></tr></thead><tbody></tbody></table><footer></footer>`)
  const id = await show()
  const replies = await Promise.all([a, b].map((p) => book(p, id, randomUUID(), 'F9')))
  assert.deepEqual(replies.map((r) => r.status()).sort(), [201, 409])
  const first = 'Two buyers choose F9',
    step = '01   /   SEAT RACE'
  const winner = replies.findIndex((r) => r.status() === 201)
  const won = (await replies[winner].json()).ticket
  assert.equal((await replies[1 - winner].json()).error, 'sold')
  const remaining = await (await a.request.get(endpoint + '/' + id)).json()
  assert.deepEqual(remaining.available, ['A3'])
  await result(
    first,
    step,
    'Client ' + 'AB'[winner] + '   /   F9',
    '201 Created',
    'Ticket ' + won.id.slice(0, 8).toUpperCase(),
    'Two independent clients submitted at the same time.',
    2,
  )
  await result(
    first,
    step,
    'Client ' + 'BA'[winner] + '   /   F9',
    '409 Sold',
    'No second ticket',
    'One ticket was issued for F9.',
    2.5,
  )
  await result(
    first,
    step,
    'Check inventory',
    '200 OK',
    'A3 available',
    'The other buyer can still choose A3.',
    2.8,
  )
  lines.length = 0
  const second = 'A reply goes missing',
    phase = '02   /   RECOVERY'
  const showId = await show(),
    key = randomUUID()
  let committed
  await b.goto(origin)
  await b.route('**/reservations', async (route) => {
    const reply = await route.fetch()
    assert.equal(reply.status(), 201)
    committed = (await reply.json()).ticket
    await route.abort()
  })
  const lost = await b.evaluate(
    async ({ showId, key }) => {
      try {
        await fetch('/api/shows/' + showId + '/reservations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key, seat: 'A3' }),
        })
        return false
      } catch {
        return true
      }
    },
    { showId, key },
  )
  assert(lost && committed)
  const serial = 'Ticket ' + committed.id.slice(0, 8).toUpperCase()
  await result(
    second,
    phase,
    'Book A3',
    '201 Created',
    serial,
    'The test drops the reply after the database commits.',
    3.2,
  )
  const replay = await book(b, showId, key, 'A3')
  assert.equal(replay.status(), 200)
  assert.deepEqual((await replay.json()).ticket, committed)
  await result(
    second,
    phase,
    'Retry with same key',
    '200 OK',
    serial,
    'The original ticket comes back with the same ID.',
    3.3,
  )
  const conflict = await book(b, showId, key, 'F9')
  assert.equal(conflict.status(), 409)
  assert.deepEqual((await (await a.request.get(endpoint + '/' + showId)).json()).available, ['F9'])
  await result(
    second,
    phase,
    'Same key, now F9',
    '409 Conflict',
    'A3 preserved, F9 available',
    'Changing the seat requires a new request key.',
    3.5,
  )
  clips.push(clips.at(-2))
  writeFileSync(folder + '/results.txt', clips.join('\n'))
  execFileSync(
    'ffmpeg',
    [
      '-loglevel',
      'error',
      '-y',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      'results.txt',
      '-vf',
      'fps=30,format=yuv420p',
      '-an',
      '-c:v',
      'libx264',
      '-crf',
      '15',
      '-movflags',
      '+faststart',
      '../Box-office.mp4',
    ],
    { cwd: folder },
  )
} finally {
  await browser.close()
  server.close()
}
