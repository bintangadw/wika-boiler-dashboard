import { useState } from 'react'
import logo from '../assets/logo_wika_beton_baru-removebg-preview.png'
import { startSession } from '../session'

export default function LoginPage({ onLogin, expired, plc }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(expired ? 'Sesi berakhir. Silakan masuk kembali.' : '')

  async function enter(credentials) {
    if (pending) return
    setPending(true)
    setError('')
    try {
      onLogin(await startSession(credentials))
    } catch (err) {
      setError(err.message)
      setPending(false)
    }
  }

  function login(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    enter({ username: form.get('username'), password: form.get('password') })
  }

  return (
    <main className="dashboard login-screen">
      <section className="panel login-panel" aria-labelledby="login-title">
        <img src={logo} alt="WIKA Beton" />
        <h1 id="login-title">Water Heater <span>{plc.line}</span></h1>
        <form onSubmit={login}>
          <label>Username
            <input required name="username" autoComplete="username" maxLength={255} autoCapitalize="none" />
          </label>
          <label>Password
            <input required type="password" name="password" autoComplete="current-password" maxLength={1024} />
          </label>
          {error && <p role="alert" className="danger">{error}</p>}
          <button type="submit" className="action primary" disabled={pending}>
            {pending ? 'Memeriksa akun…' : 'Login'}
          </button>
        </form>
      </section>
    </main>
  )
}
