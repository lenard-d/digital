import { describe, expect, it } from 'vitest'
import { isAutoSaveFile } from './store'

describe('isAutoSaveFile', () => {
  it('needs a file', () => {
    expect(isAutoSaveFile(null, null)).toBe(false)
    expect(isAutoSaveFile('/home/a/adder.dig', null)).toBe(true)
  })

  it('never writes into the bundled examples', () => {
    const examples = '/Applications/Digital Next.app/Contents/Resources/examples'
    expect(isAutoSaveFile(`${examples}/combinatorial/Adder.dig`, examples)).toBe(false)
    expect(isAutoSaveFile(`${examples}-copy/Adder.dig`, examples)).toBe(true)
    expect(isAutoSaveFile('/Users/a/Uni/Adder.dig', `${examples}/`)).toBe(true)
  })

  it('compares Windows paths with either separator', () => {
    const examples = 'C:\\Program Files\\Digital Next\\resources\\examples'
    expect(isAutoSaveFile('C:\\Program Files\\Digital Next\\resources\\examples\\Adder.dig', examples)).toBe(false)
    expect(isAutoSaveFile('C:\\Users\\a\\Adder.dig', examples)).toBe(true)
  })
})
