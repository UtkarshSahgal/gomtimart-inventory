import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import Icon from '../components/Icon'
import { answer, TOPICS } from './answer'

const GREETING = {
  from: 'bot',
  text: 'Hi! I can explain any part of this app and take you to the right page. Pick a question or type your own.',
}
const STARTERS = ['what-is', 'place-order', 'overselling', 'roles']
const starterTopics = STARTERS.map((id) => TOPICS.find((t) => t.id === id))

export default function HelpChat() {
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState([GREETING])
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
    const a = answer(q)
    setMessages((m) => [...m, { from: 'you', text: q }, { from: 'bot', text: a.text, link: a.link, topicId: a.id }])
    setDraft('')
  }

  // Suggest other questions than the one just answered.
  const lastId = messages.at(-1).topicId
  const suggestions = lastId ? TOPICS.filter((t) => t.id !== lastId).slice(0, 3) : starterTopics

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
