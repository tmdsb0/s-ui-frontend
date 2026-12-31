import { describe, it, expect } from 'vitest'
import {
  buildExitNodeItems,
  clientExitNodeValue,
  filterPoolNodes,
  parseClientExit,
  type ExitPoolNode,
} from './exitSelection'

const jp: ExitPoolNode = { hostname: 'vpn-jp.example', ip: '203.0.113.1', country_long: 'Japan', country_short: 'JP' }
const kr: ExitPoolNode = { hostname: 'vpn-kr.example', ip: '203.0.113.2', country_long: 'Korea', country_short: 'KR' }
const ro: ExitPoolNode = { hostname: 'vpn-ro.example', ip: '203.0.113.3', country_long: 'Romania', country_short: 'RO' }
const pool = [jp, kr, ro]

describe('filterPoolNodes', () => {
  it('shows only the selected countries', () => {
    const { rows, keptOutside } = filterPoolNodes(pool, ['JP', 'KR'])
    expect(rows).toEqual([jp, kr])
    expect(keptOutside).toEqual([])
  })

  it('shows everything when no country is selected', () => {
    expect(filterPoolNodes(pool, []).rows).toEqual(pool)
    expect(filterPoolNodes(pool, undefined).rows).toEqual(pool)
  })

  it('matches country codes case-insensitively', () => {
    expect(filterPoolNodes(pool, ['jp']).rows).toEqual([jp])
  })

  it('pins a kept node from an unselected country at the top and reports it', () => {
    const { rows, keptOutside } = filterPoolNodes(pool, ['JP', 'KR'], n => n === ro)
    expect(rows).toEqual([ro, jp, kr])
    expect(keptOutside).toEqual([ro])
  })

  it('does not report a kept node that passes the filter as kept outside', () => {
    const { rows, keptOutside } = filterPoolNodes(pool, ['JP'], n => n === jp)
    expect(rows).toEqual([jp])
    expect(keptOutside).toEqual([])
  })
})

describe('parseClientExit', () => {
  it('parses the built-in exit values', () => {
    expect(parseClientExit('')).toEqual({ kind: 'default' })
    expect(parseClientExit(undefined)).toEqual({ kind: 'default' })
    expect(parseClientExit('direct')).toEqual({ kind: 'direct' })
    expect(parseClientExit('warp-free')).toEqual({ kind: 'warp' })
    expect(parseClientExit('exit-vpngate')).toEqual({ kind: 'vpngate-group' })
  })

  it('parses a specific node value and round-trips it', () => {
    const value = clientExitNodeValue(jp)
    expect(value).toBe('vpngate:vpn-jp.example|203.0.113.1')
    expect(parseClientExit(value)).toEqual({ kind: 'vpngate-node', hostname: 'vpn-jp.example', ip: '203.0.113.1' })
  })

  it('leaves anything else unknown, including an inbound-style node tag', () => {
    expect(parseClientExit('vpngate-jp-1')).toEqual({ kind: 'unknown' })
    expect(parseClientExit('vpngate:no-separator')).toEqual({ kind: 'unknown' })
  })
})

describe('buildExitNodeItems', () => {
  const labels = { current: 'Current', notInPool: 'not in pool' }

  it('offers only nodes in the selected countries, labelled with country and IP', () => {
    const items = buildExitNodeItems(pool, ['JP', 'KR'], '', labels)
    expect(items.map(i => i.value)).toEqual([clientExitNodeValue(jp), clientExitNodeValue(kr)])
    expect(items[0].title).toContain('Japan')
    expect(items[0].title).toContain('203.0.113.1')
  })

  it('always offers the pinned node, even outside the selected countries', () => {
    const items = buildExitNodeItems(pool, ['JP'], clientExitNodeValue(ro), labels)
    expect(items[0].value).toBe(clientExitNodeValue(ro))
    expect(items[0].title).toContain('Current')
    expect(items.map(i => i.value)).toContain(clientExitNodeValue(jp))
    expect(items.map(i => i.value)).not.toContain(clientExitNodeValue(kr))
  })

  it('synthesises the pinned node when it has left the pool', () => {
    const gone = 'vpngate:gone.example|198.51.100.9'
    const items = buildExitNodeItems(pool, ['JP'], gone, labels)
    expect(items[0]).toEqual({ title: 'gone.example 198.51.100.9 · Current · not in pool', value: gone })
  })

  it('skips nodes without hostname or IP and de-duplicates values', () => {
    const items = buildExitNodeItems([jp, jp, { country_short: 'JP' }], [], '', labels)
    expect(items).toHaveLength(1)
  })
})
