import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './guide.css'
import { GuidePage } from './GuidePage.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <GuidePage />
  </StrictMode>,
)
