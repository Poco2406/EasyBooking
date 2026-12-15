import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { cancelBooking, isAvailable, localDate, readBookings, reserve } from '../src/localReservations.ts'

const future = new Date()
future.setDate(future.getDate() + 1)
const selection = { roomId: 'atlas', date: localDate(future), start: '09:00' }
const owner = 'camille@example.test'
const otherUser = 'alex@example.test'

beforeEach(() => {
  const values = new Map()
  globalThis.localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  }
})

test('stores a reservation and blocks a second account from taking the same slot', () => {
  reserve(owner, selection)
  assert.equal(readBookings()[0].email, owner)
  assert.equal(isAvailable(selection, readBookings()), false)
  assert.throws(() => reserve(otherUser, selection), /indisponible/)
})

test('only the owner can cancel, and cancellation frees the slot', () => {
  reserve(owner, selection)
  const [{ id }] = readBookings()
  assert.throws(() => cancelBooking(otherUser, id), /annulée/)
  cancelBooking(owner, id)
  assert.equal(readBookings()[0].cancelled, true)
  assert.equal(isAvailable(selection, readBookings()), true)
  reserve(otherUser, selection)
  assert.equal(readBookings().length, 2)
})

test('rejects past slots and unknown rooms or hours', () => {
  assert.throws(() => reserve(owner, { ...selection, date: '2000-01-01' }), /indisponible/)
  assert.throws(() => reserve(owner, { ...selection, roomId: 'unknown' }), /indisponible/)
  assert.throws(() => reserve(owner, { ...selection, start: '09:30' }), /indisponible/)
  assert.deepEqual(readBookings(), [])
})
