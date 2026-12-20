import { useStore } from '../store'
import { runCommand } from '../commands'
import { t } from '../../../shared/i18n'
import { CloseIcon } from './Icon'

/** Results of all test cases in all circuits of a folder. Replaces Digital's "Run all tests" window. */
export function FolderTestsSheet(): React.JSX.Element | null {
  const ft = useStore((s) => s.folderTests)
  if (!ft) return null
  const close = (): void => useStore.setState({ folderTests: null })
  const files = ft.files
  const passed = files?.filter((f) => f.status === 'passed').length ?? 0
  const withTests = files?.filter((f) => f.status !== 'unknown').length ?? 0
  return (
    <div className="sheet-backdrop" onPointerDown={close} onKeyDown={(e) => e.key === 'Escape' && close()}>
      <div className="sheet" role="dialog" tabIndex={-1} aria-label={t('folderTestsTitle', ft.folder)} onPointerDown={(e) => e.stopPropagation()}>
        <header>
          <h2>{t('folderTestsTitle', ft.folder.split(/[\\/]/).pop() ?? '')}</h2>
          <span className="spacer" />
          <button type="button" className="icon-button" aria-label={t('close')} onClick={close} autoFocus>
            <CloseIcon />
          </button>
        </header>
        <div className="panel-body">
          {!files && <p className="muted">{t('folderTestsRunning')}</p>}
          {files && (
            <>
              <p className={passed === withTests ? 'test-summary ok' : 'test-summary fail'}>
                <strong>{t('testsPassed', passed, withTests)}</strong>
              </p>
              <table className="data-table folder-tests">
                <tbody>
                  {files.map((f) => (
                    <tr key={f.path} className={f.status}>
                      <td>
                        <span className={`badge-dot ${f.status}`} aria-hidden />
                      </td>
                      <td>
                        <button type="button" className="link" onClick={() => runCommand('openPath', f.path)}>
                          {f.name}
                        </button>
                      </td>
                      <td className="msg">{f.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
