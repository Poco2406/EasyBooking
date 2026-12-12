import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { getSession, register, signIn, signOut } from './api'
import type { Account } from './api'
import Toast from './Toast'
import type { ToastMessage } from './Toast'
import SallesEtReservations from './salle-reservation'
import './App.css'

function passwordCriteria(value: string) {
  return [
    { label: '8 caractères minimum', valid: value.length >= 8 },
    { label: 'Une lettre majuscule', valid: /[A-Z]/.test(value) },
    { label: 'Une lettre minuscule', valid: /[a-z]/.test(value) },
    { label: 'Un chiffre', valid: /[0-9]/.test(value) },
  ]
}

function App() {
  const [account, setAccount] = useState<Account | null>(null)
  const [sessionReady, setSessionReady] = useState(false)
  const [registration, setRegistration] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const [pending, setPending] = useState(false)

  useEffect(() => {
    getSession().then(setAccount).catch(() => setError('Impossible de joindre le serveur.')).finally(() => setSessionReady(true))
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 5000)
    return () => window.clearTimeout(timer)
  }, [toast])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const fields = new FormData(event.currentTarget)
    const name = String(fields.get('name') ?? '').trim()
    const address = email.trim().toLowerCase()
    const password = String(fields.get('password') ?? '')
    setError('')
    setToast(null)

    if (registration && !name) {
      setError('Saisis ton nom.')
      return
    }
    if (registration && !passwordCriteria(password).every((criterion) => criterion.valid)) {
      setError('Ton mot de passe ne respecte pas encore tous les critères.')
      return
    }

    setPending(true)
    try {
      if (registration) {
        const newAccount = await register(name, address, password)
        setAccount(newAccount)
        setToast({ tone: 'success', message: `Bienvenue, ${newAccount.name} ! Ton compte est créé.` })
      } else {
        const signedInAccount = await signIn(address, password)
        setAccount(signedInAccount)
        setToast({ tone: 'success', message: `Bon retour, ${signedInAccount.name} !` })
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
    setToast(null)
    setPassword('')
  }

  function logout() {
    const name = account?.name
    signOut().then(() => {
      setAccount(null)
      setToast({ tone: 'farewell', message: `Au revoir, ${name} ! À bientôt.` })
    }).catch((reason: unknown) =>
      setError(reason instanceof Error ? reason.message : 'La déconnexion a échoué.'),
    )
  }

  if (!sessionReady) return <main className="page"><p role="status">Chargement…</p></main>
  if (account) return <><Toast toast={toast} onDismiss={() => setToast(null)} /><SallesEtReservations account={account} onLogout={logout} /></>

  const criteria = passwordCriteria(password)
  const passwordIsValid = criteria.every((criterion) => criterion.valid)

  return (
    <>
      <Toast toast={toast} onDismiss={() => setToast(null)} />
      <main className="page">
        <section className="card" aria-labelledby="page-title">
          <p className="brand">EasyBooking</p>
          <h1 id="page-title">
            {registration ? 'Créer un compte' : 'Connexion'}
          </h1>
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
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete={registration ? 'new-password' : 'current-password'}
                aria-describedby={registration ? 'password-hint password-requirements' : undefined} />
            </label>
            {registration && (
              <div className="password-help">
                <small id="password-hint">Le mot de passe doit respecter ces critères :</small>
                <ul id="password-requirements" className="password-checklist" aria-label="Critères du mot de passe" aria-live="polite">
                  {criteria.map(({ label, valid }) => (
                    <li key={label} className={valid ? 'is-valid' : 'is-pending'}>
                      <span className="password-check" aria-hidden="true">{valid ? '✓' : '○'}</span>
                      {label}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {error && <p className="error" role="alert">{error}</p>}
            <button type="submit" disabled={pending || (registration && !passwordIsValid)}>
              {registration ? 'Créer mon compte' : 'Se connecter'}
            </button>
          </form>
          <button type="button" className="link" onClick={changeForm} disabled={pending}>
            {registration ? 'Déjà un compte ? Se connecter' : 'Créer un compte'}
          </button>
          <p className="muted demo">Connecte-toi pour réserver ton séjour.</p>
        </section>
      </main>
    </>
  )
}

export default App
