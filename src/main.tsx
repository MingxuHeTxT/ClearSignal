import { createRoot } from 'react-dom/client'
import { App } from './web/App.tsx'
import './web/styles.css'

createRoot(document.getElementById('root')!).render(<App />)
