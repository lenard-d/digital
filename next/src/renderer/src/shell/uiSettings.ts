import { core } from '../api'
import { useStore } from '../store'

type UiSettings = { colorScheme: string; colors: Record<string, string>; grid: boolean; fontScaling: number }

/**
 * Applies Digital's settings that change the look of the new interface:
 * the color scheme of the circuit (dark, color-blind, custom), the grid and the font size.
 * The default scheme keeps Digital Next's own light and dark palettes.
 */
export async function applyUiSettings(): Promise<void> {
  const s = await core<UiSettings>('settings.ui')
  let el = document.getElementById('dn-scheme') as HTMLStyleElement | null
  if (!el) {
    el = document.createElement('style')
    el.id = 'dn-scheme'
    document.head.appendChild(el)
  }
  const vars = Object.entries(s.colors)
    .map(([k, v]) => `${k}: ${v};`)
    .join(' ')
  // grid and background are the canvas itself; keep them in the theme, except for the dark scheme
  el.textContent = vars ? `:root, :root[data-theme='dark'] { ${vars} } ${s.colorScheme === 'DARK' ? '.canvas { background: var(--dig-background); }' : ''}` : ''
  document.body.style.zoom = String(Math.max(0.8, Math.min(3, s.fontScaling / 100)))
  useStore.setState({ showGrid: s.grid })
}
