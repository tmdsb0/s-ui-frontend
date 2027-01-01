// Per-client exit status beyond the stored pin: which node is
// actually serving the client now (`current`), and the last automatic
// failover (`last_switch`), as api/getClientExits reports them.
//
// The reply's established shape is parallel maps keyed by client name
// (exits / offline / health), so `current` and `last_switch` are read
// that way first; a per-user object map or list (`users` / `clients` /
// `details`, each entry carrying current + last_switch) is accepted
// too. Every field is optional — an older backend sends none of it
// and the UI simply shows the pin, as before.

import { normalizeHealthState, type NodeHealthRaw } from './exitHealth'

// One node reference: a bare contract value ('vpngate:<hostname>|<ip>'),
// a hostname/ip pair, or a fuller pool-node-like object.
export interface ExitNodeRefRaw {
  hostname?: string
  ip?: string
  exit_ip?: string
  country?: string
  country_long?: string
  country_short?: string
  node?: string
  value?: string
  tag?: string
}

export interface ClientExitCurrentRaw extends ExitNodeRefRaw {
  // The backend's per-client current: { node_id, country, exit_ip,
  // alert } -- alert is set while the pinned node is dead but could
  // not be replaced (fail-closed).
  node_id?: string
  alert?: string
  // Reason the exit is unusable, when the backend names it here
  // instead of (or besides) alert / health.error.
  error?: string
  health?: NodeHealthRaw
  state?: string
  offline?: boolean
  available?: boolean
  no_available?: boolean
}

export interface LastSwitchRaw {
  from?: string | ExitNodeRefRaw | null
  to?: string | ExitNodeRefRaw | null
  at?: string | number | null
  reason?: string
}

export interface ClientExitCurrent {
  // "Japan 203.0.113.9" style label, '' when nothing identifiable.
  label: string
  country: string
  ip: string
  health?: NodeHealthRaw
  // True only when the backend says no usable node is left (or the
  // serving node is offline/failed): traffic is stopped, fail-closed.
  noAvailable: boolean
  // The backend's own reason for the no-available state (alert /
  // error / health.error), '' when it gave none. Shown verbatim next
  // to the red label so "no usable exit" always says why.
  alert: string
}

export interface LastSwitch {
  fromLabel: string
  toLabel: string
  at: string | number | null
  reason: string
}

export interface ClientExitStatus {
  current: ClientExitCurrent | null
  lastSwitch: LastSwitch | null
}

const EMPTY_STATUS: ClientExitStatus = { current: null, lastSwitch: null }

// 'vpngate:<hostname>|<ip>' -> { hostname, ip }; anything else is
// shown as-is (it is already a human-meaningful value).
export function nodeRefLabel(ref: string | ExitNodeRefRaw | null | undefined): string {
  if (!ref) return ''
  if (typeof ref === 'string') {
    const match = /^(?:vpngate:)?([^|\s]+)\|(.+)$/.exec(ref.trim())
    return match ? `${match[1]} ${match[2]}` : ref.trim()
  }
  const country = ref.country_long || ref.country || ref.country_short || ''
  const ip = ref.ip || ref.exit_ip || ''
  const label = [country, ip].filter(Boolean).join(' ')
  if (label) return label
  if (ref.hostname) return ref.hostname
  return nodeRefLabel(ref.node || ref.value || ref.tag || '')
}

export function normalizeCurrent(raw: ClientExitCurrentRaw | string | null | undefined): ClientExitCurrent | null {
  if (!raw) return null
  if (typeof raw === 'string') {
    const label = nodeRefLabel(raw)
    return label
      ? { label, country: '', ip: '', noAvailable: false, alert: '' }
      : null
  }
  if (typeof raw !== 'object') return null
  const country = raw.country_long || raw.country || raw.country_short || ''
  const ip = raw.ip || raw.exit_ip || ''
  const state = normalizeHealthState(raw.state ?? raw.health?.state)
  const noAvailable = raw.no_available === true
    || raw.available === false
    || raw.offline === true
    || state === 'failed'
    || !!(raw.alert && raw.alert.trim())
  const label = nodeRefLabel(raw) || nodeRefLabel(raw.node_id)
  if (!label && !noAvailable) return null
  const alert = (raw.alert ?? '').trim() || (raw.error ?? '').trim()
    || (raw.health?.error ?? '').trim()
  return { label, country, ip, health: raw.health, noAvailable, alert }
}

export function normalizeLastSwitch(raw: LastSwitchRaw | null | undefined): LastSwitch | null {
  if (!raw || typeof raw !== 'object') return null
  const fromLabel = nodeRefLabel(raw.from)
  const toLabel = nodeRefLabel(raw.to)
  const at = raw.at === 0 || raw.at === '' ? null : (raw.at ?? null)
  const reason = (raw.reason ?? '').trim()
  if (!fromLabel && !toLabel && at == null && !reason) return null
  return { fromLabel, toLabel, at, reason }
}

interface PerUserRaw {
  current?: ClientExitCurrentRaw | string | null
  last_switch?: LastSwitchRaw | null
  lastSwitch?: LastSwitchRaw | null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

// Reads every client's current/last_switch out of a getClientExits
// reply, whichever of the tolerated shapes it arrived in. Clients
// with neither are simply absent from the result.
export function parseClientExitStatuses(obj: unknown): Record<string, ClientExitStatus> {
  const result: Record<string, ClientExitStatus> = {}
  if (!isRecord(obj)) return result

  const put = (name: string, entry: PerUserRaw) => {
    const status: ClientExitStatus = {
      current: normalizeCurrent(entry.current),
      lastSwitch: normalizeLastSwitch(entry.last_switch ?? entry.lastSwitch),
    }
    if (status.current || status.lastSwitch) {
      const prev = result[name] ?? EMPTY_STATUS
      result[name] = {
        current: status.current ?? prev.current,
        lastSwitch: status.lastSwitch ?? prev.lastSwitch,
      }
    }
  }

  // Parallel maps: { current: {name: {...}}, last_switch: {name: {...}} }
  const currentMap = isRecord(obj.current) ? obj.current : null
  const switchMap = isRecord(obj.last_switch)
    ? obj.last_switch
    : (isRecord(obj.lastSwitch) ? obj.lastSwitch : null)
  // A `current` that is itself one node (has ip/hostname) is not a map.
  const currentIsMap = currentMap != null
    && !('ip' in currentMap || 'hostname' in currentMap || 'exit_ip' in currentMap)
  if (currentIsMap && currentMap) {
    for (const [name, current] of Object.entries(currentMap)) {
      put(name, { current: current as ClientExitCurrentRaw })
    }
  }
  if (switchMap && !('from' in switchMap || 'to' in switchMap)) {
    for (const [name, lastSwitch] of Object.entries(switchMap)) {
      put(name, { last_switch: lastSwitch as LastSwitchRaw })
    }
  }

  // Per-user objects: { users|clients|details: {name: {...}} } or a
  // list of { name|client, current, last_switch }.
  for (const key of ['users', 'clients', 'details']) {
    const container = obj[key]
    if (isRecord(container)) {
      for (const [name, entry] of Object.entries(container)) {
        if (isRecord(entry)) put(name, entry as PerUserRaw)
      }
    } else if (Array.isArray(container)) {
      for (const entry of container) {
        if (!isRecord(entry)) continue
        const name = entry.name ?? entry.client
        if (typeof name === 'string' && name) put(name, entry as PerUserRaw)
      }
    }
  }
  return result
}

// Known failover reason codes get a translated label; anything else
// is the backend's own words and is shown verbatim.
const REASON_LABEL_KEYS: Record<string, string> = {
  probe_failed: 'freeNode.switchReasonProbeFailed',
  health_failed: 'freeNode.switchReasonProbeFailed',
  node_failed: 'freeNode.switchReasonProbeFailed',
  node_offline: 'freeNode.switchReasonOffline',
  offline: 'freeNode.switchReasonOffline',
  auto_failover: 'freeNode.switchReasonAuto',
  failover: 'freeNode.switchReasonAuto',
  no_available: 'freeNode.switchReasonNoAvailable',
  manual: 'freeNode.switchReasonManual',
}

export function switchReasonLabelKey(reason: string): string | null {
  return REASON_LABEL_KEYS[reason.trim().toLowerCase()] ?? null
}
