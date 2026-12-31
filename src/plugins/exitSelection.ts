// Shared pieces of the exit pickers: filtering VPN Gate pool nodes by the
// selected countries, and the per-client exit value format.
//
// A per-client exit is one of '' (default: follow the inbound), 'direct',
// 'warp-free', 'exit-vpngate' (the residential group), or one specific pool
// node as 'vpngate:<hostname>|<ip>'. That last form is deliberately not the
// node's outbound tag ('vpngate-...'), which is what the inbound picker
// stores: pool tags are regenerated on refresh, hostname+ip identifies the
// volunteer server itself.

import type { NodeHealthRaw } from './exitHealth'

// The slice of a pool node the pickers need. country_short is the code the
// country selection is stored in ('JP', 'KR', ...). health says whether
// the node's tunnel actually carries traffic yet; absent on older
// backends, which the UI shows as unknown rather than usable.
export interface ExitPoolNode {
  hostname?: string
  ip?: string
  country_long?: string
  country_short?: string
  selected?: boolean
  health?: NodeHealthRaw
}

export type ClientExitKind = 'default' | 'direct' | 'warp' | 'vpngate-group' | 'vpngate-node' | 'unknown'

export interface ParsedClientExit {
  kind: ClientExitKind
  // Only for kind 'vpngate-node'.
  hostname?: string
  ip?: string
}

export function clientExitNodeValue(node: ExitPoolNode): string {
  return `vpngate:${node.hostname ?? ''}|${node.ip ?? ''}`
}

export function parseClientExit(value: string | undefined | null): ParsedClientExit {
  switch (value ?? '') {
    case '':
      return { kind: 'default' }
    case 'direct':
      return { kind: 'direct' }
    case 'warp-free':
      return { kind: 'warp' }
    case 'exit-vpngate':
      return { kind: 'vpngate-group' }
  }
  const match = /^vpngate:([^|]+)\|(.+)$/.exec(value ?? '')
  if (match) return { kind: 'vpngate-node', hostname: match[1], ip: match[2] }
  return { kind: 'unknown' }
}

// Country codes as a lookup set. Codes are compared upper-cased so a stored
// 'jp' still matches a pool node reporting 'JP'.
export function countrySet(countries: string[] | undefined | null): Set<string> {
  return new Set((countries ?? []).map(c => c.trim().toUpperCase()).filter(Boolean))
}

export function nodeInCountries(node: ExitPoolNode, countries: Set<string>): boolean {
  if (countries.size === 0) return true
  return countries.has((node.country_short ?? '').trim().toUpperCase())
}

export interface FilteredPoolNodes<T extends ExitPoolNode> {
  rows: T[]
  // Nodes kept visible by `keep` even though their country is not selected
  // (the current exit, the client's pinned node). They are pinned at the
  // top of `rows` so their status is never hidden by the filter.
  keptOutside: T[]
}

// The pool table / node dropdown rows for a country selection. No countries
// selected means every country shows. `keep` marks nodes that must stay
// visible regardless of the filter; ones the filter would have dropped are
// pinned first and reported in keptOutside so the caller can say why a row
// from an unselected country is still there.
export function filterPoolNodes<T extends ExitPoolNode>(
  nodes: T[],
  countries: string[] | undefined | null,
  keep?: (node: T) => boolean,
): FilteredPoolNodes<T> {
  const selected = countrySet(countries)
  if (selected.size === 0) return { rows: [...nodes], keptOutside: [] }
  const rows: T[] = []
  const keptOutside: T[] = []
  for (const node of nodes) {
    if (nodeInCountries(node, selected)) {
      rows.push(node)
    } else if (keep?.(node)) {
      keptOutside.push(node)
    }
  }
  return { rows: [...keptOutside, ...rows], keptOutside }
}

export interface ExitNodeItem {
  title: string
  value: string
}

// Specific-node options for the per-client exit dropdown: pool nodes in the
// selected countries (all of them when none are selected), labelled with
// country and IP. The client's currently pinned node is always offered —
// pinned first when the country filter would drop it, and synthesised from
// the stored value when it has left the pool entirely — so opening the
// dialog can never silently lose the existing mapping.
export function buildExitNodeItems(
  nodes: ExitPoolNode[],
  countries: string[] | undefined | null,
  currentValue: string,
  // health, when given, names a node's state ('connecting', 'ready', ...)
  // so the dropdown never presents a still-connecting node as usable.
  labels: { current: string, notInPool: string, health?: (node: ExitPoolNode) => string },
): ExitNodeItem[] {
  const current = parseClientExit(currentValue)
  const isCurrent = (node: ExitPoolNode): boolean =>
    current.kind === 'vpngate-node' && clientExitNodeValue(node) === currentValue
  const { rows } = filterPoolNodes(nodes, countries, isCurrent)

  const seen = new Set<string>()
  const items: ExitNodeItem[] = []
  for (const node of rows) {
    if (!node.hostname || !node.ip) continue
    const value = clientExitNodeValue(node)
    if (seen.has(value)) continue
    seen.add(value)
    const country = node.country_long || node.country_short || ''
    let title = [country, node.ip].filter(Boolean).join(' ')
    title = title ? `${title} (${node.hostname})` : node.hostname
    const health = labels.health?.(node)
    if (health) title += ` · ${health}`
    if (isCurrent(node)) title += ` · ${labels.current}`
    items.push({ title, value })
  }
  if (current.kind === 'vpngate-node' && !seen.has(currentValue)) {
    items.unshift({
      title: `${current.hostname} ${current.ip} · ${labels.current} · ${labels.notInPool}`,
      value: currentValue,
    })
  }
  return items
}
