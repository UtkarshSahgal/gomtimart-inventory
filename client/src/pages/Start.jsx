import { Link } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { demoAccount } from '../auth/demo'
import { PageHead } from '../components/ui'
import Icon from '../components/Icon'

const WORDS = [
  ['Godown', 'The central warehouse. It sends stock to the stores.'],
  ['Available', 'Stock on the shelf that can still be sold.'],
  ['Held for orders', 'Stock promised to an order that has not been sent out yet.'],
  ['Transfer', 'Moving stock from one location to another, for example godown to a store.'],
]

const STEPS = [
  {
    to: '/inventory',
    title: 'Look at the stock',
    text: 'See how much of each product every location has. Rows marked Low need reordering.',
  },
  {
    to: '/orders',
    title: 'Place an order',
    text: 'Pick a store and a product. The stock is held at once, then you send it out or cancel it.',
  },
  {
    to: '/transfers',
    title: 'Move stock between locations',
    text: 'Request stock from the godown, send it, then receive it. Enter less than was sent to see "Arrived short".',
  },
  {
    to: '/ledger',
    title: 'Check the stock history',
    text: 'Every step above left a line here: who did what, when, and the stock level after it.',
  },
]

export default function Start() {
  const { user } = useAuth()
  const account = demoAccount(user.email)

  return (
    <section>
      <PageHead title="Start here" hint="A two-minute tour. Nothing you do here can break the demo." />

      <div className="card intro">
        <p>
          <strong>GomtiMart</strong> is a grocery chain with one central godown and three stores in Lucknow: Gomti Nagar,
          Indira Nagar and Aliganj. This app tracks how much stock sits at each location. It also handles customer
          orders and the stock moving between locations.
        </p>
        <p className="muted">
          The main promise: a product can never be sold twice. When an order is placed the stock is held at once, even if
          many orders arrive at the same moment.
        </p>
      </div>

      <h2>Try these four things</h2>
      <ol className="steps">
        {STEPS.map((s, i) => (
          <li key={s.to}>
            <Link to={s.to} className="step card">
              <span className="step-no">{i + 1}</span>
              <span>
                <strong>{s.title}</strong>
                <span className="muted block">{s.text}</span>
              </span>
              <Icon name="arrow" />
            </Link>
          </li>
        ))}
      </ol>

      <div className="split">
        <div className="card">
          <h2>Four words to know</h2>
          <dl className="glossary">
            {WORDS.map(([word, meaning]) => (
              <div key={word}>
                <dt>{word}</dt>
                <dd>{meaning}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="card role-card">
          <h2>You are viewing as: {account?.label ?? user.name}</h2>
          <p>{account?.can ?? 'Your account decides which buttons you see.'}</p>
          {account && (
            <p className="muted">Use the &quot;Viewing as&quot; menu at the top to see the app as another role.</p>
          )}
        </div>
      </div>
    </section>
  )
}
