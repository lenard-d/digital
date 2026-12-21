import { useEffect } from 'react'
import { dn } from '../api'
import { docTitle, writeDoc } from '../actions'
import { machineTitle, writeMachine } from '../fsm/machines'
import { autoSaves, toast, useStore } from '../store'
import { t } from '../../../shared/i18n'

/** Time after the last change before the file is saved. Each new change restarts it. */
export const AUTO_SAVE_DELAY_MS = 1000

/** Turns auto save on or off and remembers the choice for the next start. */
export async function setAutoSave(on: boolean): Promise<void> {
  useStore.setState({ autoSave: on })
  await dn.setAutoSave(on)
}

/**
 * Saves circuits and state machines that have a file shortly after each change.
 * Skips untitled tabs, the bundled examples and circuits while they simulate
 * (they are saved after the simulation stops). If a save fails, the tab shows one
 * error and waits until the user saves it.
 */
export function useAutoSave(): void {
  useEffect(() => {
    /** Tab id -> timer and the state it will save; a newer state restarts the timer. */
    const pending = new Map<number, { timer: ReturnType<typeof setTimeout>; state: object }>()
    const failed = new Set<number>()

    const write = async (id: number): Promise<void> => {
      const s = useStore.getState()
      const d = s.docs.find((x) => x.id === id)
      const m = s.machines.find((x) => x.id === id)
      try {
        if (d?.snapshot.modified && !d.sim && autoSaves(d.snapshot.file)) await writeDoc(d)
        else if (m?.fsm.modified && autoSaves(m.fsm.file)) await writeMachine(m)
      } catch (e) {
        failed.add(id)
        const name = d ? docTitle(d) : m ? machineTitle(m) : ''
        toast(t('autoSaveFailed', name, e instanceof Error ? e.message : String(e)), 'error')
      }
    }

    const check = (): void => {
      const s = useStore.getState()
      const due = new Map<number, object>()
      const consider = (id: number, file: string | null, modified: boolean, state: object, busy: boolean): void => {
        if (!modified) failed.delete(id)
        else if (!busy && !failed.has(id) && autoSaves(file)) due.set(id, state)
      }
      for (const d of s.docs) consider(d.id, d.snapshot.file, d.snapshot.modified, d.snapshot, !!d.sim)
      for (const m of s.machines) consider(m.id, m.fsm.file, m.fsm.modified, m.fsm, false)

      for (const [id, p] of pending)
        if (due.get(id) !== p.state) {
          clearTimeout(p.timer)
          pending.delete(id)
        }
      for (const [id, state] of due)
        if (!pending.has(id)) {
          const timer = setTimeout(() => {
            pending.delete(id)
            void write(id)
          }, AUTO_SAVE_DELAY_MS)
          pending.set(id, { timer, state })
        }
    }

    check()
    const off = useStore.subscribe(check)
    return () => {
      off()
      for (const p of pending.values()) clearTimeout(p.timer)
    }
  }, [])
}
