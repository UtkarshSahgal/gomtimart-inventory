import { test } from 'node:test'
import assert from 'node:assert/strict'
import { answer, TOPICS } from './answer.js'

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
  const a = answer('what can I do?', { role: 'Receptionist', can: 'Cannot read medical notes.' })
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
