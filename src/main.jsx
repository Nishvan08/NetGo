import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { AppProvider } from './context/AppContext'
import { loadServerStatus } from './lib/api'
import { configureTmdb } from './lib/tmdb'
import { initSync } from './lib/sync'
import App from './App'
import './index.css'

// Ask the server what is configured (TMDB, library) before the first render.
const status = await loadServerStatus()
configureTmdb(status)
// Bring in viewing progress saved on the server (from another device or an earlier domain) before the
// app reads localStorage. Never blocks the app for more than a few seconds.
await Promise.race([initSync(status?.online ?? status?.ok), new Promise((r) => setTimeout(r, 3000))])

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AppProvider>
        <App />
      </AppProvider>
    </BrowserRouter>
  </StrictMode>,
)
