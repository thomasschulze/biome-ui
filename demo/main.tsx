import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import '@fontsource/grenze-gotisch/600.css'
import './demo.css'

const root = document.getElementById('root')
if (!root) throw new Error('No #root in the page')

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
