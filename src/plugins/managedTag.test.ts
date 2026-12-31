import { describe, it, expect } from 'vitest'
import { isManagedTag } from './managedTag'

describe('isManagedTag', () => {
  it('marks the free-node exits and the VPN Gate nodes behind the selector', () => {
    expect(isManagedTag('warp-free')).toBe(true)
    expect(isManagedTag('exit-vpngate')).toBe(true)
    expect(isManagedTag('vpngate-jp-1')).toBe(true)
  })

  it('leaves operator tags alone, including lookalikes', () => {
    expect(isManagedTag('direct')).toBe(false)
    expect(isManagedTag('warp-free-2')).toBe(false)
    expect(isManagedTag('my-vpngate-1')).toBe(false)
    expect(isManagedTag('')).toBe(false)
  })
})
