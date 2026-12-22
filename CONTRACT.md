# Private box office

Run `npm start` with Node 22.13 or newer. The server binds to `127.0.0.1:4173`. Only the public directory and these endpoints are served. JSON requests require the application/json content type.

| Request | Body | Outcome |
| --- | --- | --- |
| POST /api/shows | {} | New isolated show ID |
| GET /api/shows/{showId} | — | Available seats |
| POST /api/shows/{showId}/reservations | {"seat":"A3","key":"a new UUID"} | 201 with ticket, 200 with original ticket on retry, 409 if sold or a key was reused for another request |

The server supplies ticket ID, seat and all-in demo price. A3 is $48 with two steps. F9 is $36 and step-free. The event is fictional. The client saves the show ID and any unresolved request before confirming. An ambiguous result keeps the request key. Try again opens a new show without resetting another session.

[Storage](src/booking/store.mjs) • [Automated races and recovery](tests/booking.test.mjs) • [Browser recovery](tests/browser.mjs)
