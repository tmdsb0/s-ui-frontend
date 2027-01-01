import { describe, it, expect } from 'vitest'
import {
  nodeRefLabel,
  normalizeCurrent,
  normalizeLastSwitch,
  parseClientExitStatuses,
  switchReasonLabelKey,
} from './clientExitStatus'

describe('nodeRefLabel', () => {
  it('labels contract values, node objects and plain strings', () => {
    expect(nodeRefLabel('vpngate:public-vpn-1|203.0.113.9')).toBe('public-vpn-1 203.0.113.9')
    expect(nodeRefLabel({ country_long: 'Japan', ip: '203.0.113.9' })).toBe('Japan 203.0.113.9')
    expect(nodeRefLabel({ country_short: 'JP', exit_ip: '203.0.113.9' })).toBe('JP 203.0.113.9')
    expect(nodeRefLabel({ hostname: 'public-vpn-1' })).toBe('public-vpn-1')
    expect(nodeRefLabel('')).toBe('')
    expect(nodeRefLabel(undefined)).toBe('')
  })
})

describe('normalizeCurrent', () => {
  it('reads country/ip and a healthy state', () => {
    expect(normalizeCurrent({ country: 'Japan', ip: '203.0.113.9', health: { state: 'ready' } }))
      .toMatchObject({ label: 'Japan 203.0.113.9', country: 'Japan', ip: '203.0.113.9', noAvailable: false })
  })

  it('flags no-available from every spelling the backend may use', () => {
    expect(normalizeCurrent({ ip: '203.0.113.9', no_available: true })?.noAvailable).toBe(true)
    expect(normalizeCurrent({ ip: '203.0.113.9', available: false })?.noAvailable).toBe(true)
    expect(normalizeCurrent({ ip: '203.0.113.9', offline: true })?.noAvailable).toBe(true)
    expect(normalizeCurrent({ ip: '203.0.113.9', health: { state: 'failed' } })?.noAvailable).toBe(true)
    expect(normalizeCurrent({ no_available: true })?.noAvailable).toBe(true)
  })

  it('is null for missing or empty current (older backend)', () => {
    expect(normalizeCurrent(undefined)).toBeNull()
    expect(normalizeCurrent(null)).toBeNull()
    expect(normalizeCurrent({})).toBeNull()
  })
})

describe('normalizeLastSwitch', () => {
  it('labels from/to whether they are values or objects', () => {
    expect(normalizeLastSwitch({
      from: 'vpngate:old-host|198.51.100.1',
      to: { country_long: 'Japan', ip: '203.0.113.9' },
      at: 1700000000,
      reason: 'probe_failed',
    })).toEqual({
      fromLabel: 'old-host 198.51.100.1',
      toLabel: 'Japan 203.0.113.9',
      at: 1700000000,
      reason: 'probe_failed',
    })
  })

  it('is null when nothing was reported', () => {
    expect(normalizeLastSwitch(undefined)).toBeNull()
    expect(normalizeLastSwitch({})).toBeNull()
    expect(normalizeLastSwitch({ at: 0 })).toBeNull()
  })
})

describe('parseClientExitStatuses', () => {
  it('reads the parallel-map shape and merges current with last_switch', () => {
    const statuses = parseClientExitStatuses({
      exits: { alice: 'vpngate:host|203.0.113.9', bob: '' },
      current: { alice: { country: 'Japan', ip: '203.0.113.9' } },
      last_switch: { alice: { from: 'vpngate:old|198.51.100.1', to: 'vpngate:host|203.0.113.9', at: 1700000000, reason: 'node_offline' } },
    })
    expect(statuses.alice.current?.label).toBe('Japan 203.0.113.9')
    expect(statuses.alice.lastSwitch?.fromLabel).toBe('old 198.51.100.1')
    expect(statuses.bob).toBeUndefined()
  })

  it("reads the backend's current {node_id,country,exit_ip,alert} shape", () => {
    const statuses = parseClientExitStatuses({
      current: {
        alice: { node_id: 'host|203.0.113.9', country: 'JP', exit_ip: '203.0.113.200' },
        bob: { node_id: 'dead|203.0.113.10', country: 'JP', exit_ip: '', alert: 'auto_failover is off; exit fails closed' },
      },
      last_switch: { alice: { from: 'old|198.51.100.1', to: 'host|203.0.113.9', at: '2027-01-01T00:00:00Z', reason: 'pinned node judged dead' } },
    })
    expect(statuses.alice.current?.label).toBe('JP 203.0.113.200')
    expect(statuses.alice.current?.noAvailable).toBe(false)
    expect(statuses.alice.lastSwitch?.toLabel).toBe('host 203.0.113.9')
    expect(statuses.bob.current?.noAvailable).toBe(true)
    // The backend's reason is kept verbatim for the red label.
    expect(statuses.bob.current?.alert).toBe('auto_failover is off; exit fails closed')
    expect(statuses.alice.current?.alert).toBe('')
  })

  it('keeps the no-available reason from error / health.error too', () => {
    expect(normalizeCurrent({ ip: '203.0.113.9', no_available: true, error: '同国无可用节点' })?.alert)
      .toBe('同国无可用节点')
    expect(normalizeCurrent({
      ip: '203.0.113.9',
      health: { state: 'failed', error: '握手超时，同国无可用节点' },
    })?.alert).toBe('握手超时，同国无可用节点')
  })

  it('reads per-user object maps and lists', () => {
    const fromMap = parseClientExitStatuses({
      users: { alice: { current: { country: 'Korea', ip: '203.0.113.2' }, last_switch: { at: 5, reason: 'failover' } } },
    })
    expect(fromMap.alice.current?.label).toBe('Korea 203.0.113.2')
    expect(fromMap.alice.lastSwitch?.reason).toBe('failover')

    const fromList = parseClientExitStatuses({
      clients: [{ name: 'bob', current: { ip: '203.0.113.3' } }],
    })
    expect(fromList.bob.current?.label).toBe('203.0.113.3')
  })

  it('never throws on missing or malformed fields', () => {
    expect(parseClientExitStatuses(undefined)).toEqual({})
    expect(parseClientExitStatuses({ exits: {} })).toEqual({})
    expect(parseClientExitStatuses({ current: { alice: null }, last_switch: 'nope' })).toEqual({})
    expect(parseClientExitStatuses('garbage')).toEqual({})
  })
})

describe('switchReasonLabelKey', () => {
  it('maps known codes and leaves free text verbatim', () => {
    expect(switchReasonLabelKey('probe_failed')).toBe('freeNode.switchReasonProbeFailed')
    expect(switchReasonLabelKey('Node_Offline')).toBe('freeNode.switchReasonOffline')
    expect(switchReasonLabelKey('tunnel died at dawn')).toBeNull()
  })
})
