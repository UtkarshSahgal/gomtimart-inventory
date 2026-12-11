// Rule-based help: picks the topic whose keywords best match the question. No AI and no network calls,
// so it always answers the same way and costs nothing to run.
export const TOPICS = [
  {
    id: 'what-is',
    question: 'What is this app?',
    keywords: ['what is this', 'about', 'app', 'gomtimart', 'purpose', 'start', 'begin'],
    text: 'GomtiMart tracks stock at one central godown and three stores in Lucknow. It handles customer orders and stock moving between locations, and keeps a full history of every change.',
    link: { to: '/start', label: 'Open Start here' },
  },
  {
    id: 'roles',
    question: 'How do I switch roles?',
    keywords: ['role', 'roles', 'switch', 'viewing as', 'admin', 'manager', 'auditor', 'order desk', 'user', 'login', 'log in'],
    text: 'Use the "Viewing as" menu in the top bar. Admin can do everything, a Store manager only their own store, the Order desk handles orders, and the Auditor can only look.',
  },
  {
    id: 'place-order',
    question: 'How do I place an order?',
    keywords: ['place', 'order', 'new order', 'place an order', 'buy', 'customer'],
    text: 'Go to Orders, pick a store, add the products and quantities, then press Place order. The stock is held for the order straight away.',
    link: { to: '/orders', label: 'Go to Orders' },
  },
  {
    id: 'send-out',
    question: 'What do Send out and Cancel do?',
    keywords: ['send out', 'sent out', 'dispatch', 'dispatched', 'cancel', 'cancelled', 'deliver'],
    text: 'Send out means the customer has the goods: the held stock leaves the store for good. Cancel puts the held stock back on the shelf so it can be sold again.',
    link: { to: '/orders', label: 'Go to Orders' },
  },
  {
    id: 'held',
    question: 'What does "Held for orders" mean?',
    keywords: ['held', 'held for orders', 'hold', 'reserved', 'reserve', 'available'],
    text: 'Available stock can still be sold. Held stock is promised to an order that has not been sent out yet, so nobody else can buy it.',
    link: { to: '/inventory', label: 'See Stock' },
  },
  {
    id: 'overselling',
    question: 'How can I see that stock is never oversold?',
    keywords: ['oversell', 'oversold', 'overselling', 'same time', 'same second', 'concurrency', 'race', 'last item', 'test'],
    text: 'As Admin, open Orders and scroll to the Overselling test. It sets the stock to 5 and sends 10 orders at the same moment: exactly 5 succeed and 5 are refused.',
    link: { to: '/orders', label: 'Go to Orders' },
  },
  {
    id: 'receive-stock',
    question: 'How do I add stock from a supplier?',
    keywords: ['receive', 'supplier', 'delivery', 'add stock', 'inward', 'purchase', 'arrived from supplier'],
    text: 'On the Stock page, find the product at its location and press Receive. Enter the quantity and, if you like, the invoice number.',
    link: { to: '/inventory', label: 'Go to Stock' },
  },
  {
    id: 'adjust',
    question: 'How do I fix a wrong count or damaged goods?',
    keywords: ['adjust', 'damage', 'damaged', 'broken', 'expired', 'count', 'correct', 'correction', 'wrong'],
    text: 'On the Stock page press Adjust next to the product. Choose "Damage write-off" to remove stock, or "Cycle count correction" to fix a count. A short note is required.',
    link: { to: '/inventory', label: 'Go to Stock' },
  },
  {
    id: 'transfer',
    question: 'How do I move stock to a store?',
    keywords: ['transfer', 'transfers', 'move', 'godown', 'send stock', 'request', 'between'],
    text: 'Go to Transfers and request one: from (for example the godown), to (a store), and the products. Then press Send, and Receive once it arrives.',
    link: { to: '/transfers', label: 'Go to Transfers' },
  },
  {
    id: 'arrived-short',
    question: 'What does "Arrived short" mean?',
    keywords: ['arrived short', 'short', 'fewer', 'less than', 'missing', 'discrepancy', 'lost'],
    text: 'When receiving a transfer you enter what actually arrived. If it is less than was sent, the transfer is marked Arrived short and the missing quantity stays on record.',
    link: { to: '/transfers', label: 'Go to Transfers' },
  },
  {
    id: 'reorder',
    question: 'What should I reorder?',
    keywords: ['reorder', 'low', 'low stock', 'run out', 'running out', 'order more', 'days left', 'suggest'],
    text: 'The Reorder list shows products that are low or will run out within 7 days at the current sales rate, and how many to order.',
    link: { to: '/low-stock', label: 'Open Reorder list' },
  },
  {
    id: 'history',
    question: 'Where can I see who changed the stock?',
    keywords: ['history', 'ledger', 'who', 'changed', 'audit', 'trail', 'log', 'record'],
    text: 'Stock history lists every change, newest first: what happened, who did it, when, and the stock level after. Lines can never be edited or deleted.',
    link: { to: '/ledger', label: 'Open Stock history' },
  },
  {
    id: 'no-button',
    question: "Why can't I see a button?",
    keywords: ['cant', 'can t', 'cannot', 'button', 'hidden', 'not allowed', 'permission', 'read only', 'disabled'],
    text: 'Buttons only appear when your role is allowed to use them. The Auditor sees none, and a Store manager only sees them for their own store. Switch roles from the top bar.',
  },
]

const FALLBACK = {
  id: 'fallback',
  text: 'Sorry, I did not catch that. I can help with orders, stock, transfers, the reorder list, stock history and roles. Try one of the suggested questions.',
}

// Lower-case, punctuation to spaces, padded so ' word ' only matches whole words.
const normalise = (s) => ` ${s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `

// Score = number of words matched, so a phrase like "arrived short" beats a single word like "transfer".
export function answer(question) {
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
  return best
}
