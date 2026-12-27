import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/anton/400.css'
import '@fontsource-variable/bodoni-moda/opsz.css'
import '@fontsource-variable/bodoni-moda/opsz-italic.css'
import '@fontsource/instrument-serif/400.css'
import '@fontsource/instrument-serif/400-italic.css'
import '@fontsource-variable/syne/wght.css'
import '@fontsource-variable/cormorant-garamond/wght.css'
import '@fontsource-variable/cormorant-garamond/wght-italic.css'
import '@fontsource/archivo-black/400.css'
import './index.css'
import { App } from './App'
import { resolvePresentationModeFromHash } from './store/useMoodlyStore'

const initialMode = resolvePresentationModeFromHash(window.location.hash)
document.documentElement.dataset['mode'] = initialMode

const container = document.getElementById('root')
if (!container) {
  throw new Error('Root container #root not found.')
}

createRoot(container).render(
  <StrictMode>
    <App initialMode={initialMode} />
  </StrictMode>
)
