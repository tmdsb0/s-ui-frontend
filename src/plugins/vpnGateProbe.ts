// Batch probing of VPN Gate pool nodes, and the pool table's status
// filter / sort.
//
// The backend probes every node in the selected countries in the
// background (api/startVpnGateProbe), reports progress through
// api/getVpnGateProbe and as a `probe` summary inside getVpnGatePool,
// and can be stopped with api/cancelVpnGateProbe. A run has two phases:
// the batch itself (`phase: 'probing'`), then a sequential retry of the
// nodes that failed (`phase: 'retrying'`, with its own retry counters
// when the backend sends them). It also re-probes on
// a timer (probe_interval_minutes, 0 = off) and, with auto_failover on,
// moves a client whose exit node died to another usable node in the
// same country. Older backends send none of this: every parser here
// degrades to "not running / defaults" instead of throwing.

import { normalizeHealth, type HealthState, type NodeHealthRaw } from './exitHealth'

// The wire shape of a probe summary. Every field is optional and the
// numbers may arrive as strings (form-style backends), so nothing here
// trusts the types.
export interface VpnGateProbeRaw {
  running?: boolean | string
  total?: number | string
  done?: number | string
  // 'probing' for the batch, 'retrying' while failed nodes are retested
  // one by one. Absent on older backends (single-phase progress).
  phase?: string
  stage?: string
  // Retry-phase counters, under whichever name the backend chose; a
  // nested retry/recheck object is accepted too.
  retry_done?: number | string
  retry_total?: number | string
  retrying_done?: number | string
  retrying_total?: number | string
  retries_done?: number | string
  retries_total?: number | string
  recheck_done?: number | string
  recheck_total?: number | string
  second_done?: number | string
  second_total?: number | string
  retry?: { done?: number | string, total?: number | string } | null
  recheck?: { done?: number | string, total?: number | string } | null
  started_at?: string | number | null
  finished_at?: string | number | null
  interval_minutes?: number | string
  probe_interval_minutes?: number | string
  auto_failover?: boolean | string
  truncated?: boolean | string
}

export type ProbePhase = 'probing' | 'retrying'

export interface VpnGateProbe {
  running: boolean
  total: number
  done: number
  phase: ProbePhase
  // Retry-phase progress; 0/0 when the backend only reports the overall
  // done/total (which then already counts the current phase).
  retryDone: number
  retryTotal: number
  startedAt: string | number | null
  finishedAt: string | number | null
  intervalMinutes: number
  autoFailover: boolean
  truncated: boolean
}

export const IDLE_PROBE: VpnGateProbe = {
  running: false,
  total: 0,
  done: 0,
  phase: 'probing',
  retryDone: 0,
  retryTotal: 0,
  startedAt: null,
  finishedAt: null,
  intervalMinutes: 0,
  // Auto failover defaults on: a dead exit moving to a same-country
  // node is the behaviour the operator asked for, and a backend that
  // does not report the setting has not turned it off.
  autoFailover: true,
  truncated: false,
}

function toCount(value: number | string | undefined | null): number {
  const n = typeof value === 'string' ? Number(value) : value
  return typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
}

function toBool(value: boolean | string | undefined | null, fallback: boolean): boolean {
  if (typeof value === 'boolean') return value
  if (typeof value === 'string') {
    const v = value.trim().toLowerCase()
    if (v === 'true' || v === '1') return true
    if (v === 'false' || v === '0') return false
  }
  return fallback
}

function toTime(value: string | number | null | undefined): string | number | null {
  // 0 / '' mean "never", not the epoch.
  return value === 0 || value === '' || value == null ? null : value
}

function normalizePhase(raw: VpnGateProbeRaw): ProbePhase {
  switch ((raw.phase ?? raw.stage ?? '').trim().toLowerCase()) {
    case 'retrying':
    case 'retry':
    case 'rechecking':
    case 'recheck':
    case 'second':
    case 'second_pass':
      return 'retrying'
    default:
      // 'probing' and anything unrecognised (including no phase at all,
      // from an older backend) is the batch phase.
      return 'probing'
  }
}

export function normalizeProbe(raw: VpnGateProbeRaw | undefined | null): VpnGateProbe {
  if (!raw || typeof raw !== 'object') return { ...IDLE_PROBE }
  const total = toCount(raw.total)
  const retryObject = raw.retry && typeof raw.retry === 'object' ? raw.retry : raw.recheck
  const retryTotal = toCount(raw.retry_total ?? raw.retrying_total ?? raw.retries_total
    ?? raw.recheck_total ?? raw.second_total ?? retryObject?.total)
  return {
    running: toBool(raw.running, false),
    total,
    // Never report more done than there are nodes to probe.
    done: Math.min(toCount(raw.done), total > 0 ? total : toCount(raw.done)),
    phase: normalizePhase(raw),
    retryDone: Math.min(
      toCount(raw.retry_done ?? raw.retrying_done ?? raw.retries_done
        ?? raw.recheck_done ?? raw.second_done ?? retryObject?.done),
      retryTotal > 0 ? retryTotal : Number.MAX_SAFE_INTEGER,
    ),
    retryTotal,
    startedAt: toTime(raw.started_at),
    finishedAt: toTime(raw.finished_at),
    intervalMinutes: toCount(raw.interval_minutes ?? raw.probe_interval_minutes),
    autoFailover: toBool(raw.auto_failover, true),
    truncated: toBool(raw.truncated, false),
  }
}

// A probe summary may be the whole reply, nested under `probe` (the
// pool reply), or absent entirely (older backend / empty reply).
export function extractProbe(obj: unknown): VpnGateProbe | null {
  if (!obj || typeof obj !== 'object') return null
  const record = obj as Record<string, unknown>
  if (record.probe && typeof record.probe === 'object') {
    return normalizeProbe(record.probe as VpnGateProbeRaw)
  }
  if ('running' in record || 'total' in record || 'done' in record || 'phase' in record) {
    return normalizeProbe(record as VpnGateProbeRaw)
  }
  return null
}

export interface ProbeProgress {
  phase: ProbePhase
  labelKey: string
  done: number
  total: number
}

// What the progress line says: the batch phase counts every node, the
// retry phase counts only the failed nodes being retested. Retry
// counters win when the backend sends them; otherwise done/total already
// counts the current phase (and an older backend without a phase simply
// stays in the batch wording).
export function probeProgress(probe: VpnGateProbe): ProbeProgress {
  if (probe.phase === 'retrying') {
    const hasRetryCounts = probe.retryTotal > 0
    return {
      phase: 'retrying',
      labelKey: 'freeNode.probeRetrying',
      done: hasRetryCounts ? probe.retryDone : probe.done,
      total: hasRetryCounts ? probe.retryTotal : probe.total,
    }
  }
  return {
    phase: 'probing',
    labelKey: 'freeNode.probeRunning',
    done: probe.done,
    total: probe.total,
  }
}

export function probePercent(probe: VpnGateProbe): number {
  const { done, total } = probeProgress(probe)
  if (total <= 0) return probe.running ? 0 : 100
  return Math.min(100, Math.round((done / total) * 100))
}

// --- Pool table status filter and sort -----------------------------------

// 'untested' is the unknown state: no probe result yet. It is kept
// apart from 'connecting' so a node being probed right now is not
// read as never tested.
export type HealthFilter = 'all' | 'ready' | 'failed' | 'connecting' | 'untested'
export type HealthSort = 'default' | 'readyFirst' | 'latency' | 'lastCheck'

export function healthBucket(state: HealthState): Exclude<HealthFilter, 'all'> {
  return state === 'unknown' ? 'untested' : state
}

export interface HealthCounts {
  all: number
  ready: number
  failed: number
  connecting: number
  untested: number
}

export function countByHealth<T extends { health?: NodeHealthRaw | null }>(nodes: T[]): HealthCounts {
  const counts: HealthCounts = { all: nodes.length, ready: 0, failed: 0, connecting: 0, untested: 0 }
  for (const node of nodes) {
    counts[healthBucket(normalizeHealth(node.health).state)] += 1
  }
  return counts
}

export function filterByHealth<T extends { health?: NodeHealthRaw | null }>(
  nodes: T[],
  filter: HealthFilter,
): T[] {
  if (filter === 'all') return [...nodes]
  return nodes.filter(node => healthBucket(normalizeHealth(node.health).state) === filter)
}

const STATE_RANK: Record<HealthState, number> = {
  ready: 0,
  connecting: 1,
  unknown: 2,
  failed: 3,
}

function checkTime(value: string | number | null): number {
  if (value == null) return 0
  const ms = typeof value === 'number'
    ? (value < 1e12 ? value * 1000 : value)
    : new Date(value).getTime()
  return Number.isNaN(ms) ? 0 : ms
}

// Sorted copy of the rows; the input order is the tie-breaker so the
// table does not reshuffle equal rows on every poll. 'readyFirst'
// pins usable nodes to the top (then connecting, untested, failed);
// 'latency' puts the fastest measured exit first and unmeasured
// nodes last; 'lastCheck' puts the most recently probed first.
export function sortByHealth<T extends { health?: NodeHealthRaw | null }>(
  nodes: T[],
  sort: HealthSort,
): T[] {
  if (sort === 'default') return [...nodes]
  return nodes
    .map((node, index) => ({ node, index, health: normalizeHealth(node.health) }))
    .sort((a, b) => {
      // Unmeasured latency sorts last without Infinity arithmetic
      // (Infinity - Infinity is NaN, which would corrupt the order).
      const latencyDiff = (): number => {
        if (a.health.latencyMs == null && b.health.latencyMs == null) return 0
        if (a.health.latencyMs == null) return 1
        if (b.health.latencyMs == null) return -1
        return a.health.latencyMs - b.health.latencyMs
      }
      let diff: number
      if (sort === 'readyFirst') {
        diff = STATE_RANK[a.health.state] - STATE_RANK[b.health.state]
        if (diff === 0) diff = latencyDiff()
      } else if (sort === 'latency') {
        diff = latencyDiff()
      } else {
        diff = checkTime(b.health.lastCheck) - checkTime(a.health.lastCheck)
      }
      return diff !== 0 ? diff : a.index - b.index
    })
    .map(entry => entry.node)
}
