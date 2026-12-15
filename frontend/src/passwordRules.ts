export type PasswordCriterion = { id: string; label: string; valid: boolean }

export function getPasswordCriteria(value: string): PasswordCriterion[] {
  return [
    { id: 'length', label: '8 caractères minimum', valid: value.length >= 8 },
    { id: 'uppercase', label: 'Une lettre majuscule', valid: /[A-Z]/.test(value) },
    { id: 'lowercase', label: 'Une lettre minuscule', valid: /[a-z]/.test(value) },
    { id: 'number', label: 'Un chiffre', valid: /[0-9]/.test(value) },
  ]
}

export function isPasswordValid(value: string) {
  return getPasswordCriteria(value).every((criterion) => criterion.valid)
}
