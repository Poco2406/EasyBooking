import { useEffect, useMemo, useState } from 'react'
import type { Account, Booking, Room } from './api'
import { cancelBooking, createBooking, getAvailableRooms, getBookings, getRooms } from './api'
import './salle-reservation.css'

const categoryLabels: Record<Room['category'], string> = {
  standard: 'Standard', superior: 'Supérieure', family: 'Familiale', deluxe: 'Deluxe',
}
const dateFormatter = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' })
const currencyFormatter = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })

function dateAfter(days: number) {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function displayDate(value: string) {
  return dateFormatter.format(new Date(value))
}

function bookingRoom(booking: Booking) {
  return typeof booking.roomId === 'string' ? null : booking.roomId
}

export default function SallesEtReservations({ account, onLogout }: { account: Account; onLogout: () => void }) {
  const [page, setPage] = useState<'rooms' | 'history'>('rooms')
  const [rooms, setRooms] = useState<Room[]>([])
  const [availableRooms, setAvailableRooms] = useState<Room[]>([])
  const [bookings, setBookings] = useState<Booking[]>([])
  const [checkIn, setCheckIn] = useState(dateAfter(1))
  const [checkOut, setCheckOut] = useState(dateAfter(2))
  const [capacity, setCapacity] = useState(1)
  const [equipment, setEquipment] = useState('')
  const [category, setCategory] = useState('')
  const [maxPrice, setMaxPrice] = useState('')
  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null)
  const [loading, setLoading] = useState(true)
  const [pending, setPending] = useState(true)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const equipmentOptions = useMemo(() => [...new Set(rooms.flatMap((room) => room.equipment))].sort(), [rooms])
  const datesValid = Boolean(checkIn && checkOut && checkOut > checkIn)
  const dateError = datesValid ? '' : 'La date de départ doit être après la date d’arrivée.'
  const visibleRooms = (datesValid ? availableRooms : []).filter((room) =>
    (!category || room.category === category) && (!maxPrice || room.pricePerNight <= Number(maxPrice)),
  )

  useEffect(() => {
    Promise.all([getRooms(), getBookings()]).then(([catalog, reservations]) => {
      setRooms(catalog)
      setBookings(reservations)
    }).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Le chargement a échoué.'))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    let active = true
    if (!datesValid) return () => { active = false }

    const timer = window.setTimeout(async () => {
      try {
        const available = await getAvailableRooms(
          `${checkIn}T15:00:00.000Z`, `${checkOut}T11:00:00.000Z`, capacity, equipment,
        )
        if (active) setAvailableRooms(available)
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : 'La recherche a échoué.')
      } finally {
        if (active) setPending(false)
      }
    }, 200)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [checkIn, checkOut, capacity, equipment, datesValid])

  async function confirmBooking(room: Room) {
    setPending(true)
    setError('')
    try {
      await createBooking(room._id, `${checkIn}T15:00:00.000Z`, `${checkOut}T11:00:00.000Z`)
      setNotice(`Séjour réservé : ${room.name}, du ${displayDate(checkIn)} au ${displayDate(checkOut)}.`)
      setSelectedRoom(null)
      setBookings(await getBookings())
      setAvailableRooms(await getAvailableRooms(
        `${checkIn}T15:00:00.000Z`, `${checkOut}T11:00:00.000Z`, capacity, equipment,
      ))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'La réservation a échoué.')
    } finally {
      setPending(false)
    }
  }

  async function removeBooking(booking: Booking) {
    setPending(true)
    setError('')
    try {
      await cancelBooking(booking._id)
      setBookings(await getBookings())
      setNotice('Réservation annulée.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'L’annulation a échoué.')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="workspace">
      <header className="workspace-header">
        <p className="brand">EasyBooking</p>
        <nav aria-label="Navigation principale">
          <button type="button" aria-current={page === 'rooms' ? 'page' : undefined} onClick={() => setPage('rooms')}>Chambres</button>
          <button type="button" aria-current={page === 'history' ? 'page' : undefined} onClick={() => setPage('history')}>Mes réservations</button>
        </nav>
        <div className="workspace-account">
          <span>{account.name}</span>
          <button type="button" className="secondary" onClick={onLogout}>Se déconnecter</button>
        </div>
      </header>

      <main className="workspace-main">
        <h1>{page === 'rooms' ? 'Trouver une chambre' : 'Mes réservations'}</h1>
        {notice && <p className="notice" role="status">{notice}</p>}
        {(dateError || error) && <p className="error" role="alert">{dateError || error}</p>}
        {page === 'rooms' ? (
          <>
            <div className="filters">
              <label>Arrivée<input type="date" min={dateAfter(0)} value={checkIn} required onChange={(event) => { const next = event.target.value; setCheckIn(next); setPending(Boolean(next && checkOut && checkOut > next)); setError(''); setSelectedRoom(null) }} /></label>
              <label>Départ<input type="date" min={checkIn || dateAfter(1)} value={checkOut} required onChange={(event) => { const next = event.target.value; setCheckOut(next); setPending(Boolean(checkIn && next && next > checkIn)); setError(''); setSelectedRoom(null) }} /></label>
              <label>Voyageurs<select value={capacity} onChange={(event) => { setCapacity(Number(event.target.value)); setPending(true); setError(''); setSelectedRoom(null) }}>
                {[1, 2, 3, 4].map((size) => <option key={size} value={size}>{size} personne{size > 1 ? 's' : ''}</option>)}
              </select></label>
              <label>Catégorie<select value={category} onChange={(event) => { setCategory(event.target.value); setSelectedRoom(null) }}>
                <option value="">Toutes les catégories</option>
                {Object.entries(categoryLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select></label>
              <label>Équipement<select value={equipment} onChange={(event) => { setEquipment(event.target.value); setPending(true); setError(''); setSelectedRoom(null) }}>
                <option value="">Tous les équipements</option>
                {equipmentOptions.map((item) => <option key={item} value={item}>{item}</option>)}
              </select></label>
              <label>Budget maximum par nuit<input type="number" min="0" step="10" placeholder="Sans limite" value={maxPrice} onChange={(event) => { setMaxPrice(event.target.value); setSelectedRoom(null) }} /></label>
            </div>

            {loading ? <p role="status">Chargement des chambres…</p> : (
              <>
              {pending && <p role="status">Mise à jour des chambres…</p>}
              <div className="rooms-grid">
                {visibleRooms.map((room) => (
                  <article className="room-card" key={room._id}>
                    {room.image && <img className="room-image" src={room.image} alt={room.name} />}
                    <p className="room-category">{categoryLabels[room.category]} · Chambre {room.roomNumber}</p>
                    <h2>{room.name}</h2>
                    <p className="muted">Jusqu’à {room.capacity} personnes</p>
                    <p>{room.description}</p>
                    <ul className="equipment">{room.equipment.map((item) => <li key={item}>{item}</li>)}</ul>
                    <p className="room-price"><strong>{currencyFormatter.format(room.pricePerNight)}</strong> / nuit</p>
                    {selectedRoom?._id === room._id ? (
                      <div className="booking-form">
                        <p>Confirmer du {displayDate(checkIn)} au {displayDate(checkOut)} ?</p>
                        <div className="actions">
                          <button type="button" disabled={pending} onClick={() => confirmBooking(room)}>Confirmer la réservation</button>
                          <button type="button" className="secondary" onClick={() => setSelectedRoom(null)}>Retour</button>
                        </div>
                      </div>
                    ) : <button type="button" disabled={pending} onClick={() => setSelectedRoom(room)}>Réserver</button>}
                  </article>
                ))}
              </div>
              </>
            )}
            {!loading && datesValid && !pending && !visibleRooms.length && <p className="empty">Aucune chambre disponible pour ces dates et ces critères.</p>}
          </>
        ) : (
          <section className="history-group">
            {loading ? <p role="status">Chargement des réservations…</p> : bookings.length ? (
              <ul className="booking-list">
                {bookings.map((booking) => {
                  const room = bookingRoom(booking)
                  return <li className="booking-row" key={booking._id}>
                    <div>
                      <strong>{room?.name ?? 'Chambre réservée'}{room ? ` · ${room.roomNumber}` : ''}</strong>
                      <p className="muted">{displayDate(booking.startTime)} – {displayDate(booking.endTime)}</p>
                      <span className="muted">{booking.status === 'cancelled' ? 'Annulée' : 'Confirmée'}</span>
                    </div>
                    {booking.status === 'confirmed' && new Date(booking.startTime) > new Date() &&
                      <button type="button" className="danger" disabled={pending} onClick={() => removeBooking(booking)}>Annuler</button>}
                  </li>
                })}
              </ul>
            ) : <p className="empty">Aucune réservation pour le moment.</p>}
          </section>
        )}
      </main>
    </div>
  )
}
