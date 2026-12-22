import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads'
import { boxOfficeServer } from '../server.mjs'

const address = (server) => 'http://127.0.0.1:' + server.address().port
const route = (id) => '/api/shows/' + id
const claims = (id) => route(id) + '/reservations'
const post = (body) => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

async function call(url, body) {
  const res = await fetch(url, body ? post(body) : {})
  return { status: res.status, ...(await res.json()) }
}

async function show(base) {
  const result = await call(base + '/api/shows', {})
  assert.equal(result.status, 201)
  assert.ok(result.showId)
  return result.showId
}

if (!isMainThread) {
  // Independent connection and event loop. Both workers use the same file.
  const server = boxOfficeServer(workerData)
  server.listen(0, '127.0.0.1', () => parentPort.postMessage(address(server)))
  parentPort.once('message', () => server.close())
} else {
  test('Local box office', async (t) => {
    const folder = mkdtempSync(join(tmpdir(), 'last-seat-'))
    const workers = new Set()
    async function start() {
      const worker = new Worker(new URL(import.meta.url), { workerData: join(folder, 'test.sqlite') })
      workers.add(worker)
      const [url] = await once(worker, 'message')
      return url
    }
    async function stopAll() {
      await Promise.all(
        [...workers].map(async (worker) => {
          const stopped = once(worker, 'exit')
          worker.postMessage('stop')
          await stopped
          workers.delete(worker)
        }),
      )
    }
    t.after(async () => {
      await stopAll()
      rmSync(folder, { recursive: true, force: true })
    })
    let left = await start()
    let right = await start()

    await t.test('Two clients race for F9 across separate servers, loser can choose A3', async () => {
      for (let run = 0; run < 20; run++) {
        const id = await show(left)
        const urls = [left + claims(id), right + claims(id)]
        const requests = urls.map(() => ({ seat: 'F9', key: randomUUID() }))
        const both = await Promise.all(urls.map((url, i) => call(url, requests[i])))
        const win = both.findIndex((r) => r.status === 201)
        assert.notEqual(win, -1)
        const lose = 1 - win
        assert.deepEqual(both[lose], { status: 409, error: 'sold' })
        assert.deepEqual(await call(urls[lose], requests[lose]), both[lose])
        assert.deepEqual(await call(urls[win], requests[win]), {
          status: 200,
          ticket: both[win].ticket,
        })
        assert.deepEqual(await call(right + route(id)), { status: 200, available: ['A3'] })
        assert.deepEqual(await call(urls[lose], { ...requests[lose], seat: 'A3' }), {
          status: 409,
          error: 'conflict',
        })
        const alt = await call(urls[lose], { seat: 'A3', key: randomUUID() })
        assert.equal(alt.status, 201)
        assert.equal(alt.ticket.price, 48)
        assert.deepEqual((await call(left + route(id))).available, [])
      }
    })

    await t.test('Simultaneous duplicate requests issue one ticket and one replay', async () => {
      const id = await show(right)
      const request = { key: randomUUID(), seat: 'A3' }
      const both = await Promise.all([left, right].map((base) => call(base + claims(id), request)))
      assert.deepEqual(both.map((r) => r.status).sort(), [200, 201])
      assert.ok(both[0].ticket.id)
      assert.deepEqual(both[0].ticket, both[1].ticket)
    })

    await t.test(
      'Commit succeeds, proxy drops response, retry after restart recovers exact ticket',
      async (t) => {
        const id = await show(left)
        const request = { key: randomUUID(), seat: 'F9' }
        let original
        // Fault is only in this test. The browser-facing socket is severed after
        // the downstream response arrives and before its first byte is forwarded.
        const proxy = createServer(async (req, res) => {
          let raw = ''
          for await (const chunk of req) raw += chunk
          original = await call(left + req.url, JSON.parse(raw))
          res.destroy()
        })
        proxy.listen(0, '127.0.0.1')
        await once(proxy, 'listening')
        t.after(() => proxy.close())
        await assert.rejects(call(address(proxy) + claims(id), request), /fetch failed/)
        assert.equal(original.status, 201)
        assert.equal(original.ticket.seat, 'F9')
        assert.equal(original.ticket.price, 36)
        assert.ok(original.ticket.id)
        await stopAll()
        left = await start()
        right = await start()
        const replay = await call(right + claims(id), request)
        assert.deepEqual(replay, { status: 200, ticket: original.ticket })
        assert.deepEqual((await call(left + route(id))).available, ['A3'])
        assert.deepEqual(await call(left + claims(id), { ...request, seat: 'A3' }), {
          status: 409,
          error: 'conflict',
        })
        assert.deepEqual(await call(left + claims(id), request), replay)
      },
    )

    await t.test('New session preserves other shows and protects request identity', async () => {
      const id = await show(left)
      const body = { seat: 'A3', key: randomUUID() }
      const first = await call(right + claims(id), body)
      const fresh = await show(right)
      assert.notEqual(id, fresh)
      assert.deepEqual(await call(left + claims(fresh), body), { status: 409, error: 'conflict' })
      assert.deepEqual((await call(left + route(fresh))).available, ['A3', 'F9'])
      const other = await call(left + claims(fresh), { ...body, key: randomUUID() })
      assert.notEqual(other.ticket.id, first.ticket.id)
      assert.deepEqual((await call(left + route(id))).available, ['F9'])
      assert.deepEqual((await call(right + claims(id), body)).ticket, first.ticket)
    })

    await t.test(
      'Invalid inputs, forged prices, cross-site posts and private files are rejected',
      async () => {
        const id = await show(left)
        const body = { seat: 'A3', key: randomUUID() }
        for (const invalid of [
          { ...body, price: 0 },
          { ...body, seat: 'Z1' },
          { ...body, key: 'x' },
          {},
        ]) {
          assert.equal((await call(left + claims(id), invalid)).status, 400)
        }
        assert.equal((await call(left + claims(randomUUID()), body)).status, 404)
        assert.equal((await call(left + route(id), {})).status, 405)
        const crossSite = post(body)
        crossSite.headers.Origin = 'https://example.org'
        assert.equal((await fetch(left + claims(id), crossSite)).status, 403)
        assert.deepEqual((await call(left + route(id))).available, ['A3', 'F9'])
        assert.equal((await fetch(left + '/server.mjs')).status, 404)
        assert.equal((await fetch(left + '/private/booking/box-office.sqlite')).status, 404)
        const part = await fetch(left + '/room.js', { headers: { Range: 'bytes=4-9' } })
        assert.equal(part.status, 206)
        assert.equal((await part.arrayBuffer()).byteLength, 6)
      },
    )
  })
}
