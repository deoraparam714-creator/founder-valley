import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/inter/latin-700.css'
import '@fontsource/fraunces/latin-500.css'
import '@fontsource/fraunces/latin-700.css'
import '@fontsource/fraunces/latin-900.css'
import '@fontsource/fraunces/latin-500-italic.css'
import '@fontsource/jetbrains-mono/latin-500.css'
import '@fontsource/jetbrains-mono/latin-700.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Dev-only hooks for automated playtesting.
if (import.meta.env.DEV) {
  import('./game/store').then(({ useGame }) => ((window as unknown as Record<string, unknown>).__game = useGame))
  import('./world/playerState').then(({ player }) => ((window as unknown as Record<string, unknown>).__player = player))
}
