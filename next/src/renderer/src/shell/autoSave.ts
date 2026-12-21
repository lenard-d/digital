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
 * Saves circuits and state machines that have a file shortly after each change,
 * and at once when the window loses the focus (for example to open the file elsewhere).
 * Skips untitled tabs, the bundled examples and circuits while they simulate
 * (they are saved after the simulation stops). Never overwrites a file that another
 * program changed or deleted. If a save fails or meets such a change, the tab shows one
 * message and waits until the user saves it.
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
      const name = d ? docTitle(d) : m ? machineTitle(m) : ''
      try {
        let result: 'saved' | 'conflict' | null = null
        if (d?.snapshot.modified && !d.sim && autoSaves(d.snapshot.file)) result = await writeDoc(d)
        else if (m?.fsm.modified && autoSaves(m.fsm.file)) result = await writeMachine(m)
        if (result === 'conflict') {
          failed.add(id)
          toast(t('autoSaveConflict', name), 'error')
        }
      } catch (e) {
        failed.add(id)
        toast(t('autoSaveFailed', name, e instanceof Error ? e.message : String(e)), 'error')
      }
    }

    /** Saves all waiting tabs now instead of after the delay. */
    const flush = (): void => {
      for (const [id, p] of pending) {
        clearTimeout(p.timer)
        pending.delete(id)
        void write(id)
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
    window.addEventListener('blur', flush)
    return () => {
      off()
      window.removeEventListener('blur', flush)
      for (const p of pending.values()) clearTimeout(p.timer)
    }
  }, [])
}
