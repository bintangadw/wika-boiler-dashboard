import { AlarmSmoke, Clock3, Gauge, Heater, Thermometer, TriangleAlert, Waves, Zap, Droplets } from 'lucide-react'
import SensorCard from '../components/SensorCard'
import DailyCosts from '../components/DailyCosts'

function Alerts({ live }) {
  const { data, state } = live
  if (state !== 'ready') {
    const message = state === 'loading' ? 'Memuat pembacaan sensor…' : state === 'empty'
      ? 'Belum ada pembacaan. Menunggu kiriman pertama dari sensor.' : live.error
    return <p className={`notice ${live.error ? 'danger' : ''}`} role="status">{message}</p>
  }
  const warnings = []
  if (data.level === 0) warnings.push('Level air kritis. Pompa air perlu dinyalakan.')
  if (data.pressure >= 2.3) warnings.push('Tekanan mencapai atau melebihi batas aman 2,3 bar.')
  if (data.alarm) warnings.push('Alarm pompa aktif. Periksa pompa air.')
  if (warnings.length) return (
    <div className="notice danger" role="alert"><TriangleAlert /><div>{warnings.map(w => <p key={w}>{w}</p>)}</div></div>
  )
  if ([data.level, data.temperature, data.pressure, data.energyExact, data.startExact, data.pump, data.alarm, ...data.heaters].includes(null)) {
    return <p className="notice caution" role="status">Sebagian data belum tersedia. Periksa koneksi sensor bertanda “–”.</p>
  }
  return null
}

function Equipment({ data }) {
  const heaters = data?.heaters ?? Array(10).fill(null)
  const count = heaters.filter(Boolean).length
  return (
    <div className="equipment">
      <section className="panel">
        <div className="panel-title">
          <h2><Heater />Status heater</h2>
          {!heaters.includes(null) && <span><b>{count}</b> dari 10 aktif</span>}
        </div>
        <ul className="heater-grid">
          {heaters.map((on, i) => (
            <li key={i} className={on ? 'is-on' : ''}>
              <span>H{String(i + 1).padStart(2, '0')}</span>
              <strong className={`signal ${on ? 'good' : ''}`}><i />{on === null ? '–' : on ? 'ON' : 'OFF'}</strong>
            </li>
          ))}
        </ul>
      </section>
      <section className="panel">
        <div className="panel-title"><h2><Waves />Sistem pompa</h2></div>
        <dl className="pumps">
          <div><dt><Droplets />Pompa air</dt><dd className={`signal ${data?.pump ? 'good' : ''}`}><i />
            {data?.pump == null ? '–' : data.pump ? 'Aktif' : 'Mati'}
          </dd></div>
          <div><dt><AlarmSmoke />Alarm pompa</dt><dd className={`signal ${data?.alarm ? 'danger' : ''}`}><i />
            {data?.alarm == null ? '–' : data.alarm ? 'Aktif' : 'Nonaktif'}
          </dd></div>
        </dl>
      </section>
    </div>
  )
}

const clock = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'medium',
})

export default function LiveView({ live, isAdmin, plc }) {
  const { data } = live
  const usage = data?.energyExact == null || data.startExact == null || data.energyExact < data.startExact
    ? null : data.energyExact - data.startExact
  const usageUnavailable = live.state === 'ready' && usage === null
  return (
    <>
      <div className="page-title">
        <h1>Monitoring Water Heater <span>{plc.line}</span></h1>
        <div className="updated"><Clock3 />Pembaruan terakhir <strong>{data?.timestamp ? `${clock.format(data.timestamp)} WIB` : '–'}</strong></div>
      </div>
      <Alerts live={live} />
      <section className="panel sensors" aria-label="Sensor dan tren 60 detik terakhir">
        <SensorCard live={live} label="Suhu heater" field="temperature" icon={<Thermometer />} digits={1} unit="°C" tone="heat" />
        <SensorCard live={live} label="Tekanan" field="pressure" icon={<Gauge />} digits={2} unit="bar" tone={data?.pressure >= 2.3 ? 'danger' : ''} />
        <SensorCard live={live} label="Level air" field="level" icon={<Waves />} tone={['danger', 'caution', 'good'][data?.level]} />
        <SensorCard live={live} label="Energi total" field="energy" icon={<Zap />} digits={1} unit="kWh" />
      </section>
      <Equipment data={data} />
      <DailyCosts key={plc.id} usage={usage} usageUnavailable={usageUnavailable} isAdmin={isAdmin} plc={plc} />
    </>
  )
}
