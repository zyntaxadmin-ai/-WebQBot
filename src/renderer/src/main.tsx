import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './styles/base.css'
import './styles/shell.css'
import './styles/screens.css'
import './styles/workspace.css'
import './styles/bridge.css'

createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>)
