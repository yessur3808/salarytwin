import { renderToString } from 'react-dom/server'
import { App } from './app.tsx'
export { pages } from './pages.ts'
export function render(url: string) {
  return renderToString(<App url={new URL(url)} />)
}
