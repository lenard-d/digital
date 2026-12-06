import { createRoot } from 'react-dom/client'
import { App } from './App'
import { SettingsWindow } from './shell/SettingsWindow'
import { useStore } from './store'
import './styles/tokens.css'
import './styles/app.css'

// Read-only state access for automated UI tests.
;(window as unknown as { __dnState: () => unknown }).__dnState = () => useStore.getState()

// The settings window loads the same page with a hash.
const page = location.hash.startsWith('#settings-') ? location.hash.slice(10) : null
createRoot(document.getElementById('root')!).render(page ? <SettingsWindow page={page === 'svg' ? 'svg' : 'general'} /> : <App />)
