import { useState } from 'react'
import type { FormEvent } from 'react'
import { currentAccount, register, signIn, signOut } from './localAuth'
import SallesEtReservations from './salle-reservation'
import './App.css'

function App() {
  const [account, setAccount] = useState(currentAccount)
  const [registration, setRegistration] = useState(false)
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pending, setPending] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const fields = new FormData(event.currentTarget)
    const name = String(fields.get('name') ?? '').trim()
    const address = email.trim().toLowerCase()
    const password = String(fields.get('password') ?? '')
    setError('')
    setNotice('')

    if (registration && !name) {
      setError('Saisis ton nom.')
      return
    }

    setPending(true)
    try {
      if (registration) {
        await register(name, address, password)
        setRegistration(false)
        setNotice('Compte créé. Tu peux te connecter.')
      } else {
        setAccount(await signIn(address, password))
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Une erreur est survenue.')
    } finally {
      setPending(false)
    }
  }

  function changeForm() {
    setRegistration(!registration)
    setError('')
    setNotice('')
  }

  function logout() {
    signOut()
    setAccount(null)
    setNotice('Tu es déconnecté.')
  }

  if (account) return <SallesEtReservations account={account} onLogout={logout} />

  return (
    <main className="page">
      <section className="card" aria-labelledby="page-title">
        <p className="brand">EasyBooking</p>
        <h1 id="page-title">
          {registration ? 'Créer un compte' : 'Connexion'}
        </h1>
        {notice && <p className="notice" role="status">{notice}</p>}
        <form key={String(registration)} onSubmit={submit}>
          {registration && (
            <label>
              Nom
              <input name="name" autoComplete="name" required />
            </label>
          )}
          <label>
            Adresse e-mail
            <input name="email" type="email" autoComplete="email" value={email}
              onChange={(event) => setEmail(event.target.value)} required />
          </label>
          <label>
            Mot de passe
            <input name="password" type="password" required
              minLength={registration ? 8 : undefined}
              autoComplete={registration ? 'new-password' : 'current-password'}
              aria-describedby={registration ? 'password-hint' : undefined} />
          </label>
          {registration && <small id="password-hint">8 caractères minimum.</small>}
          {error && <p className="error" role="alert">{error}</p>}
          <button type="submit" disabled={pending}>
            {registration ? 'Créer mon compte' : 'Se connecter'}
          </button>
        </form>
        <button type="button" className="link" onClick={changeForm} disabled={pending}>
          {registration ? 'Déjà un compte ? Se connecter' : 'Créer un compte'}
        </button>
        <p className="muted demo">Démo locale. Utilise des identifiants fictifs.</p>
      </section>
    </main>
  )
}

export default App
