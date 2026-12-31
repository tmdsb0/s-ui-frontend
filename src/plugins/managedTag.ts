// Tags the free-node feature owns and regenerates itself: the WARP exit
// (an endpoint in WireGuard/AmneziaWG mode, an outbound in MASQUE mode),
// the VPN Gate selector outbound, and the per-node VPN Gate outbounds
// behind it. Editing or deleting them by hand would be overwritten or
// break the exit mapping, so the lists mark them and hide those actions.
export function isManagedTag(tag: string): boolean {
  return tag === 'warp-free' || tag === 'exit-vpngate' || tag.startsWith('vpngate-')
}
