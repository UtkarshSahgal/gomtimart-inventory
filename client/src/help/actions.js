// "Do it for me" requests ("book me for 12 December at 12 pm"). The helper never acts on data, so it says
// who can do this and takes the person to the page where they can, or tells them who to ask.

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const MONTH = `(${MONTHS.map((m) => `${m.slice(0, 3)}(?:${m.slice(3)})?`).join('|')})`
const monthIndex = (word) => MONTHS.findIndex((m) => m.startsWith(word.slice(0, 3)))
const OPEN = [
  [10 * 60, 13 * 60],
  [17 * 60, 19 * 60],
]

const HOW_TO = /^\s*(how|where|what|why|which|when|who)\b|\b(how do i|how to|how can i|how does|where do i)\b/
const REQUEST = /\b(for me|can you|could you|will you|would you|please|i want you to|do it|book me)\b/

// Reads a day and a time from the request, e.g. "12th december at 12:00 pm" or "tomorrow 10:30".
export function parseWhen(question, today = new Date()) {
  const q = question.toLowerCase()
  let date = null
  const dayFirst = q.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:the\\s+|of\\s+)?${MONTH}\\b`))
  const monthFirst = q.match(new RegExp(`\\b${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`))
  if (dayFirst || monthFirst) {
    const day = Number(dayFirst ? dayFirst[1] : monthFirst[2])
    const month = monthIndex(dayFirst ? dayFirst[2] : monthFirst[1])
    date = new Date(today.getFullYear(), month, day)
    if (date < new Date(today.getFullYear(), today.getMonth(), today.getDate())) date.setFullYear(today.getFullYear() + 1)
  } else if (/\btomorrow\b/.test(q)) {
    date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1)
  } else if (/\btoday\b/.test(q)) {
    date = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  }

  let minutes = null
  const time = q.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/) ?? q.match(/\bat\s+(\d{1,2}):(\d{2})\b/)
  if (time) {
    const hour = Number(time[1])
    const pm = time[3] === 'pm' && hour < 12
    const midnight = time[3] === 'am' && hour === 12
    minutes = (pm ? hour + 12 : midnight ? 0 : hour) * 60 + Number(time[2] ?? 0)
  }
  return { date, minutes }
}

const formatTime = (minutes) => {
  const h = Math.floor(minutes / 60)
  return `${h % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}
const formatDate = (date) => `${date.getDate()} ${MONTHS[date.getMonth()][0].toUpperCase()}${MONTHS[date.getMonth()].slice(1)}`

function describeWhen({ date, minutes }) {
  const parts = [date && formatDate(date), minutes != null && `at ${formatTime(minutes)}`].filter(Boolean)
  return parts.length ? ` for ${parts.join(' ')}` : ''
}

function hoursWarning({ date, minutes }) {
  const notes = []
  if (date && date.getDay() === 0) notes.push(`The clinic is closed on Sundays, so ${formatDate(date)} is not possible.`)
  if (minutes != null && !OPEN.some(([from, to]) => minutes >= from && minutes < to)) {
    notes.push(`The clinic is closed at ${formatTime(minutes)}; it is open 10:00 AM to 1:00 PM and 5:00 PM to 7:00 PM, Monday to Saturday.`)
  }
  return notes.length ? ` ${notes.join(' ')}` : ''
}

// Order matters: the first action whose words appear wins ("cancel my appointment" is a cancel, not a booking).
const ACTIONS = [
  {
    id: 'action-cancel',
    words: ['cancel'],
    who: ['RECEPTIONIST', 'PATIENT'],
    allowed: () => 'I cannot cancel from the chat. Open Appointments and press Cancel on the booking; the time is freed for someone else.',
    refused: () => 'Doctors cannot cancel bookings. Ask the reception desk, or the patient can cancel from their own account.',
    link: { to: '/appointments', label: 'Go to Appointments' },
  },
  {
    id: 'action-notes',
    words: ['notes', 'note', 'prescription', 'prescribe', 'diagnosis'],
    who: ['DOCTOR'],
    allowed: () => 'I cannot write notes for you. Open My appointments and press Write notes on a patient who has arrived.',
    refused: (role) =>
      role === 'PATIENT'
        ? 'Only your doctor writes visit notes. You can read them in My records.'
        : 'Only the treating doctor writes visit notes. Reception marks the patient Arrived so the doctor can start.',
    link: { to: '/appointments', label: 'Go to My appointments' },
    refusedLink: (role) => role === 'PATIENT' && { to: '/records', label: 'Open My records' },
  },
  {
    id: 'action-pay',
    words: ['pay', 'payment', 'bill', 'fee', 'receipt'],
    who: ['RECEPTIONIST'],
    allowed: () => 'I cannot take money from the chat. On Appointments, press Record payment on a patient who has arrived and choose cash, UPI or card.',
    refused: (role) =>
      role === 'PATIENT'
        ? 'Payment is taken at the reception desk once you arrive. Your receipts then appear in My records under Payments.'
        : 'Payments are recorded by the reception desk. You can see payments for your own visits in a patient’s file.',
    link: { to: '/appointments', label: 'Go to Appointments' },
    refusedLink: () => ({ to: '/records', label: 'Open records' }),
  },
  {
    id: 'action-profile',
    words: ['phone', 'name', 'profile', 'weight', 'height', 'age', 'details'],
    who: ['RECEPTIONIST', 'DOCTOR', 'PATIENT'],
    allowed: (role) =>
      `I cannot change your details from the chat. Open My profile to edit your name and phone${role === 'PATIENT' ? ', age, weight and height' : ''}.`,
    link: { to: '/profile', label: 'Open My profile' },
  },
  {
    id: 'action-book',
    words: ['book', 'booking', 'appointment', 'slot'],
    who: ['RECEPTIONIST', 'PATIENT'],
    allowed: (role, when) =>
      role === 'PATIENT'
        ? `I cannot book for you, but it only takes a minute${describeWhen(when)}: open Book, pick the doctor, then the day and a free time.`
        : `I cannot book from the chat. Open Book, pick the doctor, the day and time${describeWhen(when)}, and the patient.`,
    refused: (role, when) =>
      `Doctors cannot book appointments${describeWhen(when)}. Ask the reception desk to book it, or the patient can book from their own account.`,
    link: { to: '/book', label: 'Go to Book' },
    withHours: true,
  },
]

// Returns an answer for a "do it for me" request, or null when the question is something else.
export function answerAction(question, ctx, today) {
  const q = ` ${question.toLowerCase().replace(/[^a-z0-9:]+/g, ' ').trim()} `
  if (HOW_TO.test(q)) return null
  const action = ACTIONS.find((a) => a.words.some((w) => q.includes(` ${w} `)))
  if (!action) return null
  const startsWithVerb = /^\s*(book|cancel|write|record|take|change|update|edit|pay|make)\b/.test(q)
  if (!REQUEST.test(q) && !startsWithVerb) return null

  const role = ctx?.role
  const when = parseWhen(question, today)
  const permitted = !role || action.who.includes(role)
  let text = permitted ? action.allowed(role, when) : action.refused(role, when)
  if (action.withHours) text += hoursWarning(when)
  const link = permitted ? action.link : action.refusedLink?.(role) || undefined
  return { id: action.id, text, link }
}
