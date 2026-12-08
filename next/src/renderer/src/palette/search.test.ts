import { describe, expect, it } from 'vitest'
import { searchLibrary } from './search'
import type { LibNode } from '../protocol'

const n = (label: string, name = label, description?: string): LibNode => ({ label, name, leaf: true, description })

describe('component search', () => {
  const leaves = [n('Und', 'And'), n('Nicht Und', 'NAnd'), n('Addierer', 'Add', 'Addiert zwei Zahlen'), n('D-FlipFlop', 'FlipflopD')]

  it('ranks a match at the start of the name first', () => {
    expect(searchLibrary(leaves, 'und').map((x) => x.name)).toEqual(['And', 'NAnd'])
  })

  it('finds word starts and internal names', () => {
    expect(searchLibrary(leaves, 'flip').map((x) => x.name)).toEqual(['FlipflopD'])
    expect(searchLibrary(leaves, 'nand').map((x) => x.name)).toEqual(['NAnd'])
  })

  it('ignores accents and case', () => {
    expect(searchLibrary([n('Zähler', 'Counter')], 'ZAHLER')).toHaveLength(1)
  })

  it('leaves out parts without a match', () => {
    expect(searchLibrary(leaves, 'xyz')).toHaveLength(0)
  })
})
