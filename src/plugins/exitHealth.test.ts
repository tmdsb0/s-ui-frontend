import { describe, it, expect } from 'vitest'
import {
  anyConnecting,
  healthDetailDisplay,
  healthDisplay,
  healthPendingConfirm,
  mergeClientExitHealth,
  normalizeHealth,
  normalizeTestCategory,
  setExitNotice,
  shortErrorDisplay,
  testCategoryDisplay,
} from './exitHealth'

describe('normalizeHealth', () => {
  it('passes a ready node through with exit ip and latency', () => {
    expect(normalizeHealth({ state: 'ready', exit_ip: '203.0.113.9', latency_ms: 123, last_check: 1700000000 }))
      .toEqual({ state: 'ready', exitIp: '203.0.113.9', latencyMs: 123, lastCheck: 1700000000, error: '', category: '', stale: false, pendingConfirm: false })
  })

  it('degrades missing health (older backend) to unknown, never ready', () => {
    for (const raw of [undefined, null, {}]) {
      expect(normalizeHealth(raw).state).toBe('unknown')
    }
    expect(normalizeHealth({ state: 'something-new' }).state).toBe('unknown')
  })

  it('accepts delay_ms as the latency and treats last_check 0 as never', () => {
    const health = normalizeHealth({ state: 'connecting', delay_ms: 45, last_check: 0 })
    expect(health).toEqual({ state: 'connecting', exitIp: '', latencyMs: 45, lastCheck: null, error: '', category: '', stale: false, pendingConfirm: false })
  })

  it('keeps the failure category and stale flag', () => {
    const health = normalizeHealth({ state: 'failed', category: 'Timeout', stale: true })
    expect(health).toMatchObject({ category: 'timeout', stale: true })
    expect(normalizeHealth({ state: 'ready' })).toMatchObject({ category: '', stale: false, pendingConfirm: false })
    expect(normalizeHealth({ state: 'ready', pending_confirm: true }).pendingConfirm).toBe(true)
    expect(normalizeHealth({ state: 'ready', stale: 'true' }).stale).toBe(true)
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

describe('failed category labels', () => {
  it('names the failure concisely instead of a generic failed', () => {
    expect(healthDisplay({ state: 'failed', category: 'timeout' }))
      .toMatchObject({ color: 'warning', labelKey: 'freeNode.testCategoryTimeout' })
    expect(healthDisplay({ state: 'failed', category: 'auth_failed' }))
      .toMatchObject({ color: 'error', labelKey: 'freeNode.testCategoryAuthFailed' })
    expect(healthDisplay({ state: 'failed', category: 'unreachable' }))
      .toMatchObject({ color: 'error', labelKey: 'freeNode.testCategoryUnreachable' })
    expect(healthDisplay({ state: 'failed', category: 'error' }))
      .toMatchObject({ color: 'error', labelKey: 'freeNode.testCategoryError' })
  })

  it('classifies the error text when no category is sent', () => {
    expect(healthDisplay({ state: 'failed', error: 'still connecting after 90s' }).labelKey)
      .toBe('freeNode.testCategoryTimeout')
    expect(healthDisplay({ state: 'failed', error: '认证被拒' }).labelKey)
      .toBe('freeNode.testCategoryAuthFailed')
    expect(normalizeTestCategory({ ok: false, error: '握手超时' })).toBe('timeout')
    expect(normalizeTestCategory({ ok: false, error: '无响应' })).toBe('unreachable')
    expect(normalizeTestCategory({ ok: false, error: '探测异常' })).toBe('error')
  })
})

describe('shortErrorDisplay', () => {
  it('maps known long English errors to the concise label', () => {
    expect(shortErrorDisplay('endpoint is still connecting: handshake did not complete within 90 seconds, giving up'))
      .toEqual({ labelKey: 'freeNode.testCategoryTimeout', text: '' })
    expect(shortErrorDisplay('AUTH_FAILED: server rejected the credentials supplied by the client'))
      .toEqual({ labelKey: 'freeNode.testCategoryAuthFailed', text: '' })
    expect(shortErrorDisplay('dial tcp 203.0.113.9:1194: connect: network is unreachable'))
      .toEqual({ labelKey: 'freeNode.testCategoryUnreachable', text: '' })
    expect(shortErrorDisplay('探测异常')).toEqual({ labelKey: 'freeNode.testCategoryError', text: '' })
  })

  it('keeps short unmapped text and truncates long unmapped text', () => {
    expect(shortErrorDisplay('节点繁忙')).toEqual({ labelKey: null, text: '节点繁忙' })
    const long = shortErrorDisplay('x'.repeat(80))
    expect(long.labelKey).toBeNull()
    expect(long.text).toHaveLength(33)
    expect(long.text.endsWith('…')).toBe(true)
    expect(shortErrorDisplay('')).toEqual({ labelKey: null, text: '' })
    expect(shortErrorDisplay(undefined)).toEqual({ labelKey: null, text: '' })
  })
})

describe('ready with a pending-confirmation hint', () => {
  const hints = [
    { state: 'ready', error: 'still connecting after 90s' },
    { state: 'ready', category: 'timeout', error: '握手超时' },
    { state: 'ready', pending_confirm: true },
    { state: 'ready', stale: true, error: '无响应' },
  ]

  it('stays green and usable, never downgraded to failed', () => {
    for (const raw of hints) {
      expect(healthDisplay(raw)).toMatchObject({
        state: 'ready', color: 'success', labelKey: 'freeNode.healthReady', pendingConfirm: true,
      })
      expect(healthPendingConfirm(raw)).toBe(true)
      expect(setExitNotice(raw)).toBe('ready')
    }
  })

  it('demotes the hint to a muted secondary line', () => {
    for (const raw of hints) {
      expect(healthDetailDisplay(raw)).toMatchObject({
        labelKey: 'freeNode.healthPendingConfirm', tone: 'muted', pendingConfirm: true,
      })
    }
  })

  it('a clean ready node has no hint, a merely stale one only the stale note', () => {
    expect(healthDisplay({ state: 'ready' }).pendingConfirm).toBe(false)
    expect(healthDetailDisplay({ state: 'ready' })).toBeNull()
    expect(healthDetailDisplay({ state: 'ready', stale: true }))
      .toMatchObject({ labelKey: 'freeNode.healthStale', tone: 'muted', pendingConfirm: false })
  })
})

describe('connecting / waiting for retry shows no failure', () => {
  it('ignores an attached error while connecting or untested', () => {
    for (const state of ['connecting', 'retrying', 'probing', 'unknown']) {
      const raw = { state, category: 'timeout', error: 'still connecting after 90s' }
      expect(healthDetailDisplay(raw)).toBeNull()
      expect(healthDisplay(raw).color).not.toBe('error')
    }
    expect(healthDisplay({ state: 'retrying' }))
      .toMatchObject({ state: 'connecting', labelKey: 'freeNode.healthConnecting', spinning: true })
    expect(healthDisplay({ state: 'unknown', error: 'boom' }))
      .toMatchObject({ state: 'unknown', color: 'grey', labelKey: 'freeNode.healthUnknown' })
  })

  it('a failed node detail carries only the short unmapped reason', () => {
    expect(healthDetailDisplay({ state: 'failed', category: 'timeout', error: 'still connecting after 90s' }))
      .toMatchObject({ labelKey: 'freeNode.testCategoryTimeout', text: '', tone: 'warning' })
    expect(healthDetailDisplay({ state: 'failed', category: 'error', error: '节点繁忙' }))
      .toMatchObject({ labelKey: 'freeNode.testCategoryError', text: '节点繁忙', tone: 'error' })
    expect(healthDetailDisplay({ state: 'failed' })).toBeNull()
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
