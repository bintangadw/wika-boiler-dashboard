import express from 'express'
import process from 'node:process'
import { randomUUID } from 'node:crypto'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import pg from 'pg'
import 'dotenv/config'
import ratelimit from 'express-rate-limit'
import path from 'path'
import { fileURLToPath } from 'url'
import { plcs } from '../src/config/plcs.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const { Pool } = pg

export const app = express()
app.disable('x-powered-by')
app.use('/api', (_req, res, next) => {
  res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
  next()
})

const perMinute = limit => ratelimit({
  windowMs: 60000, limit, standardHeaders: 'draft-8', legacyHeaders: false,
  message: { error: 'Terlalu banyak permintaan. Tunggu sebentar.' },
})

const loginLimiter = ratelimit({
  windowMs: 15 * 16 * 1000,
  max: 5,
  message: {error: "terlalu banyak percobaan login, coba lagi nanti"},
})

export function createPools(env) {
  const first = env.DB_NAME?.trim()
  const second = env.DB_NAME_JALUR5?.trim()
  if (!first || !second || first === second) {
    throw new Error('DB_NAME dan DB_NAME_JALUR5 wajib diisi dan harus berbeda')
  }
  function connect(database, id) {
    const pool = new Pool({
      host: env.DB_HOST, port: env.DB_PORT, user: env.DB_USER, password: env.DB_PASSWORD,
      database, connectionTimeoutMillis: 4000, statement_timeout: 12000,
      options: '-c timezone=Asia/Jakarta',
    })
    pool.on('error', err => console.error('Koneksi database terputus', id, err.code))
    return pool
  }
  return Object.freeze({ plc1: connect(first, 'plc1'), plc2: connect(second, 'plc2') })
}

export const pools = createPools(process.env)
export function closePools() {
  return Promise.all(Object.values(pools).map(pool => pool.end()))
}

const JWT_SECRET = process.env.JWT_SECRET
const claims = { issuer: 'water-heater-api', audience: 'water-heater-dashboard' }
const scopeFor = role => role === 'admin' ? 'dashboard:read dashboard:admin' : 'dashboard:read'

function issueSession(role, subject) {
  const token = jwt.sign({ role, scope: scopeFor(role) }, JWT_SECRET, {
    ...claims, subject, algorithm: 'HS256', jwtid: randomUUID(), expiresIn: '7d',
  })
  return { token, role }
}

function verifyToken(req, res, next) {
  const token = /^Bearer (\S+)$/i.exec(req.headers.authorization)?.[1]
  if (!token) return res.status(401).json({ error: 'Token tidak ada' })
  try {
    const decoded = jwt.verify(token, JWT_SECRET, { ...claims, algorithms: ['HS256'] })
    if (!Number.isFinite(decoded.exp) || !decoded.sub || typeof decoded.role !== 'string' || !decoded.role ||
        decoded.role === 'guest' || decoded.sub === 'guest' || decoded.scope !== scopeFor(decoded.role)) {
      return res.status(401).json({ error: 'Sesi tidak valid' })
    }
    req.user = decoded
  } catch {
    return res.status(401).json({ error: 'Token tidak valid' })
  }
  next()
}

function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ error: 'Akses ditolak, khusus admin' })
  }
  next()
}

// Readers share both lines. Clients select an ID, never a database address or IP.
function selectPlc(req, res, next) {
  const id = req.query.plc ?? (req.method === 'POST' ? null : 'plc1')
  const plc = plcs.find(item => item.id === id)
  if (!plc || !Object.hasOwn(pools, id) || Object.hasOwn(req.query, 'plc_ip')) {
    return res.status(400).json({ error: 'Pilihan PLC tidak valid' })
  }
  req.plc = plc
  req.pool = pools[plc.id]
  res.set('X-Dashboard-PLC', plc.id)
  next()
}

function databaseError(req, res, err) {
  console.error('Kueri dashboard gagal', req.plc.id, req.path, err.code)
  res.status(503).json({ error: `Database ${req.plc.line} tidak dapat diakses.` })
}

function missingSettings(req, res) {
  res.status(409).json({ error: `Tarif ${req.plc.line} belum diinisialisasi. Periksa app_settings id=1.` })
}

app.use(express.json({ limit: '4kb' }))

app.post('/api/login', loginLimiter, async (req, res) => {
  const { username, password } = req.body ?? {}
  if (typeof username !== 'string' || !username.trim() || username.length > 255 ||
      typeof password !== 'string' || !password || password.length > 1024 || Object.keys(req.body).length !== 2) {
    return res.status(400).json({ error: 'Data login tidak valid' })
  }
  try {
    const result = await pools.plc1.query('SELECT id, role, password_hash FROM public.users WHERE username = $1', [username])
    const user = result.rows[0]
    if (!user) return res.status(400).json({ error: 'Username atau password salah' })
    const match = await bcrypt.compare(password, user.password_hash)
    if (!match) return res.status(400).json({ error: 'Username atau password salah' })
    res.json(issueSession(user.role, `user:${user.id}`))
  } catch (err) {
    console.error('Login gagal', err.code)
    res.status(503).json({ error: 'Layanan akun tidak dapat diakses.' })
  }
})

// Only the three dashboard reads below accept a read-only session.
app.use('/api', verifyToken)

app.get('/api/settings', perMinute(120), selectPlc, async (req, res) => {
  try {
    const result = await req.pool.query('SELECT kwh_price, gas_cost_ref FROM public.app_settings WHERE id = 1')
    if (!result.rows.length) return missingSettings(req, res)
    res.json(result.rows[0])
  } catch (err) {
    databaseError(req, res, err)
  }
})

app.get('/api/live', perMinute(600), selectPlc, async (req, res) => {
  try {
    const sensorResult = await req.pool.query(`SELECT created_at::timestamptz AS created_at, sistem_run, suhu, tekanan, water_level_ta, water_level_tb,
      heater_1, heater_2, heater_3, heater_4, heater_5, heater_6, heater_7, heater_8, heater_9, heater_10,
      pompa, alarm_pompa,
      (SELECT cumulative_kwh FROM public.kwh_state WHERE id = 1) AS cumulative_kwh,
      (SELECT kwh_at_day_start FROM public.daily_kwh_tracker WHERE id = 1) AS kwh_at_day_start
      FROM public.sensor_readings ORDER BY sensor_readings.created_at DESC NULLS LAST LIMIT 1`)
    res.json(sensorResult.rows[0] ?? {})
  } catch (err) {
    databaseError(req, res, err)
  }
})

app.get('/api/history', perMinute(60), selectPlc, async (req, res) => {
  const range = req.query.range ?? '1h'
  const rangeConfig = {
    '15m': { intervalSql: '15 minutes', bucketSeconds: 60 },
    '1h': { intervalSql: '1 hour', bucketSeconds: 300 },
    '6h': { intervalSql: '6 hours', bucketSeconds: 1800 },
    '1d': { intervalSql: '1 day', bucketSeconds: 3600 },
    '1mo': { intervalSql: '30 days', bucketSeconds: 86400 },
    '6mo': { intervalSql: '180 days', bucketSeconds: 604800 },
    '1y': { intervalSql: '365 days', bucketSeconds: 2592000 },
    '5y': { intervalSql: '1825 days', bucketSeconds: 7884000 },
    max: { intervalSql: '3650 days', bucketSeconds: 7884000 },
  }
  if (typeof range !== 'string' || !Object.hasOwn(rangeConfig, range)) {
    return res.status(400).json({ error: 'Rentang tidak valid' })
  }
  const config = rangeConfig[range]
  try {
    const result = await req.pool.query(
    `SELECT
      date_bin(make_interval(secs => $1), created_at::timestamptz, TIMESTAMPTZ '1970-01-01 00:00:00+07') AS bucket_time,
      AVG(suhu) AS suhu,
      AVG(tekanan) AS tekanan,
      MAX(cumulative_kwh) AS cumulative_kwh,
      MIN(
        CASE
          WHEN water_level_ta = 1 AND water_level_tb = 0 THEN 2
          WHEN water_level_ta = 0 AND water_level_tb = 1 THEN 1
          WHEN water_level_ta = 0 AND water_level_tb = 0 THEN 0
          ELSE 2
        END
      ) AS water_level_severity
    FROM public.sensor_readings
    WHERE created_at >= NOW() - $2::interval
    GROUP BY bucket_time
    ORDER BY bucket_time ASC LIMIT 50`,
    [config.bucketSeconds, config.intervalSql]
    )
    res.json(result.rows)
  } catch (err) {
    databaseError(req, res, err)
  }
})

app.use('/api', requireAdmin, perMinute(20))

app.post('/api/settings', selectPlc, async (req, res) => {
  const { kwhPrice, gasCostRef } = req.body ?? {}
  if (![kwhPrice, gasCostRef].every(v => Number.isFinite(v) && v >= 0 && v <= Number.MAX_SAFE_INTEGER) ||
      Object.keys(req.body).length !== 2) {
    return res.status(400).json({ error: 'Tarif tidak valid' })
  }
  try {
    const result = await req.pool.query(
      'UPDATE public.app_settings SET kwh_price = $1, gas_cost_ref = $2 WHERE id = 1',
      [kwhPrice, gasCostRef]
    )
    if (result.rowCount !== 1) return missingSettings(req, res)
    res.json({ message: 'Tarif berhasil disimpan' })
  } catch (err) {
    databaseError(req, res, err)
  }
})

function validReportRange(start, end, hourly) {
  const pattern = hourly ? /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/ : /^\d{4}-\d{2}-\d{2}$/
  const parsed = [start, end].map(value => {
    if (typeof value !== 'string' || !pattern.test(value)) return NaN
    const date = new Date(hourly ? `${value}:00Z` : value)
    return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value) ? date.getTime() : NaN
  })
  const duration = parsed[1] - parsed[0]
  return duration >= 0 && duration <= 3660 * 86400000
}

app.get('/api/log', selectPlc, async (req, res) => {
  const { start, end } = req.query
  if (!validReportRange(start, end, true)) {
    return res.status(400).json({ error: 'Rentang jam tidak valid atau melebihi 3.660 hari' })
  }
  try {
    const result = await req.pool.query(
      `SELECT DISTINCT ON (date_trunc('hour', created_at::timestamptz, 'Asia/Jakarta'))
      date_trunc('hour', created_at::timestamptz, 'Asia/Jakarta') AS hour_bucket,
      suhu, tekanan, cumulative_kwh, water_level_ta, water_level_tb,
      heater_1, heater_2, heater_3, heater_4, heater_5,
      heater_6, heater_7, heater_8, heater_9, heater_10,
      pompa
      FROM public.sensor_readings
      WHERE created_at BETWEEN ($1::timestamp AT TIME ZONE 'Asia/Jakarta') AND ($2::timestamp AT TIME ZONE 'Asia/Jakarta')
      ORDER BY hour_bucket, created_at DESC LIMIT 87841`,
      [start, end]
    )
    res.json(result.rows)
  } catch (err) {
    databaseError(req, res, err)
  }
})

app.get('/api/daily-efficiency-log', selectPlc, async (req, res) => {
  const { start, end } = req.query
  if (!validReportRange(start, end, false)) {
    return res.status(400).json({ error: 'Rentang tanggal tidak valid atau melebihi 3.660 hari' })
  }
  try {
    const result = await req.pool.query(
      `SELECT to_char(tanggal, 'YYYY-MM-DD') AS tanggal, kwh_terpakai, biaya_listrik, referensi_gas, efisiensi
       FROM public.daily_efficiency
       WHERE tanggal BETWEEN $1::date AND $2::date
       ORDER BY daily_efficiency.tanggal ASC LIMIT 3662`,
      [start, end]
    )
    if (result.rows.length > 3661) return res.status(413).json({ error: 'Perpendek rentang laporan' })
    res.json(result.rows)
  } catch (err) {
    databaseError(req, res, err)
  }
})

app.use('/api', (_req, res) => res.status(404).json({ error: 'Rute tidak ditemukan' }))
app.use('/api', (err, _req, res, next) => {
  if (res.headersSent) return next(err)
  const status = [400, 413, 415].includes(err.status) ? err.status : 500
  res.status(status).json({ error: status === 500 ? 'Layanan tidak tersedia' : 'Permintaan tidak valid' })
})

app.use(express.static(path.join(__dirname, '../dist')))

app.use((req, res) => {
  res.sendFile(path.join(__dirname, '../dist/index.html'))
})

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  if (!JWT_SECRET) throw new Error('JWT_SECRET belum dikonfigurasi')
  const server = app.listen(4000, '0.0.0.0', () => {
    console.log('Backend API jalan di port 4000')
  })
  function shutdown() {
    server.close(() => closePools().catch(() => { process.exitCode = 1 }))
  }
  process.once('SIGTERM', shutdown)
  process.once('SIGINT', shutdown)
}
