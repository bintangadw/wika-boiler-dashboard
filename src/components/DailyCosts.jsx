import { useEffect, useRef, useState } from 'react'
import { ChartColumn, Settings2, X } from 'lucide-react'
import { loadRates, number, request } from '../monitoring'

function Settings({ rates, plc, onSaved }) {
  const dialog = useRef(null)
  const pending = useRef(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => () => pending.current?.abort(), [])

  async function save(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const body = { gasCostRef: Number(form.get('gasCostRef')), kwhPrice: Number(form.get('kwhPrice')) }
    pending.current = new AbortController()
    const { signal } = pending.current
    setSaving(true)
    setError('')
    try {
      await request('settings', { body, plcId: plc.id, signal })
      if (signal.aborted) return
      onSaved(body)
      dialog.current?.close()
    } catch (err) {
      if (!signal.aborted) setError(err.message)
    } finally {
      if (!signal.aborted) setSaving(false)
    }
  }

  return (
    <>
      <button className="action" disabled={saving} onClick={() => {
        setError('')
        dialog.current.querySelector('form').reset()
        dialog.current.showModal()
      }}><Settings2 />Atur biaya</button>
      <dialog className="panel" ref={dialog} aria-labelledby="rates-title">
        <form onSubmit={save}>
          <div className="panel-title">
            <h2 id="rates-title">Pengaturan biaya · {plc.line}</h2>
            <button type="button" aria-label="Tutup" onClick={() => dialog.current.close()}><X /></button>
          </div>
          <label>Harga gas setara 1.000 kWh (Rp)
            <input required type="number" name="gasCostRef" min="0" step="any" defaultValue={rates?.gasCostRef ?? ''} />
          </label>
          <label>Tarif listrik per kWh (Rp)
            <input required type="number" name="kwhPrice" min="0" step="any" defaultValue={rates?.kwhPrice ?? ''} />
          </label>
          {error && <p className="danger" role="alert">{error}</p>}
          <button className="action primary" disabled={saving}>{saving ? 'Menyimpan…' : 'Simpan perubahan'}</button>
        </form>
      </dialog>
    </>
  )
}

export default function DailyCosts({ usage, usageUnavailable = false, isAdmin, plc }) {
  const [rates, setRates] = useState(null)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    loadRates(signal, plc.id).then(setRates).catch(err => { if (!signal.aborted) setError(err.message) })
    return () => controller.abort()
  }, [attempt, plc.id])

  const complete = rates && !rates.missing && rates.kwhPrice !== null && rates.gasCostRef !== null
  const cost = complete && usage !== null ? usage * rates.kwhPrice : null
  const savings = cost === null ? null : Math.round(usage * rates.gasCostRef / 1000 - cost)
  return (
    <section className="panel costs">
      <div className="panel-title">
        <h2><ChartColumn />Efisiensi hari ini</h2>
        {rates && isAdmin && (
          <Settings rates={rates} plc={plc} onSaved={next => { setRates({ ...next, missing: false }); setSaved(true) }} />
        )}
      </div>
      {!rates && <div className="feedback" role="status">
        {error || 'Memuat tarif…'}
        {error && <button className="action" onClick={() => { setError(''); setAttempt(attempt + 1) }}>Coba lagi</button>}
      </div>}
      {rates?.missing && <p className="feedback" role="status">
        {rates.uninitialized
          ? `Baris tarif ${plc.line} belum diinisialisasi. Hubungi admin database.`
          : `Tarif ${plc.line} belum diatur.${isAdmin ? ' Isi tarif pertama melalui tombol Atur biaya.' : ''}`}
      </p>}
      {usageUnavailable && <p className="feedback" role="status">
        Konsumsi hari ini belum dapat dihitung karena data meter atau baseline belum lengkap.
      </p>}
      {saved && <p className="feedback good" role="status">Tarif baru tersimpan.</p>}
      <dl>
        <div><dt>Konsumsi energi</dt><dd>{number(usage, 1)} <small>kWh</small></dd></div>
        <div><dt>Biaya listrik</dt><dd><small>Rp</small> {number(cost)}</dd></div>
        <div><dt>Selisih terhadap gas</dt>
          <dd className={savings < 0 ? 'danger' : savings > 0 ? 'good' : ''}>
            {savings < 0 ? '−' : savings > 0 ? '+' : ''}<small>Rp</small> {savings === null ? '–' : number(Math.abs(savings))}
          </dd>
        </div>
      </dl>
    </section>
  )
}
