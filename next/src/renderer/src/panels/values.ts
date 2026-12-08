import { create } from 'zustand'

/** Recorded signal values per document. Filled from simulation frames. */
export type Recording = { names: string[]; bits: number[]; rows: string[][] }

type ValuesStore = { byDoc: Record<number, Recording> }

/** Rows kept for the timing diagram. Older rows drop out. */
const MAX_ROWS = 2000

export const useValuesStore = create<ValuesStore>(() => ({ byDoc: {} }))

export function useValues(docId: number): Recording | undefined {
  return useValuesStore((s) => s.byDoc[docId])
}

export function resetValues(docId: number, names: string[], bits: number[]): void {
  useValuesStore.setState((s) => ({ byDoc: { ...s.byDoc, [docId]: { names, bits, rows: [] } } }))
}

export function appendValues(docId: number, rows: string[][]): void {
  if (rows.length === 0) return
  useValuesStore.setState((s) => {
    const r = s.byDoc[docId]
    if (!r) return s
    return { byDoc: { ...s.byDoc, [docId]: { ...r, rows: [...r.rows, ...rows].slice(-MAX_ROWS) } } }
  })
}
