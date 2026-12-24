import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../index.css'
import './play.css'
import { GamePage } from './GamePage.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <GamePage />
  </StrictMode>,
)
