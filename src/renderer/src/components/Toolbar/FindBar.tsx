import { useEffect, useRef } from 'react'
import { useBrowser } from '../../context/BrowserContext'

export default function FindBar() {
  const { state, dispatch, findInPage, stopFindInPage } = useBrowser()
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (state.findOpen) {
      const timer = window.setTimeout(() => {
        inputRef.current?.focus()
        inputRef.current?.select()
      }, 20)
      return () => window.clearTimeout(timer)
    }
    return undefined
  }, [state.findOpen])

  if (!state.findOpen) return null
  const findNext = (forward: boolean): void => {
    if (state.findQuery) findInPage(state.findQuery, forward, true)
  }

  return (
    <div className="toolbar-find" role="search" aria-label="Find in page">
      <span className="toolbar-find-icon" aria-hidden="true">
        ⌕
      </span>
      <input
        ref={inputRef}
        value={state.findQuery}
        onChange={(event) => {
          const value = event.target.value
          dispatch({ type: 'SET_FIND_QUERY', payload: value })
          if (value) findInPage(value)
          else dispatch({ type: 'SET_FIND_RESULT', payload: { matches: 0, activeMatch: 0 } })
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            findNext(!event.shiftKey)
          } else if (event.key === 'Escape') {
            event.preventDefault()
            stopFindInPage()
          }
        }}
        placeholder="Find in this page"
        aria-label="Find text"
      />
      <span className="toolbar-find-count" aria-live="polite">
        {state.findQuery ? `${state.findActiveMatch}/${state.findMatches}` : '0/0'}
      </span>
      <button
        onClick={() => findNext(false)}
        disabled={!state.findQuery}
        title="Previous match (Shift+Enter)"
      >
        ↑
      </button>
      <button onClick={() => findNext(true)} disabled={!state.findQuery} title="Next match (Enter)">
        ↓
      </button>
      <button className="toolbar-find-close" onClick={stopFindInPage} title="Close (Esc)">
        ×
      </button>
    </div>
  )
}
