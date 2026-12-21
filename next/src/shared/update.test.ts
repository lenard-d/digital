import { describe, expect, it } from 'vitest'
import { updateMode } from './update'

const packaged = { packaged: true, appImage: false, background: false }

describe('updateMode', () => {
  it('installs on Windows and from an AppImage', () => {
    expect(updateMode({ ...packaged, platform: 'win32' })).toBe('install')
    expect(updateMode({ ...packaged, platform: 'linux', appImage: true })).toBe('install')
  })

  it('only notifies on macOS and for the .deb package', () => {
    expect(updateMode({ ...packaged, platform: 'darwin' })).toBe('notify')
    expect(updateMode({ ...packaged, platform: 'linux' })).toBe('notify')
  })

  it('is off in development and in automated tests', () => {
    expect(updateMode({ ...packaged, platform: 'win32', packaged: false })).toBe('off')
    expect(updateMode({ ...packaged, platform: 'win32', background: true })).toBe('off')
  })
})
