import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { currentAccount, register, signIn, signOut } from '../src/localAuth.ts'

beforeEach(() => {
  const values = new Map()
  globalThis.localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  }
})

test('registers a local account and rejects duplicate addresses', async () => {
  await register('Camille', 'camille@example.test', 'demo-password')
  await assert.rejects(register('Autre', 'camille@example.test', 'other-password'), /existe déjà/)
  assert.equal(currentAccount(), null)
})

test('rejects invalid credentials without opening a session', async () => {
  await register('Camille', 'camille@example.test', 'demo-password')
  await assert.rejects(signIn('unknown@example.test', 'demo-password'), /incorrect/)
  await assert.rejects(signIn('camille@example.test', 'wrong-password'), /incorrect/)
  assert.equal(currentAccount(), null)
})

test('restores the saved session and removes it on sign-out', async () => {
  const expected = { name: 'Camille', email: 'camille@example.test' }
  await register(expected.name, expected.email, 'demo-password')
  assert.deepEqual(await signIn(expected.email, 'demo-password'), expected)
  assert.deepEqual(currentAccount(), expected)
  signOut()
  assert.equal(currentAccount(), null)
})
