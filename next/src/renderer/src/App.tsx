import { useEffect, useState } from 'react'
import { TabStrip } from './shell/TabStrip'
import { activeDoc, useActiveDoc, useActiveMachine, useStore, applyFrame, toast, type DocState, type MachineTab } from './store'
import { Canvas } from './canvas/Canvas'
import { Palette } from './palette/Palette'
import { Inspector } from './inspector/Inspector'
import { applySnapshot, closeAll, run, showSimError, openPath, refreshFromDisk } from './actions'
import { installShortcuts, runCommand, runMenuCommand } from './commands'
import { dn, core } from './api'
import type { SimError, SimFrame, Snapshot } from './protocol'
import { Welcome } from './shell/Welcome'
import { BottomPanel } from './panels/BottomPanel'
import { CommandPalette } from './shell/CommandPalette'
import { AnalysisView } from './analysis/AnalysisView'
import { ShortcutsSheet } from './shell/ShortcutsSheet'
import { ComponentHelp } from './shell/ComponentHelp'
import { useMenuSync } from './shell/menuSync'
import { useAutoSave } from './shell/autoSave'
import { applyUiSettings } from './shell/uiSettings'
import { StatsSheet } from './shell/StatsSheet'
import { OrderSheet } from './shell/OrderSheet'
import { PromptSheet } from './shell/PromptSheet'
import { MemorySheet } from './shell/MemorySheet'
import { FolderTestsSheet } from './shell/FolderTestsSheet'
import { UpdateNotice } from './shell/UpdateNotice'
import { FsmEditor } from './fsm/FsmEditor'
import { machineToTable, requestAddState } from './fsm/machines'
import { setLanguage, t } from '../../shared/i18n'

export function App(): React.JSX.Element {
  const doc = useActiveDoc()
  const machine = useActiveMachine()
  const { paletteOpen, inspectorOpen, panelOpen, presentation, commandOpen, analysisOpen, shortcutsOpen, statsOpen, orderKind, prompt, memoryOf, helpFor, toasts } = useStore()
  const [ready, setReady] = useState(false)
  const [dropping, setDropping] = useState(false)
  useMenuSync()
  useAutoSave()

  useEffect(() => {
    const offs = [
      dn.onMenuCommand((id, arg) => runMenuCommand(id, arg)),
      dn.onSidecarEvent((name, params) => {
        if (name === 'sim.frame') applyFrame(params as SimFrame)
        else if (name === 'doc.changed') applySnapshot(params as Snapshot)
        else if (name === 'sim.error') {
          const e = params as SimError
          if (e.docId !== undefined) showSimError(e.docId, e)
        } else if (name === 'sidecar.exit') {
          toast(t('coreStopped'), 'error')
          for (const d of useStore.getState().docs) useStore.getState().setDoc(d.id, () => ({ sim: null }))
        }
      }),
      dn.onCloseRequest(() => {
        run(
          (async () => {
            if (await closeAll()) await dn.closeOk()
            else await dn.closeCancelled()
          })(),
        )
      }),
      installShortcuts(),
      dn.onSettingsChanged(() => {
        void applyUiSettings()
        const d = activeDoc()
        if (d) run(core('doc.snapshot', { docId: d.id, full: true }).then((sn) => applySnapshot(sn as Snapshot)))
      }),
      dn.onFullScreen((full) => {
        document.documentElement.dataset.fullscreen = String(full)
      }),
      (() => {
        // A file changed by another program (or the classic window) is reloaded when the user comes back.
        const onFocus = (): void => run(refreshFromDisk())
        window.addEventListener('focus', onFocus)
        return () => window.removeEventListener('focus', onFocus)
      })(),
    ]
    ;(async () => {
      const hello = await core<{ language: string }>('app.hello')
      setLanguage(hello.language)
      document.documentElement.lang = hello.language
      useStore.setState({ language: hello.language })
      await dn.setLanguage(hello.language)
      await applyUiSettings()
      const info = await dn.info()
      useStore.setState({ autoSave: info.autoSave, autoSaveDelayMs: info.autoSaveDelayMs, examplesFolder: info.examples })
      for (const p of (await dn.pendingFiles()) as string[]) await openPath(p)
      setReady(true)
    })().catch((e) => {
      toast(String(e?.message ?? e), 'error')
      setReady(true)
    })
    return () => offs.forEach((off) => off())
  }, [])

  // Files dropped onto the window open in new tabs.
  const onDrop = (e: React.DragEvent): void => {
    e.preventDefault()
    setDropping(false)
    for (const f of Array.from(e.dataTransfer.files)) {
      const path = dn.pathForFile(f)
      if (/\.(dig|fsm|tru)$/i.test(path)) run(openPath(path))
    }
  }

  const layout = ['app', presentation ? 'presentation' : '', doc?.sim ? 'simulating' : ''].join(' ')

  return (
    <div
      className={layout}
      data-ready={ready}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault()
          setDropping(true)
        }
      }}
      onDragLeave={() => setDropping(false)}
      onDrop={onDrop}
    >
      <header className="titlebar">
        <TabStrip />
        {doc && <Toolbar doc={doc} />}
        {machine && <MachineToolbar machine={machine} />}
      </header>
      <div className="workspace">
        {doc && paletteOpen && !presentation && <Palette doc={doc} />}
        <main className="center">
          {doc ? (
            <>
              <SimBar doc={doc} />
              <Canvas key={doc.id} doc={doc} />
              {panelOpen && <BottomPanel doc={doc} />}
            </>
          ) : machine ? (
            <FsmEditor key={machine.id} tab={machine} />
          ) : (
            ready && <Welcome />
          )}
        </main>
        {doc && inspectorOpen && !presentation && <Inspector doc={doc} />}
      </div>
      {doc && <StatusBar doc={doc} />}
      {commandOpen && <CommandPalette />}
      {analysisOpen && (doc || analysisOpen !== 'circuit') && <AnalysisView doc={doc} mode={analysisOpen} />}
      {shortcutsOpen && <ShortcutsSheet />}
      {statsOpen && doc && <StatsSheet doc={doc} />}
      {orderKind && doc && <OrderSheet doc={doc} kind={orderKind} />}
      {prompt && <PromptSheet key={prompt.title} />}
      <FolderTestsSheet />
      {memoryOf !== null && doc?.sim && <MemorySheet doc={doc} element={memoryOf} />}
      {helpFor !== null && <ComponentHelp name={helpFor} />}
      {dropping && <div className="drop-overlay">{t('dropToOpen')}</div>}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((x) => (
          <div key={x.id} className={`toast ${x.tone}`}>
            {x.text}
          </div>
        ))}
        <UpdateNotice />
      </div>
    </div>
  )
}

/** Title bar actions of a state machine tab. Saving and undo are in the menu, as for circuits. */
function MachineToolbar({ machine }: { machine: MachineTab }): React.JSX.Element {
  return (
    <div className="toolbar">
      <button type="button" className="tool" onClick={requestAddState}>
        {t('fsmAddState')}
      </button>
      <button type="button" className="tool primary" onClick={() => run(machineToTable(machine))} disabled={machine.fsm.states.length === 0}>
        {t('fsmToTable')}
      </button>
    </div>
  )
}

function Toolbar({ doc }: { doc: DocState }): React.JSX.Element {
  const sim = doc.sim
  return (
    <div className="toolbar">
      <button type="button" className="tool" onClick={() => runCommand('runTests')} disabled={!!sim} title={`${t('runTests')} (⌘T)`}>
        {t('test')}
      </button>
      <button type="button" className="tool" onClick={() => runCommand('truthTable')} disabled={!!sim} title={`${t('truthTable')} (⇧⌘A)`}>
        {t('analyse')}
      </button>
      {sim ? (
        <button type="button" className="tool primary stop" onClick={() => runCommand('simStop')} title={`${t('simStop')} (Space)`}>
          <span className="glyph-stop" aria-hidden />
          {t('stop')}
        </button>
      ) : (
        <button type="button" className="tool primary" onClick={() => runCommand('simStart')} title={`${t('simStart')} (Space)`}>
          <span className="glyph-play" aria-hidden />
          {t('start')}
        </button>
      )}
    </div>
  )
}

/** Shown only while the simulation runs: state and step controls, next to the canvas. */
function SimBar({ doc }: { doc: DocState }): React.JSX.Element | null {
  const sim = doc.sim
  const err = doc.error
  const fixtureRows = useStore((s) => s.fixtureRows)
  const pinWizard = useStore((s) => s.pinWizard)
  if (pinWizard !== null && !sim)
    return (
      <div className="simbar wizard-banner" role="status">
        <span className="msg">{t('pinWizardBanner', pinWizard)}</span>
        <button type="button" onClick={() => useStore.setState({ pinWizard: null })}>
          {t('close')}
        </button>
      </div>
    )
  if (err)
    return (
      <div className="simbar error" role="alert">
        <strong>{t('simError')}</strong>
        <span className="msg">{err.message}</span>
        <button type="button" onClick={() => useStore.getState().setDoc(doc.id, () => ({ error: null }))}>
          {t('close')}
        </button>
      </div>
    )
  if (!sim) return null
  return (
    <div className="simbar">
      <span className="live-dot" aria-hidden />
      <strong>{sim.micro ? t('runningMicro') : t('running')}</strong>
      <span className="msg" />
      {sim.micro && (
        <button type="button" onClick={() => runCommand('simStep')} disabled={!sim.canStep} title="V">
          {t('step')}
        </button>
      )}
      {sim.canRunToBreak && (
        <button type="button" onClick={() => runCommand('simRunToBreak')} title="B">
          {t('simRunToBreak')}
        </button>
      )}
      {sim.gifFrames !== undefined && (
        <button type="button" className="recording" onClick={() => runCommand('gifStop')}>
          {t('gifStop', sim.gifFrames)}
        </button>
      )}
      {fixtureRows > 0 && (
        <button type="button" onClick={() => runCommand('fixtureDone')}>
          {t('fixtureDone')} ({fixtureRows})
        </button>
      )}
      {sim.clocks === 1 && !sim.realTime && (
        <button type="button" onClick={() => runCommand('simClock')} title="C">
          {t('simClock')}
        </button>
      )}
      <button
        type="button"
        aria-label={t('more')}
        onClick={() =>
          void dn.contextMenu([
            { id: 'fixtureRow', label: t('fixtureRow') },
            { id: 'fixtureDone', label: t('fixtureDone'), enabled: fixtureRows > 0 },
            { id: '-', label: '' },
            { id: 'inputsToDefault', label: t('inputsToDefault') },
            { id: 'gifStart', label: t('gifStart'), enabled: sim.gifFrames === undefined },
          ])
        }
      >
        {t('more')}
      </button>
    </div>
  )
}

function StatusBar({ doc }: { doc: DocState }): React.JSX.Element {
  const zoom = Math.round((doc.view?.scale ?? 1) * 100)
  const sel = doc.selection.elements.length + doc.selection.wires.length
  return (
    <footer className="statusbar">
      <span>{doc.sim ? (doc.sim.status ?? t('running')) : sel === 1 ? t('selected1') : sel > 0 ? t('selectedN', sel) : (doc.snapshot.undoLabel ?? t('ready'))}</span>
      <span className="spacer" />
      <button type="button" className="zoom" title={t('fit')} onClick={() => runCommand('fit')}>
        {zoom}%
      </button>
    </footer>
  )
}
