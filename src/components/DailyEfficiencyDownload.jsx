import ReportDownload from './ReportDownload'
import { number, numeric } from '../monitoring'

function renderPdf(rows, start, end, doc, autoTable, plc) {
  doc.setFontSize(14)
  doc.text(`Laporan Efisiensi Biaya Harian | ${plc.name} - ${plc.line} | WIKA Beton`, 14, 15)
  doc.setFontSize(10)
  doc.text(`Rentang: ${start} s/d ${end}`, 14, 22)

  const head = [['Tanggal', 'kWh Terpakai', 'Biaya Listrik (Rp)', 'Referensi Gas (Rp)', 'Efisiensi (Rp)']]
  const totals = [0, 0, 0, 0]
  const format = (value, index) => number(value, index === 0 ? 1 : 0)
  const body = rows.map(row => {
    const fields = [row.kwh_terpakai, row.biaya_listrik, row.referensi_gas, row.efisiensi].map(numeric)
    if (fields.includes(null) || !Number.isFinite(Date.parse(row.tanggal))) {
      throw new Error('Data efisiensi tidak lengkap. Periksa rentang laporan.')
    }
    const date = new Date(row.tanggal).toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' })
    fields[2] = fields[2] / 1000 * fields[0]
    fields.forEach((value, i) => { totals[i] += value })
    return [date, ...fields.map(format)]
  })
  autoTable(doc, {
    head, body, foot: [['TOTAL', ...totals.map(format)]], startY: 28,
    styles: { fontSize: 9 },
    footStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
  })
  doc.save(`efisiensi-harian-${plc.id}-${start}-${end}.pdf`)
}

export default function DailyEfficiencyDownload({ plc }) {
  return <ReportDownload plc={plc} title="Efisiensi harian" type="date" endpoint="daily-efficiency-log" renderPdf={renderPdf} />
}
