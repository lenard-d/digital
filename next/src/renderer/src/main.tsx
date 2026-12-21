import { createRoot } from 'react-dom/client'
import { App } from './App'
import { SettingsWindow } from './shell/SettingsWindow'
import { useStore } from './store'
import { menuCommandsDoneCount } from './commands'
import './styles/tokens.css'
import './styles/app.css'

// Read-only state access for automated UI tests.
Object.assign(window, { __dnState: () => useStore.getState(), __dnCommandsDone: menuCommandsDoneCount })

// Platform for small layout differences (traffic lights on macOS, menu bar in the window elsewhere).
document.documentElement.dataset.platform = navigator.platform.toLowerCase().includes('mac') ? 'mac' : 'other'

// The settings window loads the same page with a hash.
const page = location.hash.startsWith('#settings-') ? location.hash.slice(10) : null
createRoot(document.getElementById('root')!).render(page ? <SettingsWindow page={page === 'svg' ? 'svg' : 'general'} /> : <App />)
