export type Account = { name: string; email: string }

type StoredAccount = Account & { salt: string; digest: string }

const accountsKey = 'easybooking.demo.accounts'
const sessionKey = 'easybooking.demo.session'

function accounts(): StoredAccount[] {
  return JSON.parse(localStorage.getItem(accountsKey) ?? '[]')
}

async function passwordDigest(password: string, salt: string) {
  const bytes = new TextEncoder().encode(salt + password)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest)).join(',')
}

export function currentAccount(): Account | null {
  const email = localStorage.getItem(sessionKey)
  const account = accounts().find((item) => item.email === email)
  return account ? { name: account.name, email: account.email } : null
}

export async function register(name: string, email: string, password: string) {
  const salt = crypto.randomUUID()
  const digest = await passwordDigest(password, salt)
  const existing = accounts()

  if (existing.some((account) => account.email === email)) {
    throw new Error('Un compte existe déjà pour cette adresse e-mail.')
  }

  localStorage.setItem(accountsKey, JSON.stringify([...existing, { name, email, salt, digest }]))
}

export async function signIn(email: string, password: string): Promise<Account> {
  const account = accounts().find((item) => item.email === email)
  if (!account || account.digest !== await passwordDigest(password, account.salt)) {
    throw new Error('Adresse e-mail ou mot de passe incorrect.')
  }

  localStorage.setItem(sessionKey, account.email)
  return { name: account.name, email: account.email }
}

export function signOut() {
  localStorage.removeItem(sessionKey)
}
