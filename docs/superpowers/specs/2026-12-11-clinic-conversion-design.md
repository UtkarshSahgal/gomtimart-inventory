# Gomti Care Clinic: converting GomtiMart into appointment booking (design)

**Status:** approved by the user in chat on 2026-12-11. This is the trimmed, 1-day scope, built in the same repo.

## Why

The inventory domain was hard to explain to people who have never run a shop. Everyone has booked a doctor's
appointment, so the same engineering ideas (no double-booking under concurrency, records that can never be edited,
role-based access) become easy to understand.

## Scope

**In:**
- 3 roles: **Receptionist**, **Doctor**, **Patient**.
- Ready-made 15-minute slots (10:00–13:00 and 17:00–19:00 IST, Monday–Saturday, the next 14 days). They are topped
  up automatically when the server starts.
- **Book** a slot. A patient books for themselves; the receptionist books for any patient. A slot can be taken only
  once, even when many people press Book at the same second.
- **Appointment status:** Booked → Arrived → Completed. Booked can also go to No-show or Cancelled. Cancelling frees
  the slot again.
- **Visit records (past records):** for an Arrived appointment, the doctor writes symptoms, diagnosis, prescription
  and an optional follow-up date. This completes the appointment. Records can never be edited or deleted; the doctor
  who wrote one can add a correction, which is a new record that points to the old one.
- **Privacy:**
  - A patient sees only their own records.
  - A doctor sees records only for patients they have had an appointment with.
  - The receptionist cannot read records at all.
- The UI keeps the one-click demo, the role switcher, Start here and the help bot, all rewritten for the clinic.
  It also adds a live "double-booking test" for the receptionist.

**Out (trimmed):**
- rescheduling (cancel and book again instead);
- editing doctor availability;
- an admin role;
- reminders and search.

## Reused from GomtiMart

- auth (JWT cookie, login limiter);
- `runInTransaction`;
- Idempotency-Key handling;
- the error handler and Zod validation;
- the append-only model hooks;
- the test harness (in-memory replica set, one database per worker);
- CI, the Render blueprint, and the client shell (layout, demo login, help bot, modal, hooks).

## Double-booking defence (two layers)

1. The slot is claimed with one atomic update: `Slot.findOneAndUpdate({ _id, isBooked: false, startsAt: { $gt: now } }, { isBooked: true })`.
   Only one request can match.
2. A unique partial index on `Appointment.slot` where `active: true`. Even a bug elsewhere could not create two
   live appointments for one slot.

## UI

21st.dev components are used as a structure reference only (date strip, slot grid, timeline, stat cards). They are
rebuilt in the project's own plain CSS and tokens, with no Tailwind or new dependencies.
