// Tags the free-node feature owns and regenerates itself: the WARP exit
// (an endpoint in WireGuard/AmneziaWG mode, an outbound in MASQUE mode),
// the VPN Gate selector outbound, and the per-node VPN Gate outbounds
// behind it. The lists mark them so the operator knows a refresh or mode
// switch rebuilds them; editing and deleting stay available.
export function isManagedTag(tag: string): boolean {
  return tag === 'warp-free' || tag === 'exit-vpngate' || tag.startsWith('vpngate-')
}
