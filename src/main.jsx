import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { AppProvider } from './context/AppContext'
import { loadServerStatus } from './lib/api'
import { configureTmdb } from './lib/tmdb'
import App from './App'
import './index.css'

// Ask the server what is configured (TMDB, library) before the first render.
configureTmdb(await loadServerStatus())

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AppProvider>
        <App />
      </AppProvider>
    </BrowserRouter>
  </StrictMode>,
)
