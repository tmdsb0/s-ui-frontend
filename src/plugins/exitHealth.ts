// Health of a VPN Gate exit node, as the backend reports it.
//
// A materialised endpoint existing is not the same as the OpenVPN tunnel
// behind it carrying traffic: a freshly picked node spends a while
// connecting (dialling through WARP, handshake, route setup) and may fail
// outright. The backend therefore reports, per pool node, a `health`
// object, and per node test a `category`. Older backends send neither —
// everything here degrades to 'unknown' / an inference from ok+error
// instead of claiming the node works.

export type HealthState = 'connecting' | 'ready' | 'failed' | 'unknown'

// The wire shape. Every field is optional: a backend that has not checked
// a node yet sends state 'unknown' (or no health at all).
export interface NodeHealthRaw {
  state?: string
  exit_ip?: string
  latency_ms?: number | null
  // Older test replies name the same number delay_ms.
  delay_ms?: number | null
  // Unix seconds or a date string, depending on the endpoint.
  last_check?: string | number | null
  error?: string
  // Failure classification ('timeout' | 'auth_failed' | 'unreachable' |
  // 'error'), when the backend classifies the last probe.
  category?: string
  // The last check is old enough that the state may no longer hold.
  stale?: boolean
}

export interface NodeHealth {
  state: HealthState
  exitIp: string
  latencyMs: number | null
  lastCheck: string | number | null
  error: string
  category: string
  stale: boolean
}

const UNKNOWN_HEALTH: NodeHealth = {
  state: 'unknown',
  exitIp: '',
  latencyMs: null,
  lastCheck: null,
  error: '',
  category: '',
  stale: false,
}

export function normalizeHealthState(state: string | undefined | null): HealthState {
  switch ((state ?? '').trim().toLowerCase()) {
    case 'connecting':
    case 'pending':
    case 'starting':
      return 'connecting'
    case 'ready':
    case 'ok':
    case 'online':
      return 'ready'
    case 'failed':
    case 'error':
    case 'offline':
      return 'failed'
    default:
      return 'unknown'
  }
}

export function normalizeHealth(raw: NodeHealthRaw | undefined | null): NodeHealth {
  if (!raw || typeof raw !== 'object') return { ...UNKNOWN_HEALTH }
  const latency = raw.latency_ms ?? raw.delay_ms
  const lastCheck = raw.last_check
  return {
    state: normalizeHealthState(raw.state),
    exitIp: raw.exit_ip ?? '',
    latencyMs: typeof latency === 'number' && Number.isFinite(latency) ? latency : null,
    // 0 / '' mean "never checked", not the epoch.
    lastCheck: lastCheck === 0 || lastCheck === '' ? null : (lastCheck ?? null),
    error: raw.error ?? '',
    category: (raw.category ?? '').trim().toLowerCase(),
    stale: raw.stale === true,
  }
}

// Health for one client's exit, merging the sources getClientExits may
// carry: an explicit per-client health wins, then the offline flag (the
// pinned node left the pool — that is a failure with a reason), then the
// pool node's own health. Nothing reported at all stays 'unknown'.
export function mergeClientExitHealth(
  explicit: NodeHealthRaw | undefined | null,
  offline: boolean | undefined,
  offlineError: string | undefined | null,
  poolNode: NodeHealthRaw | undefined | null,
): NodeHealth {
  if (explicit && normalizeHealthState(explicit.state) !== 'unknown') {
    return normalizeHealth(explicit)
  }
  if (offline) {
    return { ...UNKNOWN_HEALTH, state: 'failed', error: offlineError ?? '' }
  }
  if (explicit) return normalizeHealth(explicit)
  return normalizeHealth(poolNode)
}

export interface HealthDisplay {
  state: HealthState
  // Vuetify colour name for the chip.
  color: string
  labelKey: string
  spinning: boolean
}

export function healthDisplay(health: NodeHealthRaw | NodeHealth | undefined | null): HealthDisplay {
  const state = health && 'state' in health && 'exitIp' in health
    ? (health as NodeHealth).state
    : normalizeHealth(health as NodeHealthRaw | undefined).state
  switch (state) {
    case 'connecting':
      return { state, color: 'warning', labelKey: 'freeNode.healthConnecting', spinning: true }
    case 'ready':
      return { state, color: 'success', labelKey: 'freeNode.healthReady', spinning: false }
    case 'failed':
      return { state, color: 'error', labelKey: 'freeNode.healthFailed', spinning: false }
    default:
      return { state: 'unknown', color: 'grey', labelKey: 'freeNode.healthUnknown', spinning: false }
  }
}

export function anyConnecting(nodes: { health?: NodeHealthRaw | null }[] | undefined | null): boolean {
  return (nodes ?? []).some(n => normalizeHealthState(n.health?.state) === 'connecting')
}

// --- Node test results ---------------------------------------------------

export type TestCategory = 'ok' | 'timeout' | 'auth_failed' | 'unreachable' | 'error'

export interface NodeTestRaw {
  ok?: boolean
  category?: string
  exit_ip?: string
  latency_ms?: number | null
  delay_ms?: number | null
  error?: string
}

// The category the UI shows. The backend's own category wins; without one
// (older backend) it is inferred from ok and the error text, so the old
// "endpoint is not ready yet" reads as a wait/timeout rather than a hard
// failure the moment it is clicked.
export function normalizeTestCategory(raw: NodeTestRaw | undefined | null): TestCategory {
  switch ((raw?.category ?? '').trim().toLowerCase()) {
    case 'ok':
      return 'ok'
    case 'timeout':
      return 'timeout'
    case 'auth_failed':
      return 'auth_failed'
    case 'unreachable':
      return 'unreachable'
    case 'error':
      return 'error'
  }
  if (raw?.ok) return 'ok'
  const error = (raw?.error ?? '').toLowerCase()
  if (/not ready|timeout|timed out|deadline/.test(error)) return 'timeout'
  if (/auth|handshake|tls|certificate|credentials/.test(error)) return 'auth_failed'
  if (/unreachable|no route|connection refused|network is/.test(error)) return 'unreachable'
  return 'error'
}

export interface TestCategoryDisplay {
  category: TestCategory
  color: string
  labelKey: string
}

export function testCategoryDisplay(raw: NodeTestRaw | undefined | null): TestCategoryDisplay {
  const category = normalizeTestCategory(raw)
  switch (category) {
    case 'ok':
      return { category, color: 'success', labelKey: 'freeNode.testCategoryOk' }
    case 'timeout':
      return { category, color: 'warning', labelKey: 'freeNode.testCategoryTimeout' }
    case 'auth_failed':
      return { category, color: 'error', labelKey: 'freeNode.testCategoryAuthFailed' }
    case 'unreachable':
      return { category, color: 'error', labelKey: 'freeNode.testCategoryUnreachable' }
    default:
      return { category, color: 'error', labelKey: 'freeNode.testCategoryError' }
  }
}

// What to tell the operator right after an exit was set: only a ready node
// is usable now. Connecting (or not yet checked) is "set, still
// connecting"; failed names the failure instead of pretending success.
export type SetExitNotice = 'ready' | 'connecting' | 'failed'

export function setExitNotice(health: NodeHealthRaw | NodeHealth | undefined | null): SetExitNotice {
  const state = healthDisplay(health).state
  if (state === 'ready') return 'ready'
  if (state === 'failed') return 'failed'
  return 'connecting'
}
