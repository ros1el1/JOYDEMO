import { appPath } from './paths'
import React from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/crimson-text/latin-400.css'
import '@fontsource-variable/hanken-grotesk'
import './style.css'
import App from './App'

createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { void navigator.serviceWorker.register(appPath('/sw.js')).catch(console.error) })
}
