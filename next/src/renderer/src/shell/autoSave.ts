import { useEffect } from 'react'
import { dn } from '../api'
import { docTitle, writeDoc } from '../actions'
import { machineTitle, writeMachine } from '../fsm/machines'
import { autoSaves, toast, useStore } from '../store'
import { t } from '../../../shared/i18n'

/** Turns auto save on or off and remembers the choice for the next start. */
export async function setAutoSave(on: boolean): Promise<void> {
  useStore.setState({ autoSave: on })
  await dn.setAutoSave(on)
}

/**
 * Saves circuits and state machines that have a file shortly after each change,
 * and at once when the window loses the focus (for example to open the file elsewhere).
 * The delay (1 s) restarts with each change.
 * Skips untitled tabs, the bundled examples and circuits while they simulate
 * (they are saved after the simulation stops).
 * - Another program changed or deleted the file: the tab is not saved again until the user
 *   saves it, which overwrites the file on purpose.
 * - A write fails (for example a read-only file or a full disk): the next change tries again.
 * Each tab shows one message per problem, not one per attempt.
 */
export function useAutoSave(): void {
  useEffect(() => {
    /** Tab id -> timer and the state it will save; a newer state restarts the timer. */
    const pending = new Map<number, { timer: ReturnType<typeof setTimeout>; state: object }>()
    /** Tabs whose file another program changed; held until they are clean. */
    const conflicts = new Set<number>()
    /** State whose write failed; the next change tries again. */
    const failedState = new Map<number, object>()
    /** Tabs that already showed a message; cleared when they are clean. */
    const reported = new Set<number>()

    const report = (id: number, text: string): void => {
      if (reported.has(id)) return
      reported.add(id)
      toast(text, 'error')
    }

    const write = async (id: number): Promise<void> => {
      const s = useStore.getState()
      const d = s.docs.find((x) => x.id === id)
      const m = s.machines.find((x) => x.id === id)
      const name = d ? docTitle(d) : m ? machineTitle(m) : ''
      const state = d ? d.snapshot : m?.fsm
      try {
        let result: 'saved' | 'conflict' | null = null
        if (d?.snapshot.modified && !d.sim && autoSaves(d.snapshot.file)) result = await writeDoc(d)
        else if (m?.fsm.modified && autoSaves(m.fsm.file)) result = await writeMachine(m)
        if (result === 'conflict') {
          conflicts.add(id)
          report(id, t('autoSaveConflict', name))
        }
      } catch (e) {
        if (state) failedState.set(id, state)
        report(id, t('autoSaveFailed', name, e instanceof Error ? e.message : String(e)))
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
        if (!modified) {
          conflicts.delete(id)
          failedState.delete(id)
          reported.delete(id)
        } else if (!busy && !conflicts.has(id) && failedState.get(id) !== state && autoSaves(file)) due.set(id, state)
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
          }, s.autoSaveDelayMs)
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
