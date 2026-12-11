import { useCallback, useState } from 'react'
import { newIdempotencyKey } from '../api'

// One key per form fill. A double-click or a retry after a timeout sends the same key,
// so the server does the work only once. Call renew() after a success to start a new form.
export function useIdempotencyKey() {
  const [key, setKey] = useState(newIdempotencyKey)
  const renew = useCallback(() => setKey(newIdempotencyKey()), [])
  return [key, renew]
}
