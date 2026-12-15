export const rooms = [
  { id: 'atlas', name: 'Atlas', capacity: 4, equipment: ['Écran', 'Tableau blanc'] },
  { id: 'rivoli', name: 'Rivoli', capacity: 8, equipment: ['Écran', 'Visioconférence'] },
  { id: 'opera', name: 'Opéra', capacity: 12, equipment: ['Vidéoprojecteur', 'Tableau blanc'] },
  { id: 'bastille', name: 'Bastille', capacity: 16, equipment: ['Visioconférence', 'Vidéoprojecteur'] },
]

export const slots = ['09:00', '10:00', '11:00', '14:00', '15:00', '16:00']

export type Selection = { roomId: string; date: string; start: string }
export type Booking = Selection & { id: string; email: string; cancelled: boolean }

const storageKey = 'easybooking.demo.bookings'

export function localDate(now = new Date()) {
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

export function startsInFuture(selection: Selection, now = new Date()) {
  return new Date(`${selection.date}T${selection.start}`).getTime() > now.getTime()
}

export function isAvailable(selection: Selection, bookings: Booking[], now = new Date()) {
  return startsInFuture(selection, now) && !bookings.some((booking) =>
    !booking.cancelled && booking.roomId === selection.roomId &&
    booking.date === selection.date && booking.start === selection.start,
  )
}

export function readBookings(): Booking[] {
  return JSON.parse(localStorage.getItem(storageKey) ?? '[]')
}

export function reserve(email: string, selection: Selection) {
  const bookings = readBookings()
  if (!rooms.some((room) => room.id === selection.roomId) ||
      !slots.includes(selection.start) || !isAvailable(selection, bookings)) {
    throw new Error('Ce créneau est indisponible. Choisis un autre horaire.')
  }

  const booking = { ...selection, id: crypto.randomUUID(), email, cancelled: false }
  localStorage.setItem(storageKey, JSON.stringify([...bookings, booking]))
}

export function cancelBooking(email: string, id: string) {
  const bookings = readBookings()
  const booking = bookings.find((item) => item.id === id && item.email === email)
  if (!booking || booking.cancelled || !startsInFuture(booking)) {
    throw new Error('Cette réservation ne peut plus être annulée.')
  }

  localStorage.setItem(storageKey, JSON.stringify(bookings.map((item) =>
    item.id === id ? { ...item, cancelled: true } : item,
  )))
}
