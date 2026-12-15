import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getPasswordCriteria, isPasswordValid } from '../src/passwordRules.ts'

test('requires a minimum length, uppercase, lowercase, and number', () => {
  assert.deepEqual(getPasswordCriteria('').map(({ valid }) => valid), [false, false, false, false])
  assert.equal(isPasswordValid('short1A'), false)
  assert.equal(isPasswordValid('longpassword1'), false)
  assert.equal(isPasswordValid('LONGPASSWORD1'), false)
  assert.equal(isPasswordValid('Longpassword'), false)
  assert.equal(isPasswordValid('Longpass1'), true)
})

test('reports each password rule independently as the user types', () => {
  assert.deepEqual(getPasswordCriteria('Longpass'), [
    { id: 'length', label: '8 caractères minimum', valid: true },
    { id: 'uppercase', label: 'Une lettre majuscule', valid: true },
    { id: 'lowercase', label: 'Une lettre minuscule', valid: true },
    { id: 'number', label: 'Un chiffre', valid: false },
  ])
})
