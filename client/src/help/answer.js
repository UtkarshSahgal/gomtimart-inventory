// Rule-based help: picks the topic whose keywords best match the question. No AI and no network calls,
// so it costs nothing to run and never sees any data.
// A topic's text is a string, a list of variants (one is picked at random), or a function of the
// current role ({ role, can }). When two topics score the same, the one listed first wins, so the
// specific topics come before the general ones and the small-talk topics come last.
export const TOPICS = [
  // About the app
  {
    id: 'what-is',
    question: 'What is this app?',
    keywords: ['what is this', 'about', 'app', 'gomti care', 'clinic', 'purpose', 'explain', 'overview', 'website'],
    text: 'Gomti Care is a small clinic in Lucknow. Patients book a 15-minute time with a doctor, the reception checks them in, and the doctor writes visit notes that become their medical history.',
    link: { to: '/start', label: 'Open Start here' },
  },
  {
    id: 'getting-started',
    question: 'Where do I start?',
    keywords: ['where do i start', 'get started', 'getting started', 'first time', 'new here', 'tour', 'guide', 'tutorial', 'begin', 'start'],
    text: 'Open Start here. It walks one patient through the clinic in four steps: book, check in, write notes, see the history.',
    link: { to: '/start', label: 'Open Start here' },
  },
  {
    id: 'doctors',
    question: 'Which doctors are there?',
    keywords: ['which doctors', 'doctors', 'doctor list', 'specialist', 'specialists', 'specialty', 'paediatrician', 'pediatrician', 'dermatologist', 'physician', 'mehra', 'saxena', 'siddiqui', 'child', 'skin'],
    text: 'Three doctors: Dr. Anjali Mehra (General Physician), Dr. Rahul Saxena (Paediatrician, for children) and Dr. Farah Siddiqui (Dermatologist, for skin).',
    link: { to: '/book', label: 'Book with one of them' },
  },
  {
    id: 'hours',
    question: 'What are the clinic timings and slots?',
    keywords: ['slot', 'slots', 'what is a slot', '15 minutes', 'timings', 'timing', 'clinic timings', 'clinic hours', 'hours', 'open', 'opening', 'closed', 'sunday', 'when is the clinic', 'working hours', 'morning', 'evening'],
    text: 'Monday to Saturday, 10:00 to 13:00 and 17:00 to 19:00 (India time). Each slot is 15 minutes. The clinic is closed on Sundays.',
  },

  // Roles and access
  {
    id: 'my-role',
    question: 'What can I do with my role?',
    keywords: ['what can i do', 'my role', 'who am i', 'my permissions', 'my access', 'am i allowed', 'current role'],
    text: (ctx) =>
      ctx?.role
        ? `You are viewing as ${ctx.role}. ${ctx.can} Switch roles from the "Viewing as" menu at the top.`
        : 'What you can do depends on your role. Your role is shown in the top bar.',
  },
  {
    id: 'privacy',
    question: 'Who can read medical notes?',
    keywords: ['privacy', 'private', 'my data', 'data safe', 'who can see', 'who can read', 'read my notes', 'see my records', 'see my history', 'doctors can see', 'after i cancel', 'confidential', 'receptionist read', 'secure'],
    text: 'Only the patient, and doctors the patient has a booked or completed visit with. A cancelled or missed booking gives a doctor no access. The receptionist can book and check people in but can never open medical notes. The server enforces this, not just the screen.',
  },
  {
    id: 'no-button',
    question: "Why can't I see a button?",
    keywords: ['cant', 'can t', 'cannot', 'button', 'buttons', 'hidden', 'not allowed', 'permission', 'disabled', 'missing button'],
    text: 'Buttons appear only when your role may use them. For example only the doctor sees "Write notes", and only once the patient has arrived. Switch roles from the top bar.',
  },
  {
    id: 'roles',
    question: 'How do I switch roles?',
    keywords: ['role', 'roles', 'switch', 'change role', 'viewing as', 'receptionist', 'patient view', 'doctor view', 'user', 'users'],
    text: 'Use the "Viewing as" menu in the top bar: Receptionist, Doctor (Dr. Mehra) or Patient (Priya Sharma). The page changes to what that person can do.',
  },
  {
    id: 'login',
    question: 'Do I need a password?',
    keywords: ['password', 'sign in', 'login', 'log in', 'credentials', 'account', 'sign up', 'register'],
    text: 'Not for the demo: the Open demo button signs you in. To use an email instead, open "Sign in with an account" on the first page. The demo password is in the project README.',
  },
  {
    id: 'logout',
    question: 'How do I log out?',
    keywords: ['log out', 'logout', 'sign out', 'signout', 'exit', 'leave'],
    text: 'Press Log out at the top right. You can come back any time with Open demo.',
  },
  {
    id: 'session',
    question: 'Why was I logged out?',
    keywords: ['logged out', 'how long', 'session', 'expired', 'expire', 'timeout', 'kicked out', 'please log in'],
    text: 'A sign-in lasts 8 hours, then you are asked to log in again. Press Open demo to continue.',
  },

  // Booking
  {
    id: 'slot-taken',
    question: 'Why can I not book this time?',
    keywords: ['taken', 'already taken', 'not book', 'why can i not', 'not available', 'unavailable', 'crossed out', 'struck', 'greyed', 'can not book', 'cannot book', 'can t book', 'fail', 'failed', 'error'],
    text: 'Crossed-out times are already booked or have passed. If someone books the same time a moment before you, you are told it is taken and the list refreshes. Pick another time.',
    link: { to: '/book', label: 'Go to Book' },
  },
  {
    id: 'double-booking',
    question: 'Can two people book the same time?',
    keywords: ['same slot', 'same time', 'two people', 'double booking', 'double booked', 'double book', 'overbook', 'overbooked', 'same second', 'race', 'concurrency', 'test'],
    text: 'Never. Taking a slot is one indivisible step in the database, and a second safety rule refuses two live bookings for one slot. The receptionist can prove it with the Double-booking test on the Appointments page.',
    link: { to: '/appointments', label: 'Go to Appointments' },
  },
  {
    id: 'reschedule',
    question: 'Can I reschedule?',
    keywords: ['reschedule', 'change', 'change it', 'move my appointment', 'change time', 'change my appointment', 'different time', 'postpone'],
    text: 'Cancel the booking (the time is freed for others) and book a new time. There is no separate reschedule button.',
    link: { to: '/appointments', label: 'Go to my bookings' },
  },
  {
    id: 'cancel',
    question: 'How do I cancel an appointment?',
    keywords: ['cancel', 'cancel my appointment', 'cancelled', 'cancellation', 'remove booking', 'delete booking'],
    text: 'Open Appointments and press Cancel on a booking that has not started. The time becomes free for someone else. Patients can cancel only their own bookings.',
    link: { to: '/appointments', label: 'Go to Appointments' },
  },
  {
    id: 'double-click',
    question: 'What if I click Book twice?',
    keywords: ['click', 'click twice', 'clicked twice', 'press twice', 'twice', 'duplicate', 'retry', 'network'],
    text: 'Nothing bad happens. Each booking carries a one-time key, so a repeated click or a retry after a network error books only once.',
  },
  {
    id: 'book',
    question: 'How do I book an appointment?',
    keywords: ['book', 'booking', 'book an appointment', 'free time', 'next free', 'available time', 'availability', 'appointment', 'new appointment', 'make an appointment', 'see a doctor', 'consult'],
    text: 'Open Book, pick a doctor, a day and a free time, then press Book appointment. The receptionist also picks which patient it is for.',
    link: { to: '/book', label: 'Go to Book' },
  },

  {
    id: 'my-appointments',
    question: 'Where are my appointments?',
    keywords: ['my appointments', 'show appointments', 'show my appointments', 'my bookings', 'bookings', 'upcoming', 'schedule', 'today s appointments', 'list'],
    text: 'Open Appointments (My bookings for a patient, My appointments for a doctor). Staff see one day at a time; use the status chips to filter.',
    link: { to: '/appointments', label: 'Open Appointments' },
  },

  // The visit
  {
    id: 'arrived',
    question: 'How do I check a patient in?',
    keywords: ['check in', 'check a patient in', 'has come', 'came', 'walked in', 'checked in', 'arrive', 'arrived', 'reception', 'queue', 'waiting'],
    text: 'As the receptionist, open Appointments and press Arrived when the patient walks in. The doctor can then write their notes.',
    link: { to: '/appointments', label: 'Go to Appointments' },
  },
  {
    id: 'no-show',
    question: 'What does No-show mean?',
    keywords: ['no show', 'noshow', 'did not come', 'didn t come', 'absent', 'missed'],
    text: 'The patient did not turn up. The receptionist marks it so the record is honest. The time stays used, because it has passed.',
  },
  {
    id: 'notes',
    question: 'How does the doctor write visit notes?',
    keywords: ['write notes', 'notes', 'visit notes', 'prescription', 'prescribe', 'diagnosis', 'medicine', 'treatment', 'complete', 'done'],
    text: 'As the doctor, open My appointments and press Write notes on an Arrived patient: symptoms, diagnosis, prescription and an optional follow-up date. Saving completes the visit.',
    link: { to: '/appointments', label: 'Go to My appointments' },
  },
  {
    id: 'correction',
    question: 'Can a wrong note be changed?',
    keywords: ['wrong', 'mistake', 'edit', 'change note', 'changed', 'correct', 'correction', 'fix', 'update', 'undo', 'delete'],
    text: 'Notes are never edited or deleted. The doctor who wrote one can add a correction with a reason; it shows on top and the original stays visible underneath.',
  },
  {
    id: 'records',
    question: 'Where are the medical records?',
    keywords: ['records', 'medical records', 'my records', 'history', 'medical history', 'past visits', 'previous', 'timeline', 'report', 'reports'],
    text: 'Patients open My records. Doctors open My patients and pick someone. Each visit shows the diagnosis, prescription and follow-up date, newest first.',
    link: { to: '/records', label: 'Open records' },
  },
  {
    id: 'status',
    question: 'What do the statuses mean?',
    keywords: ['status', 'statuses', 'booked', 'colours', 'colors', 'badge', 'badges'],
    text: 'Booked: time is reserved. Arrived: the patient is at the clinic. Done: the doctor wrote notes. No-show: they did not come. Cancelled: the time was freed.',
  },
  {
    id: 'reference',
    question: 'What is the APT number?',
    keywords: ['apt', 'reference', 'reference number', 'booking number', 'number', 'id'],
    text: 'APT-20261211-ABC123 is a booking reference: the date it was made and a random code that makes it unique.',
  },

  // About the demo
  {
    id: 'sample-data',
    question: 'Is this real data?',
    keywords: ['real', 'real data', 'fake', 'sample', 'demo data', 'test data', 'dummy', 'safe', 'real patient'],
    text: 'No. Every patient, phone number and medical note is made up for this demo. Feel free to try anything.',
  },
  {
    id: 'tech',
    question: 'How was this built?',
    keywords: ['built', 'build', 'made', 'tech', 'technology', 'stack', 'mern', 'mongodb', 'react', 'node', 'express', 'code', 'source', 'github'],
    text: 'It is a MERN app: MongoDB, Express, React and Node.js. Booking and note-writing use database transactions, so they either fully happen or not at all. The README on GitHub explains the design.',
  },
  {
    id: 'mobile',
    question: 'Does it work on a phone?',
    keywords: ['mobile', 'phone', 'tablet', 'small screen', 'android', 'iphone'],
    text: 'Yes. On small screens the menu moves to the top and the time grid gets narrower.',
  },

  // The assistant and small talk
  {
    id: 'help-menu',
    question: 'What can you help with?',
    keywords: ['what can you do', 'help', 'menu', 'options', 'topics', 'commands', 'what do you know'],
    text: 'I can explain booking, cancelling, checking in, visit notes, medical records, privacy and roles, and take you to the right page.',
  },
  {
    id: 'who-are-you',
    question: 'Who are you?',
    keywords: ['who are you', 'are you', 'bot', 'robot', 'ai', 'chatgpt', 'claude', 'human', 'your name', 'real person'],
    text: 'I am the Gomti Care helper, a simple built-in guide. I am not an AI: I match your question to a list of answers, and I cannot see or change any data.',
  },
  {
    id: 'thanks',
    question: 'Thanks!',
    keywords: ['thanks', 'thank you', 'thank', 'thx', 'ty', 'appreciate', 'helpful', 'dhanyavad', 'shukriya'],
    text: ['You are welcome! Anything else?', 'Happy to help. Ask me anything else about the clinic.', 'Glad that helped!'],
  },
  {
    id: 'bye',
    question: 'Bye',
    keywords: ['bye', 'goodbye', 'good bye', 'see you', 'later', 'good night', 'that s all'],
    text: ['Bye! The Help button is always here if you need it.', 'Take care! See you at Gomti Care.'],
  },
  {
    id: 'ack',
    question: 'OK',
    keywords: ['ok', 'okay', 'cool', 'great', 'nice', 'got it', 'alright', 'fine', 'sure', 'awesome'],
    text: ['Great! What would you like to try next?', 'Good. Pick a suggested question below, or ask your own.'],
  },
  {
    id: 'greeting',
    question: 'Hello',
    keywords: ['hi', 'hello', 'hey', 'hii', 'hiya', 'namaste', 'good morning', 'good afternoon', 'good evening', 'howdy', 'yo', 'how are you'],
    text: [
      'Hello! How can I help you at Gomti Care today?',
      'Hi there! Ask me how to book, check in, or read your records.',
      'Namaste! I can explain any page and take you there. What would you like to do?',
    ],
  },
]

const FALLBACK = {
  id: 'fallback',
  text: 'Sorry, I did not catch that. I can help with booking, cancelling, check-in, visit notes, medical records and roles. Try different words, or pick a suggested question.',
}

// Lower-case, punctuation to spaces, padded so ' word ' only matches whole words.
const normalise = (s) => ` ${s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `

function resolveText(text, ctx) {
  if (typeof text === 'function') return text(ctx)
  if (Array.isArray(text)) return text[Math.floor(Math.random() * text.length)]
  return text
}

// Score = number of words matched, so a phrase like "arrived short" beats a single word like "transfer".
export function answer(question, ctx) {
  const q = normalise(question)
  let best = FALLBACK
  let bestScore = 0
  for (const topic of TOPICS) {
    const score = topic.keywords.reduce((sum, k) => (q.includes(` ${k} `) ? sum + k.split(' ').length : sum), 0)
    if (score > bestScore) {
      best = topic
      bestScore = score
    }
  }
  return { ...best, text: resolveText(best.text, ctx) }
}
