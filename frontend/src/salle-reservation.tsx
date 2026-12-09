import { useEffect, useState } from 'react'
import type { Account } from './localAuth'
import {
  cancelBooking, isAvailable, localDate, readBookings, reserve, rooms, slots, startsInFuture,
} from './localReservations'
import type { Selection } from './localReservations'
import './salle-reservation.css'

const equipmentOptions = [...new Set(rooms.flatMap((room) => room.equipment))]
const dateFormatter = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' })

function formatDate(date: string) {
  return dateFormatter.format(new Date(`${date}T12:00`))
}

function formatSlot(start: string) {
  const endHour = String(Number(start.slice(0, 2)) + 1).padStart(2, '0')
  return `${start} – ${endHour}:00`
}

export default function SallesEtReservations({ account, onLogout }: { account: Account; onLogout: () => void }) {
  const [page, setPage] = useState<'rooms' | 'history'>('rooms')
  const [bookings, setBookings] = useState(readBookings)
  const [date, setDate] = useState(localDate)
  const [capacity, setCapacity] = useState(0)
  const [equipment, setEquipment] = useState('')
  const [roomId, setRoomId] = useState('')
  const [start, setStart] = useState('')
  const [confirmation, setConfirmation] = useState<Selection | null>(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [cancelId, setCancelId] = useState('')

  useEffect(() => {
    function refresh() { setBookings(readBookings()) }
    window.addEventListener('storage', refresh)
    return () => window.removeEventListener('storage', refresh)
  }, [])

  const visibleRooms = rooms.filter((room) =>
    room.capacity >= capacity && (!equipment || room.equipment.includes(equipment)),
  )
  const selectedRoom = rooms.find((room) => room.id === roomId)
  const availableSlots = slots.filter((slot) => isAvailable({ roomId, date, start: slot }, bookings))
  const myBookings = bookings.filter((booking) => booking.email === account.email)
  const upcoming = myBookings.filter((booking) => !booking.cancelled && startsInFuture(booking))
  const past = myBookings.filter((booking) => booking.cancelled || !startsInFuture(booking))
  const groups = [
    { title: 'À venir', items: upcoming.toSorted((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`)) },
    { title: 'Passées et annulées', items: past.toSorted((a, b) => `${b.date}${b.start}`.localeCompare(`${a.date}${a.start}`)) },
  ]

  function navigate(next: 'rooms' | 'history') {
    setPage(next)
    setNotice('')
    setError('')
    setConfirmation(null)
    setCancelId('')
  }

  function confirmBooking(selection: Selection) {
    setError('')
    setNotice('')
    try {
      reserve(account.email, selection)
      navigate('history')
      setRoomId('')
      setStart('')
      setNotice('Réservation confirmée.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'La réservation a échoué.')
    } finally {
      setBookings(readBookings())
      setConfirmation(null)
    }
  }

  function confirmCancellation(id: string) {
    setNotice('')
    setError('')
    try {
      cancelBooking(account.email, id)
      setNotice('Réservation annulée. Le créneau est à nouveau disponible.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'L’annulation a échoué.')
    } finally {
      setBookings(readBookings())
      setCancelId('')
    }
  }

  return (
    <div className="workspace">
      <header className="workspace-header">
        <p className="brand">EasyBooking</p>
        <nav aria-label="Navigation principale">
          <button type="button" aria-current={page === 'rooms' ? 'page' : undefined} onClick={() => navigate('rooms')}>Salles</button>
          <button type="button" aria-current={page === 'history' ? 'page' : undefined} onClick={() => navigate('history')}>Mes réservations</button>
        </nav>
        <div className="workspace-account">
          <span>{account.name}</span>
          <button type="button" className="secondary" onClick={onLogout}>Se déconnecter</button>
        </div>
      </header>

      <main className="workspace-main">
        <h1>{page === 'rooms' ? 'Trouver une salle' : 'Mes réservations'}</h1>
        {notice && <p className="notice" role="status">{notice}</p>}
        {error && <p className="error" role="alert">{error}</p>}
        {page === 'rooms' ? (
          <>
            <div className="filters">
              <label>
                Date
                <input type="date" min={localDate()} value={date} required onChange={(event) => {
                  setDate(event.target.value)
                  setStart('')
                  setConfirmation(null)
                }} />
              </label>
              <label>
                Capacité minimale
                <select value={capacity} onChange={(event) => setCapacity(Number(event.target.value))}>
                  <option value="0">Toutes les capacités</option>
                  {[4, 8, 12, 16].map((size) => <option key={size} value={size}>{size} personnes</option>)}
                </select>
              </label>
              <label>
                Équipement
                <select value={equipment} onChange={(event) => setEquipment(event.target.value)}>
                  <option value="">Tous les équipements</option>
                  {equipmentOptions.map((option) => <option key={option}>{option}</option>)}
                </select>
              </label>
            </div>

            <div className="rooms-grid">
              {visibleRooms.map((room) => {
                const free = slots.filter((slot) => isAvailable({ roomId: room.id, date, start: slot }, bookings)).length
                return (
                  <article className="room-card" key={room.id}>
                    <h2>{room.name}</h2>
                    <p className="muted">{room.capacity} personnes</p>
                    <ul className="equipment">{room.equipment.map((item) => <li key={item}>{item}</li>)}</ul>
                    <p className={free ? 'available' : 'muted'}>{free ? `${free} créneau${free > 1 ? 'x' : ''} libre${free > 1 ? 's' : ''}` : 'Aucun créneau libre'}</p>
                    <button type="button" disabled={!free} aria-expanded={roomId === room.id} aria-controls={roomId === room.id ? 'booking-form' : undefined}
                      aria-label={`Choisir un créneau pour ${room.name}`} onClick={() => {
                        setRoomId(room.id)
                        setStart('')
                        setConfirmation(null)
                        setError('')
                      }}>Choisir un créneau</button>
                    {roomId === room.id && selectedRoom && (
                      <div id="booking-form" className="booking-form">
                        {confirmation ? (
                          <section aria-label="Confirmation de la réservation">
                            <h3>Confirmer la réservation</h3>
                            <p>{selectedRoom.name}, le {formatDate(confirmation.date)}, {formatSlot(confirmation.start)}</p>
                            <div className="actions">
                              <button type="button" onClick={() => confirmBooking(confirmation)}>Confirmer</button>
                              <button type="button" className="secondary" onClick={() => setConfirmation(null)}>Modifier</button>
                            </div>
                          </section>
                        ) : (
                          <form onSubmit={(event) => {
                            event.preventDefault()
                            if (availableSlots.includes(start)) setConfirmation({ roomId, date, start })
                          }}>
                            <label>
                              Créneau
                              <select required value={start} onChange={(event) => setStart(event.target.value)}>
                                <option value="">Sélectionner un horaire</option>
                                {availableSlots.map((slot) => <option key={slot} value={slot}>{formatSlot(slot)}</option>)}
                              </select>
                            </label>
                            <button type="submit" disabled={!availableSlots.includes(start)}>Continuer</button>
                          </form>
                        )}
                      </div>
                    )}
                  </article>
                )
              })}
            </div>
            {!visibleRooms.length && <p className="empty">Aucune salle ne correspond à ces filtres.</p>}
          </>
        ) : groups.map(({ title, items }) => (
          <section className="history-group" key={title}>
            <h2>{title}</h2>
            {items.length ? (
              <ul className="booking-list">
                {items.map((booking) => (
                  <li className="booking-row" key={booking.id}>
                    <div>
                      <strong>{rooms.find((room) => room.id === booking.roomId)?.name ?? booking.roomId}</strong>
                      <p className="muted">{formatDate(booking.date)} · {formatSlot(booking.start)}</p>
                      {booking.cancelled && <span className="muted">Annulée</span>}
                    </div>
                    {title === 'À venir' && (cancelId === booking.id ? (
                      <div className="actions">
                        <button type="button" className="danger" onClick={() => confirmCancellation(booking.id)}>Confirmer l’annulation</button>
                        <button type="button" className="secondary" onClick={() => setCancelId('')}>Garder</button>
                      </div>
                    ) : (
                      <button type="button" className="secondary" onClick={() => setCancelId(booking.id)}>Annuler</button>
                    ))}
                  </li>
                ))}
              </ul>
            ) : <p className="empty">Aucune réservation.</p>}
          </section>
        ))}
      </main>
    </div>
  )
}
