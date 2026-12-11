import { useRef } from 'react'
import { formatDay, formatTime } from '../utils'

/**
 * A strip of days, then that day's 15-minute times. Structure adapted from the 21st.dev "Time Slot Picker"
 * (https://21st.dev/@klyv-ui/components/time-slot-picker), rebuilt in this project's plain CSS.
 *
 * Two radio groups: the day only narrows the grid, the time is the value. Taken and past times stay in the
 * grid, struck through and skipped by the arrow keys, so a busy morning reads as busy rather than short.
 */
export default function SlotPicker({ days, day, onDay, slots, value, onChange, loading }) {
  const dayRefs = useRef([])
  const slotRefs = useRef([])
  const usable = (s) => !s.isBooked && !s.isPast
  const columns = 4

  // Arrow keys move within a group, skipping anything that cannot be chosen.
  function rove(event, index, count, step, canUse, act) {
    const delta = step[event.key]
    if (delta === undefined) return
    event.preventDefault()
    for (let offset = 1; offset <= count; offset++) {
      const next = (((index + delta * offset) % count) + count) % count
      if (canUse(next)) return act(next)
    }
  }

  const freeCount = slots.filter(usable).length
  const checked = slots.findIndex((s) => s._id === value)
  const tabStop = checked >= 0 ? checked : slots.findIndex(usable)

  return (
    <div className="slot-picker" role="group" aria-label="Choose a time">
      <div className="day-strip" role="radiogroup" aria-label="Day">
        {days.map((d, i) => {
          const selected = d.date === day
          return (
            <button
              key={d.date}
              ref={(n) => (dayRefs.current[i] = n)}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={`${formatDay(d.date)}, ${d.free === 0 ? 'fully booked' : `${d.free} times free`}`}
              tabIndex={selected ? 0 : -1}
              className={`day-pill${selected ? ' selected' : ''}${d.free === 0 ? ' full' : ''}`}
              data-dow={new Date(`${d.date}T00:00:00Z`).getUTCDay()}
              onClick={() => onDay(d.date)}
              onKeyDown={(e) =>
                rove(e, i, days.length, { ArrowRight: 1, ArrowLeft: -1 }, () => true, (n) => {
                  onDay(days[n].date)
                  dayRefs.current[n]?.focus()
                })
              }
            >
              <span className="dow">{formatDay(d.date, { weekday: 'short' })}</span>
              <span className="dom">{formatDay(d.date, { day: 'numeric' })}</span>
              <span className="dot" aria-hidden="true" />
            </button>
          )
        })}
      </div>

      <div className="slot-day">
        <span id="slot-day-label">{day ? formatDay(day) : ''}</span>
        {!loading && slots.length > 0 && <span className="muted">{freeCount} free</span>}
      </div>

      {loading ? (
        <div className="slot-grid">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="skeleton slot-skeleton" />
          ))}
        </div>
      ) : freeCount === 0 ? (
        <p className="slot-empty">No times left on this day. Try another day.</p>
      ) : (
        <div className="slot-grid" role="radiogroup" aria-labelledby="slot-day-label">
          {slots.map((s, i) => {
            const isChecked = i === checked
            return (
              <button
                key={s._id}
                ref={(n) => (slotRefs.current[i] = n)}
                type="button"
                role="radio"
                aria-checked={isChecked}
                disabled={!usable(s)}
                tabIndex={i === tabStop ? 0 : -1}
                className={`slot${isChecked ? ' selected' : ''}`}
                onClick={() => onChange(s)}
                onKeyDown={(e) =>
                  rove(
                    e,
                    i,
                    slots.length,
                    { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns },
                    (n) => usable(slots[n]),
                    (n) => {
                      onChange(slots[n])
                      slotRefs.current[n]?.focus()
                    },
                  )
                }
              >
                {formatTime(s.startsAt)}
                {!usable(s) && <span className="sr-only">{s.isBooked ? ', taken' : ', past'}</span>}
              </button>
            )
          })}
        </div>
      )}
      <p className="tz-note">Times are India time (IST). Struck-through times are taken.</p>
    </div>
  )
}
