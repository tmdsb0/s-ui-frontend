// Health of a VPN Gate exit node, as the backend reports it.
//
// A materialised endpoint existing is not the same as the OpenVPN tunnel
// behind it carrying traffic: a freshly picked node spends a while
// connecting (dialling through WARP, handshake, route setup) and may fail
// outright. The backend therefore reports, per pool node, a `health`
// object, and per node test a `category`. Older backends send neither —
// everything here degrades to 'unknown' / an inference from ok+error
// instead of claiming the node works.
//
// Batch probing is debounced on the backend: a node that was ready stays
// ready through one failed retest, carrying the failure as a pending-
// confirmation hint (`error` / failure `category` / `stale`, or an
// explicit pending flag) until a sequential retry settles it. The
// display helpers therefore never downgrade a ready node for a hint, and
// never show a failure for a node that is still connecting or waiting
// for its retry. Error text is shown short: known long English errors
// map to the concise category label, anything else is truncated.
//
// A connecting node also carries `connecting_since` (when this attempt
// started) and `failover_deadline` (when the backend will judge it dead
// and auto-switch a bound client to a usable same-country node), both
// unix seconds. The connecting display is built from those so the
// spinner always says how long it has been waiting and when the
// failover is due, instead of spinning with no information. Older
// backends send neither: the elapsed time is then unknown and only the
// generic "about 2 minutes" hint can be shown.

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
  // Failure classification ('ok' | 'timeout' | 'auth_failed' |
  // 'unreachable' | 'error'), when the backend classifies the last probe.
  // On a ready node this is the pending-confirmation hint, not the state.
  category?: string
  // The last check is old enough that the state may no longer hold; on a
  // ready node it can also carry the pending-confirmation hint.
  stale?: boolean | string
  // Explicit pending-confirmation flag, when the backend sends one
  // instead of (or besides) the error/stale hint.
  pending_confirm?: boolean | string
  pending_confirmation?: boolean | string
  needs_confirm?: boolean | string
  unconfirmed?: boolean | string
  // Unix seconds: when the current connecting attempt started, and
  // when it will be judged dead / auto-switched if still not ready.
  // Numeric strings are accepted too (form-style backends).
  connecting_since?: number | string | null
  failover_deadline?: number | string | null
  // Why the last failover attempt did not move a dead pinned exit;
  // the backend retries on a short cooldown.
  failover_error?: string | null
}

export interface NodeHealth {
  state: HealthState
  exitIp: string
  latencyMs: number | null
  lastCheck: string | number | null
  error: string
  category: string
  stale: boolean
  pendingConfirm: boolean
  // Unix seconds, null when the backend did not report them.
  connectingSince: number | null
  failoverDeadline: number | null
  failoverError: string
}

const UNKNOWN_HEALTH: NodeHealth = {
  state: 'unknown',
  exitIp: '',
  latencyMs: null,
  lastCheck: null,
  error: '',
  category: '',
  stale: false,
  pendingConfirm: false,
  connectingSince: null,
  failoverDeadline: null,
  failoverError: '',
}

// Unix seconds from a number or numeric string; 0 / '' / garbage mean
// "not reported". A millisecond value (>= 1e12) is scaled down, the
// same convention last_check display already uses.
function toUnixSeconds(value: number | string | null | undefined): number | null {
  const n = typeof value === 'string' ? Number(value.trim()) : value
  if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0) return null
  return Math.floor(n >= 1e12 ? n / 1000 : n)
}

function toFlag(value: boolean | string | undefined | null): boolean {
  if (typeof value === 'boolean') return value
  if (typeof value === 'string') {
    const v = value.trim().toLowerCase()
    return v === 'true' || v === '1'
  }
  return false
}

export function normalizeHealthState(state: string | undefined | null): HealthState {
  switch ((state ?? '').trim().toLowerCase()) {
    // Probing / queued-for-retry nodes are still connecting as far as
    // the operator is concerned — they must not read as failed before
    // the retry settles them.
    case 'connecting':
    case 'pending':
    case 'starting':
    case 'probing':
    case 'testing':
    case 'checking':
    case 'retrying':
    case 'rechecking':
    case 'pending_confirm':
    case 'confirming':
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
    stale: toFlag(raw.stale),
    pendingConfirm: toFlag(raw.pending_confirm ?? raw.pending_confirmation
      ?? raw.needs_confirm ?? raw.unconfirmed),
    connectingSince: toUnixSeconds(raw.connecting_since),
    failoverDeadline: toUnixSeconds(raw.failover_deadline),
    failoverError: raw.failover_error ?? '',
  }
}

function asHealth(health: NodeHealthRaw | NodeHealth | undefined | null): NodeHealth {
  return health && 'exitIp' in health
    ? health as NodeHealth
    : normalizeHealth(health as NodeHealthRaw | undefined)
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
  const pool = normalizeHealth(poolNode)
  if (explicit && normalizeHealthState(explicit.state) !== 'unknown') {
    const merged = normalizeHealth(explicit)
    // The per-client report wins on state, but a connecting attempt's
    // timestamps may only be on the pool node (or vice versa): fill
    // the gaps so the waiting display never loses them to the merge.
    if (merged.connectingSince == null) merged.connectingSince = pool.connectingSince
    if (merged.failoverDeadline == null) merged.failoverDeadline = pool.failoverDeadline
    if (!merged.error) merged.error = pool.error
    if (!merged.failoverError) merged.failoverError = pool.failoverError
    return merged
  }
  if (offline) {
    return {
      ...UNKNOWN_HEALTH,
      state: 'failed',
      error: offlineError || pool.error || normalizeHealth(explicit).error,
    }
  }
  if (explicit) {
    const merged = normalizeHealth(explicit)
    // An explicit 'unknown' with a pool node that is connecting is the
    // pool node's attempt: keep its state and timestamps rather than
    // claiming nothing is happening.
    if (pool.state === 'connecting') {
      return {
        ...pool,
        connectingSince: merged.connectingSince ?? pool.connectingSince,
        failoverDeadline: merged.failoverDeadline ?? pool.failoverDeadline,
      }
    }
    if (merged.connectingSince == null) merged.connectingSince = pool.connectingSince
    if (merged.failoverDeadline == null) merged.failoverDeadline = pool.failoverDeadline
    return merged
  }
  return pool
}

// --- Failure categories and short error text ------------------------------

export type TestCategory = 'ok' | 'timeout' | 'auth_failed' | 'unreachable' | 'error'

const CATEGORY_LABEL_KEYS: Record<TestCategory, string> = {
  ok: 'freeNode.testCategoryOk',
  timeout: 'freeNode.testCategoryTimeout',
  auth_failed: 'freeNode.testCategoryAuthFailed',
  unreachable: 'freeNode.testCategoryUnreachable',
  error: 'freeNode.testCategoryError',
}

const CATEGORY_COLORS: Record<TestCategory, string> = {
  ok: 'success',
  timeout: 'warning',
  auth_failed: 'error',
  unreachable: 'error',
  error: 'error',
}

function knownCategory(category: string): TestCategory | null {
  switch (category.trim().toLowerCase()) {
    case 'ok':
    case 'timeout':
    case 'auth_failed':
    case 'unreachable':
    case 'error':
      return category.trim().toLowerCase() as TestCategory
    default:
      return null
  }
}

// Classify an error message when no category was sent. Timeout is checked
// first so "handshake timeout" / "still connecting" read as a handshake
// that ran out of time, not as an authentication rejection. The backend's
// own short Chinese messages classify too, so they can be re-labelled in
// the UI language instead of shown verbatim.
function inferCategory(error: string): TestCategory {
  const text = error.toLowerCase()
  if (/still connecting|not ready|timed? ?out|deadline|超时/.test(text)) return 'timeout'
  if (/auth|认证|鉴权|credentials|certificate|tls handshake|handshake (failed|error)|permission denied/.test(text)) return 'auth_failed'
  if (/unreachable|no route|connection refused|network is|无响应|不可达|连接被拒/.test(text)) return 'unreachable'
  return 'error'
}

export interface ShortErrorDisplay {
  // Set when the error is a known failure (long English, or the backend's
  // short Chinese): show this concise label instead of the raw text.
  labelKey: string | null
  // Unmapped error text, already truncated so it cannot flood the row.
  // '' when labelKey carries the whole message (or there is no error).
  text: string
}

const SHORT_ERROR_MAX = 32

export function shortErrorDisplay(error: string | undefined | null): ShortErrorDisplay {
  const trimmed = (error ?? '').trim()
  if (!trimmed) return { labelKey: null, text: '' }
  const category = inferCategory(trimmed)
  // 'error' is also the fallback for anything unrecognised, so only treat
  // it as known when the message actually says so; other categories are
  // always a positive match.
  if (category !== 'error' || /探测(异常|失败)|probe (error|failed)/i.test(trimmed)) {
    return { labelKey: CATEGORY_LABEL_KEYS[category], text: '' }
  }
  return {
    labelKey: null,
    text: trimmed.length > SHORT_ERROR_MAX ? `${trimmed.slice(0, SHORT_ERROR_MAX)}…` : trimmed,
  }
}

// The category a health record's failure belongs to, or null when it
// carries no failure at all. The backend's category wins; without one the
// error text is classified. A ready node's category/error is its
// pending-confirmation hint, so this is also how that hint is detected.
function healthFailureCategory(health: NodeHealth): TestCategory | null {
  const category = knownCategory(health.category)
  if (category && category !== 'ok') return category
  if (health.error.trim()) return inferCategory(health.error)
  return null
}

// True while a ready node carries a failed retest that a retry has not
// settled yet. The node stays usable; this only drives the muted hint.
export function healthPendingConfirm(
  health: NodeHealthRaw | NodeHealth | undefined | null,
): boolean {
  const normalized = asHealth(health)
  return normalized.state === 'ready'
    && (normalized.pendingConfirm || healthFailureCategory(normalized) != null)
}

export interface HealthDisplay {
  state: HealthState
  // Vuetify colour name for the chip.
  color: string
  labelKey: string
  spinning: boolean
  // Ready but carrying a pending-confirmation hint: still green/usable.
  pendingConfirm: boolean
}

export function healthDisplay(health: NodeHealthRaw | NodeHealth | undefined | null): HealthDisplay {
  const normalized = asHealth(health)
  const { state } = normalized
  switch (state) {
    case 'connecting':
      return { state, color: 'warning', labelKey: 'freeNode.healthConnecting', spinning: true, pendingConfirm: false }
    case 'ready':
      // A pending-confirmation hint never downgrades a ready node.
      return {
        state,
        color: 'success',
        labelKey: 'freeNode.healthReady',
        spinning: false,
        pendingConfirm: healthPendingConfirm(normalized),
      }
    case 'failed': {
      // Name the failure concisely （握手超时 / 认证被拒 / 无响应 /
      // 探测异常） when it is classified; plain 失败 only when the
      // backend gave no reason at all.
      const category = healthFailureCategory(normalized)
      return category
        ? { state, color: CATEGORY_COLORS[category], labelKey: CATEGORY_LABEL_KEYS[category], spinning: false, pendingConfirm: false }
        : { state, color: 'error', labelKey: 'freeNode.healthFailed', spinning: false, pendingConfirm: false }
    }
    default:
      return { state: 'unknown', color: 'grey', labelKey: 'freeNode.healthUnknown', spinning: false, pendingConfirm: false }
  }
}

export interface HealthDetailDisplay {
  labelKey: string
  // Short unmapped error text to append after the label, '' when the
  // label already says it all.
  text: string
  tone: 'error' | 'warning' | 'muted'
  pendingConfirm: boolean
}

// The secondary line under a node's status chip, or null when there is
// nothing to add. Ready nodes only ever get the muted pending/stale hint;
// connecting and untested nodes get no failure line at all, even when a
// previous error is still attached while they wait for their retry.
export function healthDetailDisplay(
  health: NodeHealthRaw | NodeHealth | undefined | null,
): HealthDetailDisplay | null {
  const normalized = asHealth(health)
  if (normalized.state === 'ready') {
    if (healthPendingConfirm(normalized)) {
      return { labelKey: 'freeNode.healthPendingConfirm', text: '', tone: 'muted', pendingConfirm: true }
    }
    if (normalized.stale) {
      return { labelKey: 'freeNode.healthStale', text: '', tone: 'muted', pendingConfirm: false }
    }
    return null
  }
  if (normalized.state !== 'failed') return null
  const category = healthFailureCategory(normalized)
  if (!category) return null
  return {
    labelKey: CATEGORY_LABEL_KEYS[category],
    // The category label is already the chip text; only an unmapped short
    // reason adds information next to it.
    text: shortErrorDisplay(normalized.error).text,
    tone: category === 'timeout' ? 'warning' : 'error',
    pendingConfirm: false,
  }
}

// --- Connecting wait display ---------------------------------------------
//
// One shape for every surface that shows a connecting exit (client edit
// dialog, client list chip, free-node status column): how long it has
// been waiting, and when the backend will judge it dead and
// auto-switch to a usable same-country node. `nowSeconds` is passed in
// so callers drive it from a 1s tick and tests stay deterministic.

// "45秒" / "1分5秒" / "1小时2分" for Chinese locales, "45s" / "1m 5s" /
// "1h 2m" otherwise. Negative / non-finite input clamps to 0.
export function formatDurationSeconds(seconds: number, locale?: string | null): string {
  const total = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0
  const zh = (locale ?? '').toLowerCase().startsWith('zh')
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = total % 60
  if (hours > 0) return zh ? `${hours}小时${minutes}分` : `${hours}h ${minutes}m`
  if (minutes > 0) return zh ? `${minutes}分${secs}秒` : `${minutes}m ${secs}s`
  return zh ? `${secs}秒` : `${secs}s`
}

export interface ConnectingDisplay {
  // Seconds since connecting_since, null when the backend did not
  // report it (older backend): no elapsed claim is made then.
  elapsedSeconds: number | null
  elapsedText: string
  // Seconds until failover_deadline, null when not reported. Clamped
  // at 0; `overdue` says the deadline has already passed and the
  // switch / next status refresh is what is being waited on now.
  remainingSeconds: number | null
  remainingText: string
  overdue: boolean
  // Backend reason the last switch attempt failed (retrying), '' if none.
  failoverError: string
  // i18n key for the hint line, with {duration} = remainingText when
  // the countdown wording is used.
  hintLabelKey: string
}

// Null unless the node is connecting. With a deadline the hint counts
// down to the expected judge-dead / auto-switch moment; past it, the
// hint says so instead of counting negative; without one it falls
// back to the generic about-2-minutes wording.
export function connectingDisplay(
  health: NodeHealthRaw | NodeHealth | undefined | null,
  nowSeconds: number,
  locale?: string | null,
): ConnectingDisplay | null {
  const normalized = asHealth(health)
  if (normalized.state !== 'connecting') return null
  const now = Number.isFinite(nowSeconds) ? nowSeconds : Date.now() / 1000
  const elapsedSeconds = normalized.connectingSince == null
    ? null
    : Math.max(0, Math.floor(now - normalized.connectingSince))
  const remainingRaw = normalized.failoverDeadline == null
    ? null
    : Math.floor(normalized.failoverDeadline - now)
  const overdue = remainingRaw != null && remainingRaw <= 0
  const remainingSeconds = remainingRaw == null ? null : Math.max(0, remainingRaw)
  return {
    elapsedSeconds,
    elapsedText: elapsedSeconds == null ? '' : formatDurationSeconds(elapsedSeconds, locale),
    remainingSeconds,
    remainingText: remainingSeconds == null ? '' : formatDurationSeconds(remainingSeconds, locale),
    overdue,
    failoverError: normalized.failoverError,
    hintLabelKey: remainingRaw == null
      ? 'freeNode.healthConnectingFailoverHint'
      : overdue
        ? 'freeNode.healthConnectingFailoverDue'
        : 'freeNode.healthConnectingFailoverIn',
  }
}

export function anyConnecting(nodes: { health?: NodeHealthRaw | null }[] | undefined | null): boolean {
  return (nodes ?? []).some(n => normalizeHealthState(n.health?.state) === 'connecting')
}

// --- Node test results ---------------------------------------------------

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
  const category = knownCategory(raw?.category ?? '')
  if (category) return category
  if (raw?.ok) return 'ok'
  return inferCategory(raw?.error ?? '')
}

export interface TestCategoryDisplay {
  category: TestCategory
  color: string
  labelKey: string
}

export function testCategoryDisplay(raw: NodeTestRaw | undefined | null): TestCategoryDisplay {
  const category = normalizeTestCategory(raw)
  return { category, color: CATEGORY_COLORS[category], labelKey: CATEGORY_LABEL_KEYS[category] }
}

// What to tell the operator right after an exit was set: only a ready node
// is usable now. Connecting (or not yet checked) is "set, still
// connecting"; failed names the failure instead of pretending success. A
// ready node with a pending-confirmation hint is still ready.
export type SetExitNotice = 'ready' | 'connecting' | 'failed'

export function setExitNotice(health: NodeHealthRaw | NodeHealth | undefined | null): SetExitNotice {
  const state = healthDisplay(health).state
  if (state === 'ready') return 'ready'
  if (state === 'failed') return 'failed'
  return 'connecting'
}
