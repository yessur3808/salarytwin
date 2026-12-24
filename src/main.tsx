import { createRoot, hydrateRoot } from 'react-dom/client'
import { App } from './app.tsx'
import './style.css'
import './explore.css'

const root = document.getElementById('root')!
const app = <App url={new URL(location.href)} />
// A shared URL can contain a private salary and differs from the public example.
if (root.hasChildNodes() && !location.hash) hydrateRoot(root, app)
else createRoot(root).render(app)
