import { core, dn } from './api'
import { activeDoc, toast } from './store'
import { t } from '../../shared/i18n'

function baseName(file: string | null, ext: string): string {
  const name = (file ?? t('untitled')).split(/[\\/]/).pop()!.replace(/\.dig$/i, '')
  return `${name}.${ext}`
}

/** Exports the circuit as an image with Digital's own exporter, so it looks like the original export. */
export async function exportImage(kind: 'svg' | 'png' | 'pngLarge'): Promise<void> {
  const d = activeDoc()
  if (!d) return
  const ext = kind === 'svg' ? 'svg' : 'png'
  const path = (await dn.saveDialog({
    defaultPath: baseName(d.snapshot.file, ext),
    filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
  })) as string | null
  if (!path) return
  await core('export.image', { docId: d.id, path, kind })
  toast(t('exported', path.split(/[\\/]/).pop()!))
}

export async function exportZip(): Promise<void> {
  const d = activeDoc()
  if (!d) return
  const path = (await dn.saveDialog({ defaultPath: baseName(d.snapshot.file, 'zip'), filters: [{ name: 'ZIP', extensions: ['zip'] }] })) as string | null
  if (!path) return
  await core('export.zip', { docId: d.id, path })
  toast(t('exported', path.split(/[\\/]/).pop()!))
}

export async function exportHdl(kind: 'vhdl' | 'verilog'): Promise<void> {
  const d = activeDoc()
  if (!d) return
  const ext = kind === 'vhdl' ? 'vhdl' : 'v'
  const path = (await dn.saveDialog({
    defaultPath: baseName(d.snapshot.file, ext),
    filters: [{ name: kind.toUpperCase(), extensions: [ext] }],
  })) as string | null
  if (!path) return
  await core('export.hdl', { docId: d.id, path, kind })
  toast(t('exported', path.split(/[\\/]/).pop()!))
}
