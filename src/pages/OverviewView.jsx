import { Activity, Clock3 } from 'lucide-react'
import { plcs } from '../config/plcs'
import { levels, number } from '../monitoring'

const clock = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'medium',
})
const staleAfter = 15000

function statusOf(live) {
  if (live.state === 'loading') return { label: 'Menghubungkan', tone: 'caution' }
  if (live.state === 'error') return { label: 'Koneksi terputus', tone: 'danger' }
  if (live.state === 'empty') return { label: 'Belum ada data', tone: 'caution' }
  const { data } = live
  if (data.timestamp !== null && Date.now() - data.timestamp > staleAfter) {
    return { label: 'Data kedaluwarsa', tone: 'caution' }
  }
  if (data.running === true) return { label: 'Sistem aktif', tone: 'good' }
  if (data.running === false) return { label: 'Sistem mati', tone: 'caution' }
  return { label: 'Status belum diketahui', tone: 'caution' }
}

function heaterSummary(data) {
  if (!data || data.heaters.includes(null)) return '–'
  return `${data.heaters.filter(Boolean).length} dari 10`
}

function OverviewCard({ plc, live, onOpen }) {
  const { data } = live
  const status = statusOf(live)
  return (
    <section className="panel overview-card" aria-label={`${plc.name} ${plc.line}`}>
      <div className="panel-title">
        <h2><Activity />{plc.name} · {plc.line}</h2>
        <span role="status" className={`signal ${status.tone}`}><i />{status.label}</span>
      </div>
      <dl className="overview-rows">
        <div><dt>Suhu heater</dt><dd>{number(data?.temperature, 1)} <small>°C</small></dd></div>
        <div><dt>Tekanan</dt><dd>{number(data?.pressure, 2)} <small>bar</small></dd></div>
        <div><dt>Level air</dt><dd>{levels[data?.level] ?? '–'}</dd></div>
        <div><dt>Energi total</dt><dd>{number(data?.energy, 1)} <small>kWh</small></dd></div>
        <div><dt>Heater aktif</dt><dd>{heaterSummary(data)}</dd></div>
        <div><dt>Pompa air</dt><dd>{data?.pump == null ? '–' : data.pump ? 'Aktif' : 'Mati'}</dd></div>
        <div><dt>Alarm pompa</dt><dd>{data?.alarm == null ? '–' : data.alarm ? 'Aktif' : 'Nonaktif'}</dd></div>
        <div>
          <dt><Clock3 />Pembaruan terakhir</dt>
          <dd>{data?.timestamp ? `${clock.format(data.timestamp)} WIB` : '–'}</dd>
        </div>
      </dl>
      {live.state === 'error' && <p className="overview-error danger" role="alert">{live.error}</p>}
      <div className="overview-actions">
        <button className="action" onClick={() => onOpen(plc, 'live')}>Buka Monitoring</button>
        <button className="action" onClick={() => onOpen(plc, 'stats')}>Statistik</button>
      </div>
    </section>
  )
}

export default function OverviewView({ lives, onOpen }) {
  return (
    <>
      <div className="page-title">
        <h1>Overview Water Heater <span>Jalur 2 &amp; 5</span></h1>
      </div>
      <div className="overview-grid">
        {plcs.map(plc => (
          <OverviewCard key={plc.id} plc={plc} live={lives[plc.id]} onOpen={onOpen} />
        ))}
      </div>
    </>
  )
}
