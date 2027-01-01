import { describe, it, expect } from 'vitest'
import {
  countByHealth,
  extractProbe,
  filterByHealth,
  healthBucket,
  normalizeProbe,
  probePercent,
  probeProgress,
  sortByHealth,
} from './vpnGateProbe'

describe('normalizeProbe', () => {
  it('passes a running probe through', () => {
    expect(normalizeProbe({
      running: true, total: 40, done: 17, started_at: 1700000000,
      interval_minutes: 30, auto_failover: false, truncated: true,
    })).toEqual({
      running: true, total: 40, done: 17, phase: 'probing', retryDone: 0, retryTotal: 0,
      startedAt: 1700000000,
      finishedAt: null, intervalMinutes: 30, autoFailover: false, truncated: true,
    })
  })

  it('degrades a missing probe (older backend) to idle with failover on', () => {
    for (const raw of [undefined, null, {}]) {
      expect(normalizeProbe(raw)).toMatchObject({ running: false, total: 0, done: 0, autoFailover: true })
    }
  })

  it('coerces string numbers/booleans and clamps done to total', () => {
    const probe = normalizeProbe({ running: 'true', total: '10', done: '99', auto_failover: 'false' })
    expect(probe).toMatchObject({ running: true, total: 10, done: 10, autoFailover: false })
  })

  it('treats started/finished 0 as never and reads probe_interval_minutes', () => {
    const probe = normalizeProbe({ started_at: 0, finished_at: '', probe_interval_minutes: 15 })
    expect(probe.startedAt).toBeNull()
    expect(probe.finishedAt).toBeNull()
    expect(probe.intervalMinutes).toBe(15)
  })
})

describe('probe phase and retry progress', () => {
  it('defaults to the batch phase without a phase field (older backend)', () => {
    const probe = normalizeProbe({ running: true, total: 40, done: 17 })
    expect(probe.phase).toBe('probing')
    expect(probeProgress(probe)).toEqual({
      phase: 'probing', labelKey: 'freeNode.probeRunning', done: 17, total: 40,
    })
  })

  it('shows the retry phase with its own counters', () => {
    const probe = normalizeProbe({
      running: true, total: 40, done: 40, phase: 'retrying', retry_done: 3, retry_total: 9,
    })
    expect(probe).toMatchObject({ phase: 'retrying', retryDone: 3, retryTotal: 9 })
    expect(probeProgress(probe)).toEqual({
      phase: 'retrying', labelKey: 'freeNode.probeRetrying', done: 3, total: 9,
    })
    expect(probePercent(probe)).toBe(33)
  })

  it('falls back to done/total in the retry phase without retry counters', () => {
    const probe = normalizeProbe({ running: true, total: 9, done: 3, phase: 'retrying' })
    expect(probeProgress(probe)).toEqual({
      phase: 'retrying', labelKey: 'freeNode.probeRetrying', done: 3, total: 9,
    })
  })

  it('accepts phase/counter aliases and clamps retryDone to retryTotal', () => {
    const probe = normalizeProbe({
      running: 'true', total: '40', done: '40', phase: 'rechecking',
      recheck_done: '99', recheck_total: '9',
    })
    expect(probe).toMatchObject({ phase: 'retrying', retryDone: 9, retryTotal: 9 })
    expect(normalizeProbe({ phase: 'probing', retry: { done: 1, total: 4 } }))
      .toMatchObject({ phase: 'probing', retryDone: 1, retryTotal: 4 })
    expect(normalizeProbe({ phase: 'something-new' }).phase).toBe('probing')
  })
})

describe('extractProbe', () => {
  it('reads a bare probe reply and a pool reply with a probe summary', () => {
    expect(extractProbe({ running: true, total: 5, done: 2 })?.done).toBe(2)
    expect(extractProbe({ nodes: [], probe: { running: false, total: 5, done: 5 } })?.done).toBe(5)
  })

  it('returns null when the reply carries no probe at all', () => {
    expect(extractProbe({ nodes: [] })).toBeNull()
    expect(extractProbe(null)).toBeNull()
    expect(extractProbe(undefined)).toBeNull()
  })
})

describe('probePercent', () => {
  it('is done/total, 0 while running with no total yet', () => {
    expect(probePercent(normalizeProbe({ running: true, total: 40, done: 10 }))).toBe(25)
    expect(probePercent(normalizeProbe({ running: true, total: 0, done: 0 }))).toBe(0)
    expect(probePercent(normalizeProbe({ running: false, total: 0, done: 0 }))).toBe(100)
  })
})

const nodes = [
  { id: 'failed', health: { state: 'failed', latency_ms: 50, last_check: 300 } },
  { id: 'untested' },
  { id: 'ready-slow', health: { state: 'ready', latency_ms: 900, last_check: 100 } },
  { id: 'connecting', health: { state: 'connecting' } },
  { id: 'ready-fast', health: { state: 'ready', latency_ms: 120, last_check: 200 } },
]

describe('health filter', () => {
  it('buckets unknown as untested', () => {
    expect(healthBucket('unknown')).toBe('untested')
    expect(healthBucket('ready')).toBe('ready')
  })

  it('counts and filters by status', () => {
    expect(countByHealth(nodes)).toEqual({ all: 5, ready: 2, failed: 1, connecting: 1, untested: 1 })
    expect(filterByHealth(nodes, 'ready').map(n => n.id)).toEqual(['ready-slow', 'ready-fast'])
    expect(filterByHealth(nodes, 'untested').map(n => n.id)).toEqual(['untested'])
    expect(filterByHealth(nodes, 'all')).toHaveLength(5)
  })
})

describe('sortByHealth', () => {
  it('pins ready nodes first, fastest ready first', () => {
    expect(sortByHealth(nodes, 'readyFirst').map(n => n.id))
      .toEqual(['ready-fast', 'ready-slow', 'connecting', 'untested', 'failed'])
  })

  it('sorts by measured latency with unmeasured nodes last, stably', () => {
    expect(sortByHealth(nodes, 'latency').map(n => n.id))
      .toEqual(['failed', 'ready-fast', 'ready-slow', 'untested', 'connecting'])
  })

  it('sorts by most recent check first', () => {
    expect(sortByHealth(nodes, 'lastCheck').map(n => n.id).slice(0, 3))
      .toEqual(['failed', 'ready-fast', 'ready-slow'])
  })

  it('default keeps the backend order and does not mutate the input', () => {
    const before = nodes.map(n => n.id)
    expect(sortByHealth(nodes, 'default').map(n => n.id)).toEqual(before)
    sortByHealth(nodes, 'readyFirst')
    expect(nodes.map(n => n.id)).toEqual(before)
  })
})
