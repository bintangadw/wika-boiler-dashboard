import { useEffect, useState } from 'react'
import { api, currentSession } from './session'

export async function request(path, { signal, body, timeout = 15000, plcId } = {}) {
  const token = currentSession()?.token
  if (!token) throw new Error('Sesi berakhir. Silakan keluar dan masuk kembali.')
  const deadline = AbortSignal.timeout(timeout)
  let response
  try {
    const url = new URL(`${api}/${path}`)
    if (plcId) url.searchParams.set('plc', plcId)
    response = await fetch(url, {
      signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${token}`, ...(body && { 'Content-Type': 'application/json' }) },
      body: body && JSON.stringify(body),
      cache: 'no-store',
      redirect: 'error',
    })
  } catch {
    throw new Error('Server tidak dapat dijangkau. Periksa koneksi jaringan.')
  }
  if (response.status === 401) {
    if (currentSession()?.token === token) window.dispatchEvent(new Event('session-expired'))
    throw new Error('Sesi berakhir. Silakan masuk kembali.')
  }
  if (response.status === 403) throw new Error('Akun ini tidak memiliki akses.')
  if (response.status === 429) throw new Error('Terlalu banyak permintaan. Tunggu sebentar.')
  if (!response.ok) {
    const payload = await response.json().catch(() => null)
    const error = new Error(typeof payload?.error === 'string' && payload.error
      ? payload.error : 'Permintaan gagal diproses. Coba lagi nanti.')
    error.status = response.status
    throw error
  }
  if (plcId && response.headers.get('X-Dashboard-PLC') !== plcId) {
    throw new Error('Sumber PLC belum terkonfirmasi. Periksa versi backend.')
  }
  const json = await response.json().catch(() => null)
  if (!json || typeof json !== 'object') throw new Error('Format data tidak sesuai. Hubungi admin.')
  return json
}

export function numeric(value) {
  if (typeof value === 'string' && value.trim()) value = Number(value)
  return Number.isFinite(value) ? value : null
}

export function reading(value, scale, digits, offset = 0) {
  const n = numeric(value)
  return n === null ? null : +((n - offset) / scale).toFixed(digits)
}

export const levels = ['Kritis', 'Rendah', 'Maksimum']
export const number = (n, digits = 0) => n == null ? '–' : n.toLocaleString('id-ID', {
  minimumFractionDigits: digits, maximumFractionDigits: digits,
})

export async function loadRates(signal, plcId) {
  let data
  try {
    data = await request('settings', { signal, plcId })
  } catch (err) {
    if (err.status === 409) return { kwhPrice: null, gasCostRef: null, missing: true, uninitialized: true }
    throw err
  }
  const kwhPrice = numeric(data.kwh_price)
  const gasCostRef = numeric(data.gas_cost_ref)
  if ((kwhPrice !== null && kwhPrice < 0) || (gasCostRef !== null && gasCostRef < 0)) {
    throw new Error('Tarif tidak valid. Hubungi admin.')
  }
  return { kwhPrice, gasCostRef, missing: kwhPrice === null || gasCostRef === null }
}

function bit(value) {
  const n = numeric(value)
  return n === 1 ? true : n === 0 ? false : null
}

function parseLive(row) {
  const ta = bit(row.water_level_ta)
  const tb = bit(row.water_level_tb)
  const timestamp = Date.parse(row.created_at)
  return {
    timestamp: Number.isFinite(timestamp) ? timestamp : null,
    running: bit(row.sistem_run),
    temperature: reading(row.suhu, 10, 1),
    pressure: reading(row.tekanan, 160, 2, 400),
    energy: reading(row.cumulative_kwh, 400, 1),
    energyExact: numeric(row.cumulative_kwh) === null ? null : numeric(row.cumulative_kwh) / 400,
    start: reading(row.kwh_at_day_start, 400, 1),
    startExact: numeric(row.kwh_at_day_start) === null ? null : numeric(row.kwh_at_day_start) / 400,
    level: ta === true && tb === false ? 2 : ta === false && tb !== null ? Number(tb) : null,
    heaters: Array.from({ length: 10 }, (_, i) => bit(row[`heater_${i + 1}`])),
    pump: bit(row.pompa),
    alarm: bit(row.alarm_pompa),
  }
}

// One in-flight poll for the header, equipment and trend traces, including on tab changes.
const loading = { state: 'loading', samples: [] }

export function useLive(plcId) {
  const [live, setLive] = useState(loading)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    let timer
    let delay = 1000
    async function poll() {
      const started = Date.now()
      try {
        const row = await request('live', { signal, timeout: 5000, plcId })
        if (signal.aborted) return
        const data = parseLive(row)
        if (data.timestamp === null && data.temperature === null && data.pressure === null && data.running === null) {
          setLive({ plcId, state: 'empty', samples: [] })
        } else {
          const sample = { ...data, received: Date.now() }
          setLive(prev => ({
            plcId, state: 'ready', data,
            samples: prev.plcId === plcId ? [...prev.samples.filter(s => sample.received - s.received < 60000), sample] : [sample],
          }))
        }
        delay = 1000
      } catch (error) {
        if (signal.aborted) return
        setLive({ plcId, state: 'error', error: error.message, samples: [] })
        delay = Math.min(30000, delay * 2)
      }
      timer = setTimeout(poll, Math.max(0, delay - (Date.now() - started)))
    }
    poll()
    return () => { clearTimeout(timer); controller.abort() }
  }, [plcId])
  return live.plcId === plcId ? live : loading
}
