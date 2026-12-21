import { describe, expect, it } from 'vitest'
import { isAutoSaveFile } from './store'

describe('isAutoSaveFile', () => {
  it('needs a file', () => {
    expect(isAutoSaveFile(null, null, false)).toBe(false)
    expect(isAutoSaveFile('/home/a/adder.dig', null, false)).toBe(true)
  })

  it('never writes into the bundled examples', () => {
    const examples = '/Applications/Digital Next.app/Contents/Resources/examples'
    expect(isAutoSaveFile(`${examples}/combinatorial/Adder.dig`, examples, false)).toBe(false)
    expect(isAutoSaveFile(`${examples}-copy/Adder.dig`, examples, false)).toBe(true)
    expect(isAutoSaveFile('/Users/a/Uni/Adder.dig', `${examples}/`, false)).toBe(true)
  })

  it('compares Windows paths with either separator and any case', () => {
    const examples = 'C:\\Program Files\\Digital Next\\resources\\examples'
    expect(isAutoSaveFile('c:\\program files\\Digital Next\\Resources\\examples\\Adder.dig', examples, true)).toBe(false)
    expect(isAutoSaveFile('C:/Program Files/Digital Next/resources/examples/Adder.dig', examples, true)).toBe(false)
    expect(isAutoSaveFile('C:\\Users\\a\\Adder.dig', examples, true)).toBe(true)
  })

  it('keeps case on case-sensitive file systems', () => {
    expect(isAutoSaveFile('/opt/dn/Examples/Adder.dig', '/opt/dn/examples', false)).toBe(true)
  })
})
