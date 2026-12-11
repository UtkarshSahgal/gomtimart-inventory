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
