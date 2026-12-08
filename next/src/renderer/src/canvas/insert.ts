import { create } from 'zustand'
import { core } from '../api'
import type { Preview, WireInfo } from '../protocol'
import { activeDoc } from '../store'

/**
 * A floating item that follows the pointer until the user places it:
 * a new component from the palette, or pasted clipboard content.
 */
export type Floating =
  | { kind: 'element'; name: string; rot: number; preview: Preview; dragging: boolean }
  | { kind: 'paste'; text: string; elements: Preview[]; wires: Omit<WireInfo, 'k'>[] }

type InsertStore = { floating: Floating | null; set: (f: Floating | null) => void }

export const useInsert = create<InsertStore>((set) => ({ floating: null, set: (floating) => set({ floating }) }))

/** Starts placing a component. dragging=true when it comes from a drag out of the palette. */
export async function beginInsert(name: string, dragging = false, rot = 0): Promise<void> {
  const d = activeDoc()
  if (!d) return
  const preview = await core<Preview>('lib.preview', { docId: d.id, name, rot })
  useInsert.getState().set({ kind: 'element', name, rot, preview, dragging })
}

export async function rotateFloating(): Promise<void> {
  const f = useInsert.getState().floating
  if (f?.kind !== 'element') return
  await beginInsert(f.name, f.dragging, (f.rot + 1) % 4)
}

export async function beginPaste(text: string): Promise<boolean> {
  const d = activeDoc()
  if (!d) return false
  const r = await core<{ elements: Preview[]; wires: Omit<WireInfo, 'k'>[] } | null>('doc.pastePreview', { docId: d.id, text })
  if (!r || (r.elements.length === 0 && r.wires.length === 0)) return false
  useInsert.getState().set({ kind: 'paste', text, elements: r.elements, wires: r.wires })
  return true
}

export const cancelFloating = (): void => useInsert.getState().set(null)
