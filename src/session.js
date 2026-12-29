export const api = `${location.origin}/api`

export function currentSession() {
  // Discard tokens issued by the removed guest mode.
  sessionStorage.removeItem('guestToken')
  const token = localStorage.getItem('authToken')
  const role = localStorage.getItem('userRole')
  return token && role && role !== 'guest' && localStorage.getItem('isLoggedIn') === 'true'
    ? { token, role } : null
}

export function clearSession() {
  sessionStorage.removeItem('guestToken')
  localStorage.removeItem('authToken')
  localStorage.removeItem('userRole')
  localStorage.removeItem('isLoggedIn')
}

export async function startSession(credentials) {
  let response
  try {
    response = await fetch(`${api}/login`, {
      method: 'POST', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(10000),
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(credentials),
    })
  } catch {
    throw new Error('Server tidak dapat dijangkau. Periksa koneksi dan coba lagi.')
  }
  if (response.status === 429) throw new Error('Terlalu banyak percobaan. Tunggu sebentar sebelum mencoba lagi.')
  if ([400, 401].includes(response.status)) throw new Error('Username atau password salah.')
  const data = response.ok && await response.json().catch(() => null)
  if (!data || typeof data.token !== 'string' || !data.token.trim() || typeof data.role !== 'string' ||
      !data.role || data.role === 'guest') {
    throw new Error('Sesi tidak dapat dibuat. Silakan coba lagi.')
  }
  localStorage.setItem('authToken', data.token)
  localStorage.setItem('userRole', data.role)
  localStorage.setItem('isLoggedIn', 'true')
  return data.role
}
