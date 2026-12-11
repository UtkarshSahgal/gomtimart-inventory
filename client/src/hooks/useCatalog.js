import { useEffect, useState } from 'react'
import { api } from '../api'

let cache = null

// Locations and SKUs change rarely, so they are loaded once per session and shared by every screen.
export function useCatalog() {
  const [catalog, setCatalog] = useState(cache ?? { locations: [], skus: [], loading: true, error: null })

  useEffect(() => {
    if (cache) return
    Promise.all([api('/locations'), api('/skus')])
      .then(([l, s]) => {
        cache = { locations: l.locations, skus: s.skus, loading: false, error: null }
        setCatalog(cache)
      })
      .catch((err) => setCatalog({ locations: [], skus: [], loading: false, error: err.message }))
  }, [])

  return catalog
}
