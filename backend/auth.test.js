import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import process from 'node:process'
import { once } from 'node:events'
import jwt from 'jsonwebtoken'
import bcrypt from 'bcryptjs'

test('account authentication and dashboard permissions on the dashboard API', async t => {
  const secret = randomBytes(32).toString('hex')
  process.env.JWT_SECRET = secret
  process.env.DB_NAME = 'boiler_db'
  process.env.DB_NAME_JALUR5 = 'boiler_db_jalur5'
  const { app, pools, closePools, createPools } = await import('./server.js')
  t.after(closePools)
  for (const names of [{}, { DB_NAME: 'x' }, { DB_NAME_JALUR5: 'y' }, { DB_NAME: 'x', DB_NAME_JALUR5: ' x ' }]) {
    assert.throws(() => createPools(names), /DB_NAME/)
  }
  assert.notEqual(pools.plc1, pools.plc2)
  assert.equal(pools.plc1.options.database, 'boiler_db')
  assert.equal(pools.plc2.options.database, 'boiler_db_jalur5')
  const password = randomBytes(12).toString('hex')
  const password_hash = await bcrypt.hash(password, 4)
  const calls = []
  const settings = { plc1: [1500, 2500000], plc2: [null, null] }
  let unavailable = false
  for (const [id, pool] of Object.entries(pools)) {
    t.mock.method(pool, 'query', async (sql, args = []) => {
      calls.push({ id, sql, args })
      if (id === 'plc2' && unavailable) throw new Error('private database diagnostics')
      if (sql.includes('public.users')) {
        assert.equal(id, 'plc1')
        return { rows: [{ id: 1, role: args[0], password_hash }] }
      }
      if (sql.includes('public.app_settings')) {
        if (!settings[id]) return { rows: [], rowCount: 0 }
        if (sql.includes('UPDATE')) {
          settings[id] = args
          return { rowCount: 1 }
        }
        const [kwh_price, gas_cost_ref] = settings[id]
        return { rows: [{ kwh_price, gas_cost_ref }] }
      }
      return { rows: [{ suhu: id === 'plc1' ? 1101 : 394 }] }
    })
  }
  const server = app.listen(0, '127.0.0.1')
  t.after(() => server.close())
  await once(server, 'listening')
  const api = `http://127.0.0.1:${server.address().port}/api/`
  function call(path, token, body, method = body ? 'POST' : 'GET') {
    return fetch(api + path, {
      method, body: body && JSON.stringify(body),
      headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(body && { 'Content-Type': 'application/json' }) },
    })
  }
  const loginAs = async username => (await (await call('login', null, { username, password })).json()).token
  const token = await loginAs('user')
  const adminToken = await loginAs('admin')
  const guestResponse = await call('v1/guest', null, null, 'POST')
  assert.equal(guestResponse.status, 401)
  assert.doesNotMatch(await guestResponse.text(), /"token"/)
  assert.equal((await call('v1/guest', token, null, 'POST')).status, 403)
  assert.equal((await call('v1/guest', adminToken, null, 'POST')).status, 404)
  const legacyGuest = jwt.sign(
    { role: 'guest', scope: 'dashboard:read' }, secret,
    { issuer: 'water-heater-api', audience: 'water-heater-dashboard', subject: 'guest', algorithm: 'HS256', expiresIn: '1h' },
  )
  for (const path of ['live', 'settings', 'history?range=1h', 'log?plc=plc1&start=2026-01-01T00:00&end=2026-01-02T00:00']) {
    assert.equal((await call(path, legacyGuest)).status, 401)
  }
  const claims = jwt.verify(token, secret)
  for (const invalid of [{ exp: 1 }, { iss: 'invalid' }, { aud: 'invalid' }, { scope: 'dashboard:admin' }]) {
    const invalidSession = jwt.sign({ ...claims, ...invalid }, secret)
    assert.equal((await call('live', invalidSession)).status, 401)
  }
  for (const path of ['settings', 'history?range=1h', 'live']) {
    assert.equal((await call(path)).status, 401)
    assert.equal((await call(path, 'invalid')).status, 401)
    assert.equal((await call(path, token)).status, 200)
  }
  assert.equal((await call('history?range=invalid', token)).status, 400)
  const count = calls.length
  for (const query of ['plc=plc3', 'plc=plc1&plc=plc2', 'plc_ip=192.168.2.100', 'plc=']) {
    assert.equal((await call(`live?${query}`, token)).status, 400)
    assert.equal((await call(`history?${query}`, token)).status, 400)
    assert.equal((await call(`settings?${query}`, token)).status, 400)
  }
  assert.equal(calls.length, count)
  for (const [id, suhu] of [['plc1', 1101], ['plc2', 394]]) {
    for (const endpoint of ['live', 'history', 'settings']) {
      assert.equal((await call(endpoint, token)).headers.get('x-dashboard-plc'), 'plc1')
      const result = await call(`${endpoint}?plc=${id}`, token)
      assert.equal(result.status, 200)
      assert.equal(result.headers.get('x-dashboard-plc'), id)
      assert.equal(calls.at(-1).id, id)
      const data = await result.json()
      if (endpoint === 'live') assert.equal(data.suhu, suhu)
      if (endpoint === 'history') {
        assert.equal(data[0].suhu, suhu)
        assert.deepEqual(calls.at(-1).args, [300, '1 hour'])
      }
      if (endpoint === 'settings') assert.equal(data.kwh_price, settings[id][0])
    }
  }
  unavailable = true
  const failed = await call('live?plc=plc2', token)
  assert.equal(failed.status, 503)
  assert.equal(failed.headers.get('x-dashboard-plc'), 'plc2')
  assert.doesNotMatch(await failed.text(), /private database/)
  assert.equal((await (await call('live?plc=plc1', token)).json()).suhu, 1101)
  unavailable = false
  const tariffs = { kwhPrice: 0, gasCostRef: 2000000 }
  for (const user of ['user', 'admin']) {
    const session = await loginAs(user)
    const expected = user === 'admin' ? 200 : 403
    const before = calls.length
    const saved = await call('settings?plc=plc2', session, tariffs)
    assert.equal(saved.status, expected)
    if (user === 'admin') {
      assert.equal(saved.headers.get('x-dashboard-plc'), 'plc2')
      assert.deepEqual(settings, { plc1: [1500, 2500000], plc2: [0, 2000000] })
    }
    for (const path of ['log', 'daily-efficiency-log']) {
      const time = path === 'log' ? 'T00:00' : ''
      const query = `plc=plc2&start=2026-01-01${time}&end=2026-01-02${time}`
      assert.equal((await call(`${path}?${query}`, session)).status, expected)
      if (user === 'admin') {
        assert.equal(calls.at(-1).id, 'plc2')
        assert.equal(calls.at(-1).args.length, 2)
        const first = await call(`${path}?${query.replace('plc2', 'plc1')}`, session)
        assert.equal(first.headers.get('x-dashboard-plc'), 'plc1')
        assert.equal(calls.at(-1).id, 'plc1')
        assert.equal((await call(`${path}?${query.replace('plc2', 'plc3')}`, session)).status, 400)
        for (const end of hourlyOrDaily(path)) {
          assert.equal((await call(`${path}?${query.replace('2026-01-02', end)}`, session)).status, 400)
        }
      }
    }
    if (user !== 'admin') assert.equal(calls.length, before)
    else {
      const n = calls.length
      for (const query of ['', '?plc=', '?plc=plc2&plc=plc1', '?plc=plc9', '?plc=plc1&plc_ip=x']) {
        assert.equal((await call(`settings${query}`, session, tariffs)).status, 400)
      }
      assert.equal((await call('settings?plc=plc2', session, { ...tariffs, role: 'admin' })).status, 400)
      assert.equal((await call('settings?plc=plc1', session, { ...tariffs, kwhPrice: -1 })).status, 400)
      assert.equal(calls.length, n)
      assert.equal((await call('settings?plc=plc1', session, tariffs)).status, 200)
      delete settings.plc2
      assert.equal((await call('settings?plc=plc2', session)).status, 409)
      assert.equal((await call('settings?plc=plc2', session, tariffs)).status, 409)
    }
  }
  assert(calls.every(({ sql }) => !sql.includes('plc_ip')))
})

function hourlyOrDaily(path) {
  return path === 'log' ? ['2025-12-31', '2040-01-01'] : ['2026-02-30']
}
