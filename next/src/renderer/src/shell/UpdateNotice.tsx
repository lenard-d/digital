import { useEffect, useState } from 'react'
import { dn } from '../api'
import { t } from '../../../shared/i18n'
import type { UpdateStatus } from '../../../shared/update'
import { CloseIcon } from './Icon'

/**
 * A new version: "Restart" when it is downloaded (Windows, AppImage), "Download" when the
 * user installs it by hand (macOS, .deb). Stays until the user closes it.
 */
export function UpdateNotice(): React.JSX.Element | null {
  const [status, setStatus] = useState<UpdateStatus | null>(null)
  const [closed, setClosed] = useState(false)

  useEffect(() => {
    void dn.updateStatus().then((s) => s && setStatus(s))
    return dn.onUpdateStatus((s) => {
      setStatus(s)
      setClosed(false)
    })
  }, [])

  if (!status || closed) return null
  const ready = status.state === 'ready'
  return (
    <div className="update-notice" role="status">
      <span>{t(ready ? 'updateReady' : 'updateAvailable', status.version)}</span>
      <button type="button" className="primary" onClick={() => void dn.updateAct()}>
        {t(ready ? 'updateRestart' : 'updateDownload')}
      </button>
      <button type="button" className="icon-button" aria-label={t('close')} onClick={() => setClosed(true)}>
        <CloseIcon />
      </button>
    </div>
  )
}
