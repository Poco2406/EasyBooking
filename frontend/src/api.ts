const defaultApiBase = `http://${window.location.hostname || 'localhost'}:3000/api`
const apiBase = `${import.meta.env.VITE_API_URL ?? defaultApiBase}`.replace(/\/$/, '')

type ApiResponse<T> = { success: boolean; data: T; message?: string }
class ApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${apiBase}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...init.headers,
    },
  })
  const result = await response.json().catch(() => ({})) as ApiResponse<T>
  if (!response.ok) throw new ApiError(result.message || 'La requête a échoué.', response.status)
  return result.data
}

export type Account = { id: string; name: string; email: string }
export type Room = {
  _id: string
  roomNumber: string
  name: string
  category: 'standard' | 'superior' | 'family' | 'deluxe'
  capacity: number
  pricePerNight: number
  description: string
  equipment: string[]
  image: string
}
export type Booking = {
  _id: string
  startTime: string
  endTime: string
  status: 'confirmed' | 'cancelled'
  roomId: Room | string
}

type UserData = { id: string; username: string; email: string }
function account(user: UserData): Account {
  return { id: user.id, name: user.username, email: user.email }
}

export async function getSession(): Promise<Account | null> {
  try {
    return account(await request<UserData>('/auth/me'))
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null
    throw error
  }
}

export async function signIn(email: string, password: string) {
  return account(await request<UserData>('/auth/login', {
    method: 'POST', body: JSON.stringify({ email, password }),
  }))
}

export async function register(name: string, email: string, password: string) {
  return account(await request<UserData>('/auth/register', {
    method: 'POST', body: JSON.stringify({ username: name, email, password }),
  }))
}

export async function signOut() {
  await request('/auth/logout', { method: 'POST' })
}

export async function getRooms() {
  return request<Room[]>('/rooms')
}

export async function getAvailableRooms(startTime: string, endTime: string, capacity: number, equipment: string) {
  const query = new URLSearchParams({ startTime, endTime })
  if (capacity) query.set('capacity', String(capacity))
  if (equipment) query.set('equipment', equipment)
  return request<Room[]>(`/rooms/available?${query}`)
}

export async function getBookings() {
  return request<Booking[]>('/bookings/my-bookings')
}

export async function createBooking(roomId: string, startTime: string, endTime: string) {
  return request<Booking>('/bookings', {
    method: 'POST', body: JSON.stringify({ roomId, startTime, endTime }),
  })
}

export async function cancelBooking(id: string) {
  return request<Booking>(`/bookings/${id}/cancel`, { method: 'PATCH' })
}
