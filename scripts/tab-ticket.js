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
