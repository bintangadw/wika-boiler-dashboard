import { memo, useEffect, useMemo, useState } from 'react'
import { FileDown } from 'lucide-react'
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import LogDownload from '../components/LogDownload'
import DailyEfficiencyDownload from '../components/DailyEfficiencyDownload'
import { levels, loadRates, number, numeric, reading, request } from '../monitoring'

const ranges = {
  '15m': '15 menit', '1h': '1 jam', '6h': '6 jam', '1d': '1 hari', '1mo': '1 bulan',
  '6mo': '6 bulan', '1y': '1 tahun', '5y': '5 tahun', max: 'Maksimum',
}
const charts = [
  { key: 'temperature', title: 'Suhu heater', unit: '°C', color: '#ffb672', digits: 1 },
  { key: 'pressure', title: 'Tekanan', unit: 'bar', color: '#a7d5ff', digits: 2 },
  { key: 'level', title: 'Level air', color: '#60edff' },
  { key: 'energy', title: 'Energi total', unit: 'kWh', color: '#ffe470', digits: 2 },
  { key: 'cost', title: 'Biaya dan efisiensi per periode', unit: 'Rp', color: '#ffe470' },
]

async function history(range, signal, plcId) {
  const rows = await request(`history?range=${encodeURIComponent(range)}`, { signal, plcId })
  if (!Array.isArray(rows) || rows.some(r => !r || !Number.isFinite(Date.parse(r.bucket_time)))) {
    throw new Error('Format riwayat tidak sesuai. Hubungi admin.')
  }
  const ticks = ['15m', '1h', '6h', '1d'].includes(range) ? { hour: '2-digit', minute: '2-digit' }
    : ['1mo', '6mo'].includes(range) ? { day: 'numeric', month: 'short' } : { month: 'short', year: '2-digit' }
  const formatter = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', ...ticks })
  return rows.map(row => {
    const date = new Date(row.bucket_time)
    const level = numeric(row.water_level_severity)
    return {
      time: formatter.format(date),
      date: date.toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short' }),
      temperature: reading(row.suhu, 10, 1), pressure: reading(row.tekanan, 160, 2, 400),
      energy: reading(row.cumulative_kwh, 400, 2),
      energyExact: numeric(row.cumulative_kwh) === null ? null : numeric(row.cumulative_kwh) / 400,
      level: levels[level] ? level : null,
    }
  })
}

function withCosts(rows, rates) {
  return rows.map((row, i) => {
    const prev = rows[i - 1]?.energyExact
    if (prev == null || row.energyExact == null || row.energyExact < prev) return row
    const kwh = row.energyExact - prev
    const cost = Math.round(kwh * rates.kwhPrice)
    return { ...row, cost, savings: Math.round(kwh * rates.gasCostRef / 1000) - cost }
  })
}

function Range({ label, value, onChange }) {
  return <select aria-label={label} value={value} onChange={event => onChange(event.target.value)}>
    {value === '' && <option value="" disabled>Beragam</option>}
    {Object.entries(ranges).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
  </select>
}

function Plot({ chart, result, retry }) {
  const { key, color, digits } = chart
  const water = key === 'level'
  const cost = key === 'cost'
  const rows = result?.rows
  if (result?.error) return <div className="plot-state" role="alert">{result.error}<button className="action" onClick={retry}>Coba lagi</button></div>
  if (!rows) return <div className="plot-state" role="status">Memuat riwayat…</div>
  if (!rows.some(r => r[key] != null)) return <p className="plot-state">Data belum cukup. Pilih rentang yang lebih panjang.</p>
  const dots = rows.filter(r => r[key] != null).length === 1
  return (
    <ResponsiveContainer width="100%" height={240} minWidth={0}>
      <LineChart data={rows} margin={{ left: 4, right: 24, top: 22, bottom: 14 }}>
        <CartesianGrid vertical={false} stroke="#2b3b52" strokeDasharray="4 4" />
        <XAxis dataKey="time" tickLine={false} stroke="#a6b8cf" fontSize={13} minTickGap={24} />
        <YAxis width="auto" tickLine={false} axisLine={false} stroke="#a6b8cf" fontSize={13}
          domain={water ? [0, 2] : ['auto', 'auto']} ticks={water ? [0, 1, 2] : undefined}
          tickFormatter={n => water ? levels[n] : n.toLocaleString('id-ID', { notation: 'compact', maximumFractionDigits: 2 })} />
        <Tooltip contentStyle={{ background: '#0b1220', border: '1px solid #465a74', borderRadius: 8 }}
          labelFormatter={(label, payload) => payload?.[0]?.payload?.date ?? label}
          formatter={value => water ? levels[value] : number(value, digits)} />
        {cost && <Legend />}
        <Line type={water ? 'stepAfter' : 'linear'} dataKey={key} name={cost ? 'Biaya listrik' : chart.title}
          stroke={color} dot={dots} strokeWidth={2.5} isAnimationActive={false} />
        {cost && <Line dataKey="savings" name="Selisih terhadap gas" stroke="#9bffbd" strokeDasharray="6 3" dot={dots} strokeWidth={2.5} isAnimationActive={false} />}
      </LineChart>
    </ResponsiveContainer>
  )
}

function StatsView({ isAdmin, plc }) {
  const [global, setGlobal] = useState('1h')
  const [overrides, setOverrides] = useState({})
  const [results, setResults] = useState({})
  const [attempt, setAttempt] = useState(0)
  const selected = useMemo(() => [...new Set(charts.map(c => overrides[c.key] || global))], [global, overrides])

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    function load(key, promise) {
      promise.catch(err => ({ error: err.message })).then(result => {
        if (!signal.aborted) setResults(prev => ({ ...prev, [key]: result }))
      })
    }
    for (const range of selected) load(range, history(range, signal, plc.id).then(rows => ({ rows })))
    load('rates', loadRates(signal, plc.id))
    return () => controller.abort()
  }, [selected, attempt, plc.id])

  const costResult = useMemo(() => {
    const result = results[overrides.cost || global]
    const rates = results.rates
    if (!result?.rows) return result
    if (!rates || rates.error) return rates
    if (rates.missing) {
      return { error: rates.uninitialized
        ? `Tarif ${plc.line} belum diinisialisasi. Hubungi admin database.`
        : `Tarif ${plc.line} belum diatur. Admin dapat mengaturnya di Monitoring.` }
    }
    return { rows: withCosts(result.rows, rates) }
  }, [results, overrides.cost, global, plc.line])

  return (
    <>
      <div className="page-title">
        <h1>Statistik Water Heater <span>{plc.line}</span></h1>
        <label className="range-all">Semua grafik
          <Range label="Semua grafik" value={selected.length === 1 ? selected[0] : ''} onChange={value => { setGlobal(value); setOverrides({}) }} />
        </label>
      </div>
      <div className="plots">
        {charts.map(chart => <section className="panel" key={chart.key}>
          <div className="panel-title">
            <h2>{chart.title}{chart.unit && ` (${chart.unit})`}</h2>
            <Range label={`Rentang ${chart.title}`} value={overrides[chart.key] || global}
              onChange={value => setOverrides({ ...overrides, [chart.key]: value })} />
          </div>
          <Plot chart={chart} result={chart.key === 'cost' ? costResult : results[overrides[chart.key] || global]}
            retry={() => { setResults({}); setAttempt(attempt + 1) }} />
        </section>)}
      </div>
      {isAdmin && <section className="panel reports">
        <div className="panel-title"><h2><FileDown />Laporan PDF</h2></div>
        <LogDownload plc={plc} />
        <DailyEfficiencyDownload plc={plc} />
      </section>}
    </>
  )
}

export default memo(StatsView)
