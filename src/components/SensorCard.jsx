import { useId } from 'react'
import { levels, number } from '../monitoring'

function Trace({ samples, field }) {
  const id = useId()
  const values = samples.map(sample => sample[field])
  if (values.length < 2 || values.includes(null)) return <div className="trace" />
  const min = Math.min(...values)
  const span = Math.max(...values) - min
  const duration = Math.max(1, samples.at(-1).received - samples[0].received)
  const points = values.map((v, i) => {
    const x = 2 + 296 * (samples[i].received - samples[0].received) / duration
    const y = span ? 39 - 32 * (v - min) / span : 24
    return [x, y]
  })
  const path = 'M' + points.map(([x, y], i) => field === 'level' && i ? `H${x}V${y}` : `${x},${y}`).join(' ')
  return (
    <svg className="trace" viewBox="0 0 300 50" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id={id} x2="0" y2="1">
        <stop stopColor="currentColor" stopOpacity=".23" />
        <stop offset="1" stopColor="currentColor" stopOpacity="0" />
      </linearGradient></defs>
      <path d={`${path} V50 H${points[0][0]} Z`} fill={`url(#${id})`} />
      <path d={path} stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" fill="none" />
      <circle cx="298" cy={points.at(-1)[1]} r="2" fill="currentColor" />
    </svg>
  )
}

export default function SensorCard({ live, icon, label, field, unit, digits, tone = '' }) {
  const value = live.data?.[field]
  const level = field === 'level'
  return (
    <div className={`sensor ${tone}`} title="Tren pembacaan hingga 60 detik terakhir">
      <h2>{icon}{label}</h2>
      <div className={`measurement ${level ? 'level' : ''}`}>
        <strong>{level ? levels[value] ?? '–' : number(value, digits)}</strong>
        {unit && <span>{unit}</span>}
      </div>
      <Trace samples={live.samples} field={field} />
    </div>
  )
}
