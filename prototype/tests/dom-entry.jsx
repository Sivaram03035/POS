/**
 * Test entry for the jsdom interaction suite.
 *
 * The bundle exposes `mountApp`, the stores and a couple of helpers so the
 * Node-side test can drive the real React tree the same way a cashier would.
 */
import { createRoot } from 'react-dom/client'
import { act } from 'react-dom/test-utils'
import App from '../src/App.jsx'
import { useAppStore } from '../src/store/useAppStore.js'
import { useCartStore } from '../src/store/useCartStore.js'

export function mountApp(container) {
  const root = createRoot(container)
  act(() => {
    root.render(<App />)
  })
  return {
    root,
    unmount: () => act(() => root.unmount()),
  }
}

export { act, useAppStore, useCartStore }
