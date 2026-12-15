import { describe, expect, it } from 'vitest'
import { isNewer } from './update'

describe('isNewer', () => {
  it('compares each part as a number', () => {
    expect(isNewer('1.0.1', '1.0.0')).toBe(true)
    expect(isNewer('1.10.0', '1.9.9')).toBe(true)
    expect(isNewer('2.0.0', '1.99.99')).toBe(true)
    expect(isNewer('1.0.0', '1.0.1')).toBe(false)
  })

  it('treats equal versions as not newer', () => {
    expect(isNewer('1.0.0', '1.0.0')).toBe(false)
    expect(isNewer('v1.0.0', '1.0.0')).toBe(false)
    expect(isNewer('1.0', '1.0.0')).toBe(false)
  })

  it('takes a leading v', () => {
    expect(isNewer('v1.2.0', '1.1.0')).toBe(true)
  })

  it('puts a pre-release before its release', () => {
    expect(isNewer('1.1.0', '1.1.0-beta.2')).toBe(true)
    expect(isNewer('1.1.0-beta.2', '1.1.0')).toBe(false)
    expect(isNewer('1.1.0-beta.10', '1.1.0-beta.2')).toBe(true)
    expect(isNewer('1.1.0-beta.1', '1.0.0')).toBe(true)
  })
})
