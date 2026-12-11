import { test } from 'node:test'
import assert from 'node:assert/strict'
import { answer, TOPICS } from './answer.js'

test('a question about placing an order points to the Orders page', () => {
  const a = answer('How do I place an order?')
  assert.equal(a.id, 'place-order')
  assert.equal(a.link.to, '/orders')
})

test('matching ignores case and punctuation', () => {
  assert.equal(answer('WHAT does HELD FOR ORDERS mean??').id, 'held')
})

test('the topic with the most matching words wins', () => {
  assert.equal(answer('transfer arrived short, fewer than sent').id, 'arrived-short')
})

test('unknown questions get the fallback, which lists what it can help with', () => {
  const a = answer('what is the weather in Lucknow')
  assert.equal(a.id, 'fallback')
  assert.match(a.text, /orders/i)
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
  assert.equal(answer('hi, how do I place an order').id, 'place-order')
})

test('common questions find their topic', () => {
  const cases = {
    'which stores are there?': 'locations',
    'why did my order fail': 'order-failed',
    'can I edit an order': 'edit-order',
    'what products do you sell': 'products',
    'what if I click twice': 'double-click',
    'can stock go negative': 'overselling',
    'are you a bot?': 'who-are-you',
    'how was this built': 'tech',
    'is this real data': 'sample-data',
    'how do I log out': 'logout',
    'can I undo something': 'undo',
    'what can you do': 'help-menu',
  }
  for (const [q, id] of Object.entries(cases)) assert.equal(answer(q).id, id, q)
})

test('"what can I do" describes the current role when it is known', () => {
  const a = answer('what can I do?', { role: 'Auditor (read-only)', can: 'Can look at everything but change nothing.' })
  assert.equal(a.id, 'my-role')
  assert.match(a.text, /Auditor/)
  assert.match(a.text, /change nothing/)
})

test('replies with several variants return one of them as text', () => {
  const a = answer('hey')
  assert.equal(typeof a.text, 'string')
  assert.ok(a.text.length > 0)
})

test("each topic's own suggested question answers with that topic", () => {
  for (const t of TOPICS) assert.equal(answer(t.question).id, t.id, t.question)
})
