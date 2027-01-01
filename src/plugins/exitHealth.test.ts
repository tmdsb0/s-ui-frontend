import { describe, it, expect } from 'vitest'
import {
  anyConnecting,
  healthDisplay,
  mergeClientExitHealth,
  normalizeHealth,
  normalizeTestCategory,
  setExitNotice,
  testCategoryDisplay,
} from './exitHealth'

describe('normalizeHealth', () => {
  it('passes a ready node through with exit ip and latency', () => {
    expect(normalizeHealth({ state: 'ready', exit_ip: '203.0.113.9', latency_ms: 123, last_check: 1700000000 }))
      .toEqual({ state: 'ready', exitIp: '203.0.113.9', latencyMs: 123, lastCheck: 1700000000, error: '', category: '', stale: false })
  })

  it('degrades missing health (older backend) to unknown, never ready', () => {
    for (const raw of [undefined, null, {}]) {
      expect(normalizeHealth(raw).state).toBe('unknown')
    }
    expect(normalizeHealth({ state: 'something-new' }).state).toBe('unknown')
  })

  it('accepts delay_ms as the latency and treats last_check 0 as never', () => {
    const health = normalizeHealth({ state: 'connecting', delay_ms: 45, last_check: 0 })
    expect(health).toEqual({ state: 'connecting', exitIp: '', latencyMs: 45, lastCheck: null, error: '', category: '', stale: false })
  })

  it('keeps the failure category and stale flag', () => {
    const health = normalizeHealth({ state: 'failed', category: 'Timeout', stale: true })
    expect(health).toMatchObject({ category: 'timeout', stale: true })
    expect(normalizeHealth({ state: 'ready' })).toMatchObject({ category: '', stale: false })
  })

  it('keeps the failure reason', () => {
    expect(normalizeHealth({ state: 'failed', error: 'handshake timeout' }).error).toBe('handshake timeout')
  })
})

describe('healthDisplay', () => {
  it('maps each state to its colour, label and spinner', () => {
    expect(healthDisplay({ state: 'connecting' })).toMatchObject({ color: 'warning', labelKey: 'freeNode.healthConnecting', spinning: true })
    expect(healthDisplay({ state: 'ready' })).toMatchObject({ color: 'success', labelKey: 'freeNode.healthReady', spinning: false })
    expect(healthDisplay({ state: 'failed' })).toMatchObject({ color: 'error', labelKey: 'freeNode.healthFailed', spinning: false })
    expect(healthDisplay(undefined)).toMatchObject({ state: 'unknown', color: 'grey', labelKey: 'freeNode.healthUnknown', spinning: false })
  })

  it('accepts an already-normalized health', () => {
    expect(healthDisplay(normalizeHealth({ state: 'ready' })).state).toBe('ready')
  })
})

describe('mergeClientExitHealth', () => {
  it('prefers the explicit per-client health', () => {
    const health = mergeClientExitHealth({ state: 'connecting' }, true, 'gone', { state: 'ready' })
    expect(health.state).toBe('connecting')
  })

  it('turns offline + error into failed with the reason', () => {
    const health = mergeClientExitHealth(undefined, true, 'node left the pool', { state: 'ready' })
    expect(health).toMatchObject({ state: 'failed', error: 'node left the pool' })
  })

  it('falls back to the pool node health, then to unknown', () => {
    expect(mergeClientExitHealth(undefined, false, '', { state: 'ready', exit_ip: '203.0.113.1' }))
      .toMatchObject({ state: 'ready', exitIp: '203.0.113.1' })
    expect(mergeClientExitHealth(undefined, undefined, undefined, undefined).state).toBe('unknown')
  })
})

describe('anyConnecting', () => {
  it('is true only while some node is connecting', () => {
    expect(anyConnecting([{ health: { state: 'ready' } }, { health: { state: 'connecting' } }])).toBe(true)
    expect(anyConnecting([{ health: { state: 'ready' } }, {}])).toBe(false)
    expect(anyConnecting(undefined)).toBe(false)
  })
})

describe('normalizeTestCategory', () => {
  it('passes the backend category through', () => {
    for (const category of ['ok', 'timeout', 'auth_failed', 'unreachable', 'error'] as const) {
      expect(normalizeTestCategory({ ok: category === 'ok', category })).toBe(category)
    }
  })

  it('infers from ok and the error text when no category is sent', () => {
    expect(normalizeTestCategory({ ok: true })).toBe('ok')
    expect(normalizeTestCategory({ ok: false, error: 'endpoint is not ready yet' })).toBe('timeout')
    expect(normalizeTestCategory({ ok: false, error: 'dial timeout' })).toBe('timeout')
    expect(normalizeTestCategory({ ok: false, error: 'TLS handshake failed' })).toBe('auth_failed')
    expect(normalizeTestCategory({ ok: false, error: 'network is unreachable' })).toBe('unreachable')
    expect(normalizeTestCategory({ ok: false, error: 'boom' })).toBe('error')
    expect(normalizeTestCategory(undefined)).toBe('error')
  })

  it('maps categories to label keys', () => {
    expect(testCategoryDisplay({ category: 'ok' }).labelKey).toBe('freeNode.testCategoryOk')
    expect(testCategoryDisplay({ category: 'timeout' }).labelKey).toBe('freeNode.testCategoryTimeout')
    expect(testCategoryDisplay({ category: 'auth_failed' }).labelKey).toBe('freeNode.testCategoryAuthFailed')
    expect(testCategoryDisplay({ category: 'unreachable' }).labelKey).toBe('freeNode.testCategoryUnreachable')
    expect(testCategoryDisplay({ category: 'error' }).labelKey).toBe('freeNode.testCategoryError')
  })
})

describe('setExitNotice', () => {
  it('only calls a ready node usable now', () => {
    expect(setExitNotice({ state: 'ready' })).toBe('ready')
    expect(setExitNotice({ state: 'connecting' })).toBe('connecting')
    expect(setExitNotice({ state: 'unknown' })).toBe('connecting')
    expect(setExitNotice(undefined)).toBe('connecting')
    expect(setExitNotice({ state: 'failed' })).toBe('failed')
  })
})
