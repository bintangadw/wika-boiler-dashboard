// Both the dashboard and the API use this list. Only the ID travels in requests.
export const plcs = [
  { id: 'plc1', name: 'PLC 1', line: 'Jalur 2', ip: '192.168.2.100' },
  { id: 'plc2', name: 'PLC 2', line: 'Jalur 5', ip: '192.168.2.101' },
]

export const plcPath = plc => `/dashboard/${plc.id}`
export const overviewPath = '/dashboard/overview'

export function routeAtPath(pathname) {
  const path = pathname.replace(/\/$/, '') || '/'
  if (path === '/') return { kind: 'plc', plc: plcs[0], redirect: true }
  if (path === overviewPath) return { kind: 'overview', plc: null }
  const plc = plcs.find(item => plcPath(item) === path)
  return plc ? { kind: 'plc', plc } : null
}

export function plcAtPath(path) {
  return routeAtPath(path)?.plc ?? plcs[0]
}
