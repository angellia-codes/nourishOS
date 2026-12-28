import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './app/App'
import { initPwa } from '@/lib/pwa'
// Self-hosted so the service worker can cache them (STYLE_GUIDE.md § Typography).
import '@fontsource-variable/archivo'
import '@fontsource/ibm-plex-mono/400.css'
import '@fontsource/ibm-plex-mono/500.css'
import '@/styles/globals.css'

initPwa()

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
