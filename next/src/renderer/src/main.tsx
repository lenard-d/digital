import { createRoot } from 'react-dom/client'
import { App } from './App'
import { useStore } from './store'

// Read-only state access for automated UI tests.
;(window as unknown as { __dnState: () => unknown }).__dnState = () => useStore.getState()
import './styles/tokens.css'
import './styles/app.css'

createRoot(document.getElementById('root')!).render(<App />)
