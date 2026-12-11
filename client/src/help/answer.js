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
    keywords: ['what is this', 'what is gomtimart', 'about', 'app', 'gomtimart', 'purpose', 'explain', 'overview'],
    text: 'GomtiMart tracks stock at one central godown and three stores in Lucknow. It handles customer orders and stock moving between locations, and keeps a full history of every change.',
    link: { to: '/start', label: 'Open Start here' },
  },
  {
    id: 'getting-started',
    question: 'Where do I start?',
    keywords: ['where do i start', 'get started', 'getting started', 'first time', 'new here', 'tour', 'guide', 'tutorial', 'begin', 'start'],
    text: 'Open the Start here page. It explains the app in three sentences and gives you four things to try, one click each.',
    link: { to: '/start', label: 'Open Start here' },
  },
  {
    id: 'locations',
    question: 'Which stores are there?',
    keywords: ['which stores', 'stores', 'store', 'locations', 'location', 'branches', 'branch', 'godown', 'warehouse', 'gomti nagar', 'indira nagar', 'aliganj'],
    text: 'There are four locations: the Central Godown (the warehouse) and three stores in Lucknow: Gomti Nagar, Indira Nagar and Aliganj. The godown supplies the stores.',
    link: { to: '/inventory', label: 'See stock by location' },
  },
  {
    id: 'products',
    question: 'What products are there?',
    keywords: ['products', 'product', 'items', 'item', 'sku', 'skus', 'catalog', 'catalogue', 'sell', 'categories', 'category', 'atta', 'rice', 'dal', 'oil', 'tea', 'biscuits'],
    text: 'The demo has 12 everyday grocery products in five categories: Staples (atta, rice, dal, sugar, salt), Cooking Oil, Biscuits, Beverages and Household.',
    link: { to: '/inventory', label: 'Go to Stock' },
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
    id: 'no-button',
    question: "Why can't I see a button?",
    keywords: ['cant', 'can t', 'cannot', 'button', 'buttons', 'hidden', 'not allowed', 'permission', 'read only', 'disabled', 'greyed out', 'missing button'],
    text: 'Buttons only appear when your role is allowed to use them. The Auditor sees none, and a Store manager only sees them for their own store. Switch roles from the top bar.',
  },
  {
    id: 'roles',
    question: 'How do I switch roles?',
    keywords: ['role', 'roles', 'switch', 'change role', 'viewing as', 'admin', 'manager', 'store manager', 'auditor', 'order desk', 'user', 'users'],
    text: 'Use the "Viewing as" menu in the top bar. Admin can do everything, a Store manager only their own store, the Order desk handles orders, and the Auditor can only look.',
  },
  {
    id: 'login',
    question: 'Do I need a password?',
    keywords: ['password', 'sign in', 'login', 'log in', 'credentials', 'account', 'sign up', 'register'],
    text: 'Not for the demo: the Open demo button signs you in. To sign in with an email instead, use "Sign in with an account" on the first page. The demo password is in the project README.',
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

  // Orders
  {
    id: 'order-failed',
    question: 'Why did my order fail?',
    keywords: ['fail', 'failed', 'error', 'not enough', 'not enough stock', 'out of stock', 'refused', 'rejected', 'did not work', 'didn t work', 'not going through', 'not working'],
    text: 'Usually there was not enough available stock at that store. The message names the product and store. Lower the quantity, or move stock there with a transfer first.',
    link: { to: '/inventory', label: 'Check stock' },
  },
  {
    id: 'edit-order',
    question: 'Can I edit an order?',
    keywords: ['edit', 'change order', 'modify', 'update order', 'wrong order', 'wrong quantity', 'change quantity'],
    text: 'Orders cannot be edited, so the history stays honest. Cancel the order (the stock goes back on the shelf) and place a new one.',
    link: { to: '/orders', label: 'Go to Orders' },
  },
  {
    id: 'double-click',
    question: 'What if I click a button twice?',
    keywords: ['click', 'click twice', 'clicked twice', 'press twice', 'twice', 'double', 'double click', 'duplicate', 'two times', 'retry', 'clicked again', 'network'],
    text: 'Nothing bad happens. Every order carries a one-time key, so a repeated click or a retry after a network error places the order only once.',
  },
  {
    id: 'limits',
    question: 'How many products can one order have?',
    keywords: ['how many', 'limit', 'limits', 'maximum', 'max', 'minimum', 'lines'],
    text: 'An order can have up to 20 different products, and a transfer up to 50. Each quantity must be a whole number from 1 to 100,000.',
  },
  {
    id: 'place-order',
    question: 'How do I place an order?',
    keywords: ['place', 'orders', 'new order', 'place an order', 'make an order', 'create an order', 'how to order', 'buy', 'customer', 'sale'],
    text: 'Go to Orders, pick a store, add the products and quantities, then press Place order. The stock is held for the order straight away.',
    link: { to: '/orders', label: 'Go to Orders' },
  },
  {
    id: 'send-out',
    question: 'What do Send out and Cancel do?',
    keywords: ['send out', 'sent out', 'dispatch', 'dispatched', 'cancel', 'cancelled', 'deliver', 'delivered'],
    text: 'Send out means the customer has the goods: the held stock leaves the store for good. Cancel puts the held stock back on the shelf so it can be sold again.',
    link: { to: '/orders', label: 'Go to Orders' },
  },
  {
    id: 'order-number',
    question: 'What do ORD-… and TRF-… numbers mean?',
    keywords: ['order number', 'transfer number', 'ord', 'trf', 'number', 'reference'],
    text: 'ORD-20261211-ABC123 is an order and TRF-… a transfer. The middle part is the date it was created; the end is a random code that makes it unique.',
  },

  // Stock
  {
    id: 'held',
    question: 'What does "Held for orders" mean?',
    keywords: ['held', 'held for orders', 'hold', 'reserved', 'reserve', 'available'],
    text: 'Available stock can still be sold. Held stock is promised to an order that has not been sent out yet, so nobody else can buy it.',
    link: { to: '/inventory', label: 'See Stock' },
  },
  {
    id: 'stock-level',
    question: 'How much stock is left?',
    keywords: ['how much', 'how many left', 'left', 'in stock', 'stock level', 'stock levels', 'quantity', 'check stock'],
    text: 'Open the Stock page. Pick a location or category to narrow it down; Available is what can still be sold.',
    link: { to: '/inventory', label: 'Go to Stock' },
  },
  {
    id: 'overselling',
    question: 'How can I see that stock is never oversold?',
    keywords: ['oversell', 'oversold', 'overselling', 'same time', 'same second', 'concurrency', 'race', 'last item', 'negative', 'below zero', 'test'],
    text: 'Stock can never go below zero. To see it, open Orders as Admin and scroll to the Overselling test. It sets the stock to 5 and sends 10 orders at the same moment: exactly 5 succeed and 5 are refused.',
    link: { to: '/orders', label: 'Go to Orders' },
  },
  {
    id: 'receive-stock',
    question: 'How do I add stock from a supplier?',
    keywords: ['receive', 'supplier', 'delivery', 'add stock', 'inward', 'purchase', 'restock', 'new stock'],
    text: 'On the Stock page, find the product at its location and press Receive. Enter the quantity and, if you like, the invoice number.',
    link: { to: '/inventory', label: 'Go to Stock' },
  },
  {
    id: 'adjust',
    question: 'How do I fix a wrong count or damaged goods?',
    keywords: ['adjust', 'damage', 'damaged', 'broken', 'expired goods', 'count', 'correct', 'correction', 'wrong', 'wrong count', 'write off'],
    text: 'On the Stock page press Adjust next to the product. Choose "Damage write-off" to remove stock, or "Cycle count correction" to fix a count. A short note is required.',
    link: { to: '/inventory', label: 'Go to Stock' },
  },
  {
    id: 'reorder',
    question: 'What should I reorder?',
    keywords: ['reorder', 'reorder level', 'low', 'low stock', 'run out', 'running out', 'order more', 'days left', 'days until', 'runs out', 'stock last', 'suggest', 'suggested', 'report', 'reports'],
    text: 'The Reorder list shows products that are low or will run out within 7 days at the current sales rate, and how many to order. The reorder level is the stock count at which a product counts as low.',
    link: { to: '/low-stock', label: 'Open Reorder list' },
  },

  // Transfers
  {
    id: 'arrived-short',
    question: 'What does "Arrived short" mean?',
    keywords: ['arrived short', 'short', 'fewer', 'less than', 'missing', 'discrepancy', 'lost', 'stolen'],
    text: 'When receiving a transfer you enter what actually arrived. If it is less than was sent, the transfer is marked Arrived short and the missing quantity stays on record.',
    link: { to: '/transfers', label: 'Go to Transfers' },
  },
  {
    id: 'transfer',
    question: 'How do I move stock to a store?',
    keywords: ['transfer', 'transfers', 'move', 'move stock', 'send stock', 'send goods', 'request', 'between', 'on the way', 'cancel a transfer', 'cancel transfer'],
    text: 'Go to Transfers and request one: from (for example the godown), to (a store), and the products. Then press Send, and Receive once it arrives. A transfer can be cancelled until it is sent.',
    link: { to: '/transfers', label: 'Go to Transfers' },
  },

  // History and safety
  {
    id: 'undo',
    question: 'Can I undo something?',
    keywords: ['undo', 'reverse', 'revert', 'delete', 'remove', 'reset', 'start over', 'mistake', 'restore'],
    text: 'Nothing is deleted, so every step stays in the history. To reverse an order, cancel it. To fix a stock number, use Adjust on the Stock page with a note explaining why.',
  },
  {
    id: 'history',
    question: 'Where can I see who changed the stock?',
    keywords: ['history', 'ledger', 'who', 'changed', 'audit', 'trail', 'log', 'record', 'records', 'track'],
    text: 'Stock history lists every change, newest first: what happened, who did it, when, and the stock level after. Lines can never be edited or deleted.',
    link: { to: '/ledger', label: 'Open Stock history' },
  },
  {
    id: 'sample-data',
    question: 'Is this real data?',
    keywords: ['real', 'real data', 'fake', 'sample', 'demo data', 'test data', 'dummy', 'safe'],
    text: 'No, it is sample data made for this demo, including 30 days of past sales. Feel free to try anything.',
  },
  {
    id: 'tech',
    question: 'How was this built?',
    keywords: ['built', 'build', 'made', 'tech', 'technology', 'stack', 'mern', 'mongodb', 'react', 'node', 'express', 'code', 'source', 'github'],
    text: 'It is a MERN app: MongoDB, Express, React and Node.js. Stock changes use database transactions, so they either fully happen or not at all. The README on GitHub explains the design.',
  },
  {
    id: 'mobile',
    question: 'Does it work on a phone?',
    keywords: ['mobile', 'phone', 'tablet', 'small screen', 'android', 'iphone'],
    text: 'Yes. On small screens the menu moves to the top and wide tables scroll sideways.',
  },

  // The assistant and small talk
  {
    id: 'help-menu',
    question: 'What can you help with?',
    keywords: ['what can you do', 'help', 'menu', 'options', 'topics', 'commands', 'what do you know'],
    text: 'I can explain orders, stock, transfers, the reorder list, stock history and roles, and take you to the right page. Try one of the suggested questions below.',
  },
  {
    id: 'who-are-you',
    question: 'Who are you?',
    keywords: ['who are you', 'are you', 'bot', 'robot', 'ai', 'chatgpt', 'claude', 'human', 'your name', 'real person'],
    text: 'I am the GomtiMart helper, a simple built-in guide. I am not an AI: I match your question to a list of answers, and I cannot see or change any data.',
  },
  {
    id: 'thanks',
    question: 'Thanks!',
    keywords: ['thanks', 'thank you', 'thank', 'thx', 'ty', 'appreciate', 'helpful', 'dhanyavad', 'shukriya'],
    text: ['You are welcome! Anything else?', 'Happy to help. Ask me anything else about the app.', 'Glad that helped!'],
  },
  {
    id: 'bye',
    question: 'Bye',
    keywords: ['bye', 'goodbye', 'good bye', 'see you', 'later', 'good night', 'that s all', 'done'],
    text: ['Bye! The Help button is always here if you need it.', 'See you! Enjoy exploring GomtiMart.'],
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
      'Hello! How can I help you with GomtiMart today?',
      'Hi there! Ask me how to place an order, move stock or check the history.',
      'Namaste! I can explain any page and take you there. What would you like to do?',
    ],
  },
]

const FALLBACK = {
  id: 'fallback',
  text: 'Sorry, I did not catch that. I can help with orders, stock, transfers, the reorder list, stock history and roles. Try different words, or pick a suggested question.',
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
