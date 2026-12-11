import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { demoAccount } from '../auth/demo'
import Icon from '../components/Icon'
import { answer, forRole, startersFor, TOPICS } from './answer'

function greeting() {
  const hour = new Date().getHours()
  const part = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  return [
    { from: 'bot', text: `${part}! I am the Gomti Care helper.` },
    {
      from: 'bot',
      text: 'I can explain any part of this app and take you to the right page. Pick a question below or type your own, for example "how do I book an appointment?"',
    },
  ]
}
// Small talk does not deserve a "next question" slot.
const SUGGESTABLE = TOPICS.filter((t) => !['thanks', 'bye', 'ack', 'greeting'].includes(t.id))

export default function HelpChat() {
  const [open, setOpen] = useState(false)
  const { user } = useAuth()
  const account = demoAccount(user.email)
  const { pathname } = useLocation()
  // Answers and suggestions are scoped to who is asking and the page they are on.
  const ctx = { role: user.role, label: account?.label ?? user.name, can: account?.can ?? '', path: pathname }
  const [messages, setMessages] = useState(greeting)
  const [draft, setDraft] = useState('')
  const listRef = useRef(null)
  const inputRef = useRef(null)

  useEffect(() => {
    if (!open) return
    listRef.current.scrollTop = listRef.current.scrollHeight
  }, [open, messages])

  useEffect(() => {
    if (open) inputRef.current.focus()
  }, [open])

  function ask(question) {
    const q = question.trim()
    if (!q) return
    const a = answer(q, ctx)
    setMessages((m) => [...m, { from: 'you', text: q }, { from: 'bot', text: a.text, link: a.link, topicId: a.id }])
    setDraft('')
  }

  // Suggest other questions than the one just answered.
  const lastId = messages.at(-1).topicId
  // Rotate through the topics so new suggestions appear after each answer.
  const asked = messages.filter((m) => m.from === 'you').length
  const others = SUGGESTABLE.filter(forRole(user.role)).filter((t) => t.id !== lastId)
  const suggestions = lastId
    ? [0, 1, 2].map((i) => others[(asked * 3 + i) % others.length])
    : startersFor(ctx)

  return (
    <div className="help">
      {open && (
        <section
          className="help-panel card"
          role="dialog"
          aria-label="Help assistant"
          onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
        >
          <header className="help-head">
            <span>
              <strong>Help</strong>
              <small className="muted block">Answers about using this app</small>
            </span>
            <button className="btn ghost small" onClick={() => setOpen(false)} aria-label="Close help">
              ✕
            </button>
          </header>

          <ol className="help-messages" ref={listRef} aria-live="polite">
            {messages.map((m, i) => (
              <li key={i} className={`msg ${m.from}`}>
                {m.text}
                {m.link && (
                  <Link to={m.link.to} className="msg-link" onClick={() => window.innerWidth < 760 && setOpen(false)}>
                    {m.link.label}
                    <Icon name="arrow" size={14} />
                  </Link>
                )}
              </li>
            ))}
          </ol>

          <div className="help-suggest" aria-label="Suggested questions">
            {suggestions.map((t) => (
              <button key={t.id} type="button" className="chip" onClick={() => ask(t.question)}>
                {t.question}
              </button>
            ))}
          </div>

          <form
            className="help-input"
            onSubmit={(e) => {
              e.preventDefault()
              ask(draft)
            }}
          >
            <label htmlFor="help-q" className="sr-only">
              Your question
            </label>
            <input
              id="help-q"
              ref={inputRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Ask a question…"
              maxLength={200}
              autoComplete="off"
            />
            <button className="btn primary" disabled={!draft.trim()}>
              Ask
            </button>
          </form>
        </section>
      )}

      <button className="help-toggle btn primary" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <Icon name="help" />
        {open ? 'Close help' : 'Need help?'}
      </button>
    </div>
  )
}
