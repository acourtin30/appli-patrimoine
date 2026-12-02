import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '@fontsource/space-grotesk/500.css'
import '@fontsource/space-grotesk/700.css'
import './index.css'
import App from './App.tsx'
import { demanderStockagePersistant, enregistrerInstantane } from './db.ts'
import { initialiserCategories } from './categories.ts'

demanderStockagePersistant()
initialiserCategories()
// Recalcule la photo du jour : corrige l'accueil si un calcul a changé depuis la dernière ouverture
enregistrerInstantane().catch(() => {})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
