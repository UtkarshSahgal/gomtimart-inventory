// The clinic runs on India time, so every date and time is shown in Asia/Kolkata whatever the viewer's timezone.
const TZ = 'Asia/Kolkata'

export const formatTime = (d) => new Date(d).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: TZ })

export const formatDate = (d) =>
  new Date(d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: TZ })

// 'YYYY-MM-DD' (a clinic day) as a readable label.
export const formatDay = (day, opts = { weekday: 'long', day: 'numeric', month: 'long' }) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-IN', { ...opts, timeZone: 'UTC' })

// Today's date at the clinic as 'YYYY-MM-DD'.
export const clinicToday = () => new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10)

export const initials = (name) =>
  name
    .replace(/^Dr\.\s*/, '')
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

export const formatRupees = (n) => `₹${Number(n).toLocaleString('en-IN')}`
