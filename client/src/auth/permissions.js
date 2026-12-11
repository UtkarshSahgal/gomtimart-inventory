// Mirrors the server's rules so the UI only offers actions the API will accept.
// The server still enforces every rule; this only hides buttons.
export function canChangeStockAt(user, locationCode) {
  if (!user) return false
  if (user.role === 'ADMIN') return true
  if (user.role === 'STORE_MANAGER') return user.locationCode === locationCode
  return false
}

export function canHandleOrdersAt(user, locationCode) {
  if (!user) return false
  if (user.role === 'ADMIN' || user.role === 'ORDER_DESK') return true
  return user.role === 'STORE_MANAGER' && user.locationCode === locationCode
}

export const canTransfer = (user) => user?.role === 'ADMIN' || user?.role === 'STORE_MANAGER'
