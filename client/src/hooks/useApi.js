import { useCallback, useEffect, useState } from 'react'
import { api } from '../api'

// Loads `path` and reloads whenever it changes. reload() refetches after an action.
// The previous data stays on screen while the next request is in flight, so tables don't flicker.
export function useApi(path) {
  const [tick, setTick] = useState(0)
  const [state, setState] = useState({ key: null, data: null, error: null })
  const key = `${path}#${tick}`

  useEffect(() => {
    let active = true
    api(path)
      .then((data) => active && setState({ key, data, error: null }))
      .catch((err) => active && setState({ key, data: null, error: err.message }))
    return () => {
      active = false
    }
  }, [key, path])

  const reload = useCallback(() => setTick((t) => t + 1), [])
  return { data: state.data, error: state.error, loading: state.key !== key, reload }
}
