import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { seats } from '../../public/room.js'

const seatIds = Object.keys(seats).sort()

// No inventory reset. A new performance gets a new namespace, and its
// creation cannot affect outstanding tickets or recovery on an old one.
export function openBoxOffice(path) {
  const db = new DatabaseSync(path)
  db.exec(`
    PRAGMA busy_timeout = 4000;
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = FULL;
    CREATE TABLE IF NOT EXISTS shows (
      id TEXT PRIMARY KEY
    ) STRICT;
    CREATE TABLE IF NOT EXISTS attempts (
      request_key TEXT PRIMARY KEY,
      show_id TEXT NOT NULL REFERENCES shows(id),
      seat TEXT NOT NULL,
      ticket_id TEXT UNIQUE,
      price INTEGER,
      CHECK ((ticket_id IS NULL) = (price IS NULL))
    ) STRICT;
    CREATE UNIQUE INDEX IF NOT EXISTS one_ticket_per_seat
      ON attempts (show_id, seat) WHERE ticket_id IS NOT NULL;
  `)
  const insertShow = db.prepare('INSERT INTO shows (id) VALUES (?)')
  const showExists = db.prepare('SELECT 1 FROM shows WHERE id = ?')
  const booked = db.prepare('SELECT seat FROM attempts WHERE show_id = ? AND ticket_id IS NOT NULL')
  const byKey = db.prepare(
    'SELECT show_id, seat, ticket_id, price FROM attempts WHERE request_key = ?',
  )
  const claim = db.prepare(`
    INSERT INTO attempts (request_key, show_id, seat, ticket_id, price) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (show_id, seat) WHERE ticket_id IS NOT NULL DO NOTHING
  `)
  // Remember the losing request too. Choosing the alternative seat is a
  // new decision that must have its own key.
  const sold = db.prepare('INSERT INTO attempts (request_key, show_id, seat) VALUES (?, ?, ?)')

  function issue(showId, key, seat) {
    const previous = byKey.get(key)
    if (previous) {
      if (previous.show_id !== showId || previous.seat !== seat) {
        return { status: 409, error: 'conflict' }
      }
      if (!previous.ticket_id) return { status: 409, error: 'sold' }
      return { status: 200, ticket: { id: previous.ticket_id, seat, price: previous.price } }
    }
    if (!showExists.get(showId)) return { status: 404, error: 'missing' }
    const ticket = { id: randomUUID(), seat, price: seats[seat].price }
    if (claim.run(key, showId, seat, ticket.id, ticket.price).changes === 1) {
      return { status: 201, ticket }
    }
    sold.run(key, showId, seat)
    return { status: 409, error: 'sold' }
  }

  return {
    createShow() {
      const showId = randomUUID()
      insertShow.run(showId)
      return { status: 201, showId }
    },
    availability(showId) {
      if (!showExists.get(showId)) return { status: 404, error: 'missing' }
      const taken = new Set(booked.all(showId).map((row) => row.seat))
      return { status: 200, available: seatIds.filter((seat) => !taken.has(seat)) }
    },
    reserve(showId, key, seat) {
      if (!seatIds.includes(seat)) return { status: 400, error: 'invalid' }
      // Lock before checking the key, including across separate processes.
      // A reply is sent only after SQLite has made the outcome durable.
      db.exec('BEGIN IMMEDIATE')
      try {
        const result = issue(showId, key, seat)
        db.exec('COMMIT')
        return result
      } catch (err) {
        if (db.isTransaction) db.exec('ROLLBACK')
        throw err
      }
    },
    close: () => db.close(),
  }
}
