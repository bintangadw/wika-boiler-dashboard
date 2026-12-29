import { Activity, ChartNoAxesCombined, ChevronDown, LayoutGrid, LogOut } from 'lucide-react'
import { plcs } from '../config/plcs'
import logo from '../assets/logo_wika_beton_baru-removebg-preview.png'

function SystemStatus({ live }) {
  if (!live) return null
  const running = live.data?.running
  const status = {
    loading: 'Menghubungkan', empty: 'Belum ada data', error: 'Koneksi terputus',
    ready: running == null ? 'Status belum diketahui' : running ? 'Sistem aktif' : 'Sistem mati',
  }
  const tone = live.state === 'error' ? 'danger' : running == null ? '' : running ? 'good' : 'caution'
  return <span role="status" className={`signal ${tone}`}><i />{status[live.state]}</span>
}

function PlcSelector({ plc, selectPlc }) {
  return (
    <label className="plc-selector">
      <span aria-hidden="true">{plc.name} · {plc.line}</span>
      <ChevronDown aria-hidden="true" />
      <select aria-label="Pilih PLC" value={plc.id} onChange={event => selectPlc(plcs[event.target.selectedIndex])}>
        {plcs.map(item => (
          <option key={item.id} value={item.id}>{item.name} · {item.line} ({item.ip})</option>
        ))}
      </select>
    </label>
  )
}

export default function Navbar({ view, navigate, live, logout, plc, selectPlc }) {
  return (
    <header className="dash-header">
      <div className="dash-width dash-bar">
        <img src={logo} alt="WIKA Beton" />
        <PlcSelector plc={plc} selectPlc={selectPlc} />
        <nav aria-label="Dashboard">
          <button aria-current={view === 'overview' ? 'page' : undefined} onClick={() => navigate('overview')}>
            <LayoutGrid /> Overview
          </button>
          <button aria-current={view === 'live' ? 'page' : undefined} onClick={() => navigate('live')}>
            <Activity /> Monitoring
          </button>
          <button aria-current={view === 'stats' ? 'page' : undefined} onClick={() => navigate('stats')}>
            <ChartNoAxesCombined /> Statistik
          </button>
        </nav>
        <div className="dash-session">
          <div className="connection-info">
            <SystemStatus live={live} />
          </div>
          <button onClick={logout} aria-label="Keluar" title="Keluar"><LogOut /><span>Keluar</span></button>
        </div>
      </div>
    </header>
  )
}
