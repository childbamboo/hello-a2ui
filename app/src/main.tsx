import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/line-seed-jp/400.css'
import '@fontsource/line-seed-jp/700.css'
import '@fontsource-variable/jetbrains-mono'
import 'material-symbols/outlined.css'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
