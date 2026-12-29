import ReportDownload from './ReportDownload'
import { numeric } from '../monitoring'

function mapWaterLevelLabel(ta, tb) {
  if (ta === 1 && tb === 0) return 'Max'
  if (ta === 0 && tb === 1) return 'Low'
  if (ta === 0 && tb === 0) return 'Critical'
  return 'Unknown'
}

function renderPdf(rows, start, end, doc, autoTable, plc) {
  doc.setFontSize(14)
  doc.text(`Log Data Sensor Boiler | ${plc.name} - ${plc.line} | WIKA Beton`, 14, 15)
  doc.setFontSize(10)
  doc.text(`Rentang: ${start.replace('T', ' ')} s/d ${end.replace('T', ' ')}`, 14, 22)
  const channels = Array.from({ length: 10 }, (_, i) => i + 1)
  const head = [['Jam', 'Suhu (°C)', 'Tekanan (bar)', 'kWh', 'Water Level', ...channels.map(i => `H${i}`), 'Pompa']]
  const status = value => ['OFF', 'ON'][numeric(value)] ?? '-'
  const body = rows.map(r => {
    if (!Number.isFinite(Date.parse(r.hour_bucket)) || [r.suhu, r.tekanan, r.cumulative_kwh].some(v => numeric(v) === null)) {
      throw new Error('Data sensor tidak lengkap. Periksa rentang laporan.')
    }
    const jam = new Date(r.hour_bucket).toLocaleString('id-ID', {
      day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
    })
    return [
      jam, (r.suhu / 10).toFixed(1), ((r.tekanan - 400) / 160).toFixed(2), (r.cumulative_kwh / 400).toFixed(1),
      mapWaterLevelLabel(numeric(r.water_level_ta), numeric(r.water_level_tb)),
      ...channels.map(i => status(r[`heater_${i}`])), status(r.pompa),
    ]
  })
  autoTable(doc, { head, body, startY: 28, styles: { fontSize: 7 } })
  doc.save(`log-boiler-${plc.id}-${start}-${end}.pdf`)
}

export default function LogDownload({ plc }) {
  return <ReportDownload plc={plc} title="Log sensor per jam" type="datetime-local" endpoint="log" renderPdf={renderPdf} />
}
