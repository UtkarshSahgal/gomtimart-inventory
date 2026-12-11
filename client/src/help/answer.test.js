import { test } from 'node:test'
import assert from 'node:assert/strict'
import { answer, startersFor, TOPICS } from './answer.js'

test('a question about booking points to the Book page', () => {
  const a = answer('How do I book an appointment?')
  assert.equal(a.id, 'book')
  assert.equal(a.link.to, '/book')
})

test('matching ignores case and punctuation', () => {
  assert.equal(answer('WHAT does NO-SHOW mean??').id, 'no-show')
})

test('the topic with the most matching words wins', () => {
  assert.equal(answer('how do I cancel my appointment').id, 'cancel')
})

test('unknown questions get the fallback, which lists what it can help with', () => {
  const a = answer('what is the weather in Lucknow')
  assert.equal(a.id, 'fallback')
  assert.match(a.text, /book/i)
})

test('empty input gets the fallback', () => {
  assert.equal(answer('   ').id, 'fallback')
})

test('every topic has an id, a question, keywords and an answer, and ids are unique', () => {
  const ids = new Set()
  for (const t of TOPICS) {
    assert.ok(t.id && t.question && t.keywords.length && t.text, t.id)
    assert.ok(!ids.has(t.id), `duplicate id ${t.id}`)
    ids.add(t.id)
  }
})

test('greetings, thanks and goodbyes get a friendly reply', () => {
  assert.equal(answer('hello').id, 'greeting')
  assert.equal(answer('Good morning!').id, 'greeting')
  assert.equal(answer('thank you so much').id, 'thanks')
  assert.equal(answer('ok bye').id, 'bye')
})

test('a greeting in front of a real question answers the question', () => {
  assert.equal(answer('hi, how do I book an appointment').id, 'book')
})

test('common questions find their topic', () => {
  const cases = {
    'which doctors are there?': 'doctors',
    'why can I not book this time': 'slot-taken',
    'can two people book the same slot': 'double-booking',
    'where are my medical records': 'records',
    'can the receptionist read my notes': 'privacy',
    'which doctors can see my history': 'privacy',
    'the diagnosis was wrong, can it be changed': 'correction',
    'how do I check a patient in': 'arrived',
    'how does the doctor write a prescription': 'notes',
    'what are the clinic timings': 'hours',
    'can I reschedule': 'reschedule',
    'what if I click twice': 'double-click',
    'are you a bot?': 'who-are-you',
    'how was this built': 'tech',
    'is this real patient data': 'sample-data',
    'how do I log out': 'logout',
    'what can you do': 'help-menu',
  }
  for (const [q, id] of Object.entries(cases)) assert.equal(answer(q).id, id, q)
})

test('"what can I do" describes the current role when it is known', () => {
  const a = answer('what can I do?', { role: 'RECEPTIONIST', label: 'Receptionist', can: 'Cannot read medical notes.' })
  assert.equal(a.id, 'my-role')
  assert.match(a.text, /Receptionist/)
  assert.match(a.text, /medical notes/)
})

test('replies with several variants return one of them as text', () => {
  const a = answer('hey')
  assert.equal(typeof a.text, 'string')
  assert.ok(a.text.length > 0)
})

test("each topic's own suggested question answers with that topic", () => {
  for (const t of TOPICS) assert.equal(answer(t.question).id, t.id, t.question)
})

// --- Scoped to who is asking and where they are ---

const DOCTOR = { role: 'DOCTOR', path: '/appointments' }
const PATIENT = { role: 'PATIENT', path: '/appointments' }
const RECEPTION = { role: 'RECEPTIONIST', path: '/appointments' }

test('a doctor asking the bot to book is sent to reception or the patient’s own account', () => {
  const a = answer('make a booking for me for 12th december at 12:00 pm', DOCTOR)
  assert.equal(a.id, 'action-book')
  assert.match(a.text, /doctors cannot book/i)
  assert.match(a.text, /reception/i)
  assert.match(a.text, /12 December at 12:00 PM/)
  assert.equal(a.link, undefined)
})

test('a patient asking the bot to book is told it cannot book, and is taken to Book', () => {
  const a = answer('please book me with Dr Mehra on 12 december 12pm', PATIENT)
  assert.equal(a.id, 'action-book')
  assert.match(a.text, /cannot book for you/i)
  assert.match(a.text, /12 December at 12:00 PM/)
  assert.equal(a.link.to, '/book')
})

test('a requested time outside clinic hours is pointed out', () => {
  const a = answer('book me for 15 december at 3pm', PATIENT)
  assert.match(a.text, /closed at 3:00 PM/i)
})

test('asking how to book is still a how-to question, not a request', () => {
  assert.equal(answer('how do I book an appointment', DOCTOR).id, 'book')
})

test('only reception may take payments; a patient is told to pay at the desk', () => {
  assert.match(answer('can you take my payment', PATIENT).text, /reception desk/i)
  assert.equal(answer('record a payment for me', RECEPTION).link.to, '/appointments')
})

test('a doctor asking the bot to write notes is taken to their appointments', () => {
  const a = answer('write the notes for me', DOCTOR)
  assert.equal(a.id, 'action-notes')
  assert.equal(a.link.to, '/appointments')
})

test('anyone asking to change their phone is taken to My profile', () => {
  assert.equal(answer('change my phone number for me', RECEPTION).link.to, '/profile')
})

test('on equal matches, the topic for the current page wins', () => {
  // "list" matches both the appointments topic and the patient list topic.
  assert.equal(answer('show the list', { role: 'DOCTOR', path: '/records' }).id, 'patient-list')
  assert.equal(answer('show the list', { role: 'DOCTOR', path: '/appointments' }).id, 'my-appointments')
})

test('payments and profile questions find their topics', () => {
  assert.equal(answer('how much is the fee', PATIENT).id, 'payments')
  assert.equal(answer('where can I update my weight and height', PATIENT).id, 'profile')
})

test('starter questions follow the page and the role', () => {
  assert.ok(startersFor({ role: 'PATIENT', path: '/book' }).some((t) => t.id === 'book'))
  assert.ok(!startersFor({ role: 'PATIENT', path: '/appointments' }).some((t) => t.id === 'arrived'))
  assert.ok(startersFor({ role: 'DOCTOR', path: '/appointments' }).some((t) => t.id === 'notes'))
})
