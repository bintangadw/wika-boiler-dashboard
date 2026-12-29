import { useEffect, useRef, useState } from 'react'
import { Download } from 'lucide-react'
import { request } from '../monitoring'

export default function ReportDownload({ title, endpoint, type, renderPdf, plc }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef(null)
  useEffect(() => () => pending.current?.abort(), [])

  async function download(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const start = form.get('start')
    const end = form.get('end')
    if (end < start) return setError('Waktu selesai harus sama atau setelah waktu mulai.')
    if (Date.parse(end) - Date.parse(start) > 3660 * 86400000) return setError('Pilih rentang maksimal 3.660 hari.')
    setBusy(true)
    setError('')
    pending.current = new AbortController()
    const { signal } = pending.current
    try {
      const rows = await request(`${endpoint}?${new URLSearchParams({ start, end })}`, { plcId: plc.id, signal })
      if (!Array.isArray(rows) || rows.some(row => !row || typeof row !== 'object')) {
        throw new Error('Format laporan tidak sesuai. Hubungi admin.')
      }
      if (!rows.length) return setError('Tidak ada catatan pada rentang ini. Pilih tanggal lain.')
      const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
        import('jspdf'), import('jspdf-autotable'),
      ])
      if (!signal.aborted) renderPdf(rows, start, end, new jsPDF({ orientation: 'landscape' }), autoTable, plc)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={download} className="report-form">
      <h3>{title}</h3>
      <label>Dari<input required type={type} name="start" /></label>
      <label>Sampai<input required type={type} name="end" /></label>
      <button className="action" disabled={busy}><Download />{busy ? 'Memproses…' : 'Unduh PDF'}</button>
      {error && <p role="alert" className="danger">{error}</p>}
    </form>
  )
}
