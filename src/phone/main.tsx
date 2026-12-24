import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../index.css'
import './phone.css'
import { PhonePage } from './PhonePage.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PhonePage />
  </StrictMode>,
)
