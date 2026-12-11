// "Do it for me" requests ("book me for 12 December at 12 pm"). The helper never acts on data, so it says
// who can do this and takes the person to the page where they can, or tells them who to ask.

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const MONTH = `(sept|${MONTHS.map((m) => `${m.slice(0, 3)}(?:${m.slice(3)})?`).join('|')})`
const monthIndex = (word) => MONTHS.findIndex((m) => m.startsWith(word.slice(0, 3)))
const ORD = '(?:st|nd|rd|th)?'
const OPEN = [
  [10 * 60, 13 * 60],
  [17 * 60, 19 * 60],
]

const HOW_TO = /^\s*(how|where|what|why|which|when|who|tell me)\b|\b(how do i|how to|how can i|how does|where do i|how much)\b/
const REQUEST = /\b(for me|can you|could you|will you|would you|please|pls|kindly|i want to|i need|i would like|i d like|do it|book me)\b/
// "what time can you book me" is still a request, though it starts like a question.
const CLEAR_REQUEST = /\b(book me|for me)\b/
// "I don't want to cancel" must not read as a cancel.
const NEGATED = /\b(don t|dont|do not|not|never|no need to)\s+(?:want to\s+|need to\s+)?[a-z]+/g

// Returns null for dates that do not exist, such as 31 February.
function calendarDate(year, month, day) {
  const date = new Date(year, month, day)
  return date.getMonth() === month && date.getDate() === day ? date : null
}

// Reads a day and a time from the request, e.g. "12th december at 12:00 pm", "25/12 at 11" or "monday 10.30".
// shortcut: dates use the device's clock, which is IST for the clinic's own users; pass today in IST if not.
export function parseWhen(question, today = new Date()) {
  const q = question.toLowerCase().replace(/\b([ap])\.m\.?/g, '$1m')
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const later = (days) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + days)
  let date = null
  const dayFirst = q.match(new RegExp(`\\b(\\d{1,2})${ORD}\\s+(?:the\\s+|of\\s+)?${MONTH}\\b(?:,?\\s+(\\d{4}))?`))
  const monthFirst = q.match(new RegExp(`\\b${MONTH}\\s+(?:the\\s+)?(\\d{1,2})${ORD}\\b(?:,?\\s+(\\d{4}))?`))
  const numeric = q.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/)
  const weekday = q.match(new RegExp(`\\b(${WEEKDAYS.join('|')})\\b`))
  if (dayFirst || monthFirst || numeric) {
    const [d, m, y] = dayFirst
      ? [dayFirst[1], monthIndex(dayFirst[2]), dayFirst[3]]
      : monthFirst
        ? [monthFirst[2], monthIndex(monthFirst[1]), monthFirst[3]]
        : [numeric[1], Number(numeric[2]) - 1, numeric[3]]
    date = calendarDate(y ? Number(y) : start.getFullYear(), m, Number(d))
    // No year given and the day has passed: they mean next year.
    if (date && !y && date < start) date = calendarDate(start.getFullYear() + 1, m, Number(d))
  } else if (/\bday after tomorrow\b/.test(q)) date = later(2)
  else if (/\btomorrow\b/.test(q)) date = later(1)
  else if (/\btoday\b/.test(q)) date = later(0)
  else if (weekday) date = later((WEEKDAYS.indexOf(weekday[1]) - start.getDay() + 7) % 7 || 7)

  let minutes = null
  const time =
    q.match(/\b(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|noon)\b/) ??
    q.match(new RegExp(`\\b(?:at|by|around)\\s+(\\d{1,2})(?:[:.](\\d{2}))?\\b(?![/.:]|\\s*${ORD}\\s*(?:of\\s+)?${MONTH})`)) ??
    q.match(/\b(\d{1,2})[:.](\d{2})\b/)
  if (time) {
    let hour = Number(time[1])
    const mins = Number(time[2] ?? 0)
    if (time[3] === 'pm' && hour < 12) hour += 12
    else if (time[3] === 'am' && hour === 12) hour = 0
    // No am/pm: the clinic never opens before 8, so "at 5:30" is the evening session.
    else if (!time[3] && hour < 8) hour += 12
    if (hour < 24 && mins < 60) minutes = hour * 60 + mins
  } else if (/\bnoon\b/.test(q)) minutes = 12 * 60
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

// The earliest verb decides ("I need my booking cancelled" is a cancel); without a verb, the first action
// in this list with a matching noun wins.
const ACTIONS = [
  {
    id: 'action-cancel',
    verbs: ['cancel', 'cancelled', 'canceled', 'cancellation'],
    who: ['RECEPTIONIST', 'PATIENT'],
    allowed: () => 'I cannot cancel from the chat. Open Appointments and press Cancel on the booking; the time is freed for someone else.',
    refused: () => 'Doctors cannot cancel bookings. Ask the reception desk, or the patient can cancel from their own account.',
    link: { to: '/appointments', label: 'Go to Appointments' },
  },
  {
    id: 'action-notes',
    verbs: ['write', 'prescribe'],
    nouns: ['notes', 'note', 'prescription', 'diagnosis'],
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
    verbs: ['pay'],
    nouns: ['payment', 'bill', 'fee', 'receipt'],
    who: ['RECEPTIONIST'],
    allowed: () =>
      'I cannot take money from the chat. On Appointments, press Record payment on a patient who has arrived and choose cash, UPI or card.',
    refused: (role) =>
      role === 'PATIENT'
        ? 'Payment is taken at the reception desk once you arrive. Your receipts then appear in My records under Payments.'
        : 'Payments are recorded by the reception desk. You can see payments for your own visits in a patient’s file.',
    link: { to: '/appointments', label: 'Go to Appointments' },
    refusedLink: () => ({ to: '/records', label: 'Open records' }),
  },
  {
    id: 'action-profile',
    nouns: ['phone', 'name', 'profile', 'weight', 'height', 'age', 'details'],
    who: ['RECEPTIONIST', 'DOCTOR', 'PATIENT'],
    allowed: (role) =>
      `I cannot change your details from the chat. Open My profile to edit your name and phone${role === 'PATIENT' ? ', age, weight and height' : ''}.`,
    link: { to: '/profile', label: 'Open My profile' },
  },
  {
    id: 'action-reschedule',
    verbs: ['reschedule', 'postpone', 'move my appointment', 'move my booking', 'change my appointment', 'change my booking'],
    who: ['RECEPTIONIST', 'PATIENT'],
    allowed: (role, when) =>
      `I cannot move a booking from the chat, and a booking is never moved, only replaced: cancel it on Appointments, then book the new time${describeWhen(when)} on Book.`,
    refused: (role, when) =>
      `Doctors cannot move bookings${describeWhen(when)}. Ask the reception desk, or the patient can cancel and book again from their own account.`,
    link: { to: '/appointments', label: 'Go to Appointments' },
    withHours: true,
  },
  {
    id: 'action-refund',
    verbs: ['refund', 'refunded'],
    who: ['RECEPTIONIST'],
    allowed: () =>
      'I cannot give refunds from the chat. Open Patients, find the patient, and under Payments press Refund with a short reason.',
    refused: (role) =>
      role === 'PATIENT'
        ? 'Refunds are given at the reception desk; please ask them. The refund then shows in My records under Payments.'
        : 'Refunds are given by the reception desk.',
    link: { to: '/records', label: 'Go to Patients' },
    refusedLink: (role) => role === 'PATIENT' && { to: '/records', label: 'Open My records' },
  },
  {
    id: 'action-book',
    verbs: ['book'],
    nouns: ['booking', 'appointment', 'slot'],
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
  const q = ` ${question
    .toLowerCase()
    .replace(/[^a-z0-9:]+/g, ' ')
    .trim()
    .replace(NEGATED, ' ')} `
  if (HOW_TO.test(q) && !CLEAR_REQUEST.test(q)) return null
  const first = (words = []) => Math.min(...words.map((w) => q.indexOf(` ${w} `)).filter((i) => i >= 0))
  const byVerb = ACTIONS.map((a) => [a, first(a.verbs)])
    .filter(([, at]) => at < Infinity)
    .sort((x, y) => x[1] - y[1])[0]?.[0]
  const action = byVerb ?? ACTIONS.find((a) => a.nouns?.some((w) => q.includes(` ${w} `)))
  if (!action) return null
  const startsWithVerb = /^\s*(book|cancel|write|record|take|change|update|edit|pay|make|reschedule|postpone|move|refund)\b/.test(q)
  if (!REQUEST.test(q) && !startsWithVerb) return null

  const role = ctx?.role
  const when = parseWhen(question, today)
  const permitted = !role || action.who.includes(role)
  let text = permitted ? action.allowed(role, when) : action.refused(role, when)
  if (action.withHours) text += hoursWarning(when)
  const link = permitted ? action.link : action.refusedLink?.(role) || undefined
  return { id: action.id, text, link }
}
