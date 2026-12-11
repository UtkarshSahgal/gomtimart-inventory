// Misreads the Code0 review found in the help chat's "do it for me" handling.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseWhen } from './actions.js'
import { answer } from './answer.js'

const TODAY = new Date(2026, 11, 11) // Friday 11 December 2026
const DOCTOR = { role: 'DOCTOR', path: '/appointments' }
const PATIENT = { role: 'PATIENT', path: '/appointments' }
const RECEPTION = { role: 'RECEPTIONIST', path: '/appointments' }

const day = (when) => when.date && [when.date.getFullYear(), when.date.getMonth() + 1, when.date.getDate()].join('-')

test('dates: words, numbers, weekdays and the day after tomorrow', () => {
  assert.equal(day(parseWhen('december the 12th', TODAY)), '2026-12-12')
  assert.equal(day(parseWhen('on 25/12', TODAY)), '2026-12-25')
  assert.equal(day(parseWhen('on 3/1/2027', TODAY)), '2027-1-3')
  assert.equal(day(parseWhen('12 december 2027', TODAY)), '2027-12-12')
  assert.equal(day(parseWhen('sept 3', TODAY)), '2027-9-3')
  assert.equal(day(parseWhen('day after tomorrow', TODAY)), '2026-12-13')
  assert.equal(day(parseWhen('on monday', TODAY)), '2026-12-14')
})

test('a date that does not exist is not read as one', () => {
  assert.equal(parseWhen('31 february', TODAY).date, null)
  assert.equal(parseWhen('on 31/2', TODAY).date, null)
})

test('times: with or without am/pm, dots, noon, and a bare "at 11"', () => {
  assert.equal(parseWhen('at 10:30', TODAY).minutes, 630)
  assert.equal(parseWhen('at 10.30', TODAY).minutes, 630)
  assert.equal(parseWhen('5 p.m.', TODAY).minutes, 17 * 60)
  assert.equal(parseWhen('12 noon', TODAY).minutes, 12 * 60)
  assert.equal(parseWhen('at 11', TODAY).minutes, 11 * 60)
  // Clinic hours: a bare 5 or 6 o'clock means the evening session.
  assert.equal(parseWhen('at 5:30', TODAY).minutes, 17 * 60 + 30)
})

test('everyday ways of asking count as requests', () => {
  assert.equal(answer('I want to cancel my appointment', PATIENT, TODAY).id, 'action-cancel')
  assert.equal(answer('kindly book a slot on monday', PATIENT, TODAY).id, 'action-book')
  assert.equal(answer('pls book me', PATIENT, TODAY).id, 'action-book')
})

test('the verb decides, not the first noun', () => {
  assert.equal(answer('I need my booking cancelled', PATIENT, TODAY).id, 'action-cancel')
  assert.equal(answer('can you cancel my appointment', PATIENT, TODAY).id, 'action-cancel')
})

test('"don’t cancel" is not a cancel', () => {
  assert.equal(answer("I don't want to cancel, just book me for tomorrow", PATIENT, TODAY).id, 'action-book')
})

test('rescheduling: patients and reception are told how, doctors are sent to reception', () => {
  const p = answer('please reschedule my appointment to monday', PATIENT, TODAY)
  assert.equal(p.id, 'action-reschedule')
  assert.equal(p.link.to, '/appointments')
  assert.equal(answer('can you move my appointment', PATIENT, TODAY).id, 'action-reschedule')
  assert.match(answer('please postpone this appointment', DOCTOR, TODAY).text, /reception/i)
})

test('refunds: only reception gives them; a patient is told to ask at the desk', () => {
  const p = answer('can you refund me', PATIENT, TODAY)
  assert.equal(p.id, 'action-refund')
  assert.match(p.text, /reception desk/i)
  assert.equal(answer('refund this payment for me', RECEPTION, TODAY).link.to, '/records')
})

test('questions stay questions', () => {
  assert.notEqual(answer('tell me about payments', PATIENT, TODAY).id.startsWith('action-'), true)
  assert.notEqual(answer('how much is the fee', PATIENT, TODAY).id.startsWith('action-'), true)
  assert.equal(answer('what time can you book me on monday', PATIENT, TODAY).id, 'action-book')
})
