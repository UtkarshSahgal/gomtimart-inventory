# Gomti Care — Clinic Appointment Booking with Visit Records (MERN)

A booking system for a small clinic in Lucknow with three doctors. Patients and the front desk book 15-minute slots;
doctors write visit notes that become the patient's permanent history. It makes three promises:

1. **A slot is never double-booked.** Even when many people click the same time at the same moment.
2. **Medical records are private.** A patient sees only their own file; a doctor sees only patients they have
   treated or are booked to see; the front desk sees contact details but never diagnoses.
3. **Records are never edited or deleted.** A mistake is fixed by adding a *correction* that points at the original,
   so the full history always stays visible.

**Live demo:** https://gomtimart-inventory.onrender.com · **Demo password:** `GomtiCare@Demo1` (demo data only)

(The free server sleeps when idle, so the first visit can take about 50 seconds.)

Click **Open demo** on the login page, then use the **Viewing as** menu in the top bar to switch roles.

| Role | Email | Can do |
|---|---|---|
| Receptionist | `reception@gomticare.test` | Book for any patient, mark arrived / no-show, cancel, record payments and refunds, run the double-booking test |
| Doctor (Dr. Anjali Mehra, General Physician) | `dr.mehra@gomticare.test` | See own schedule, write visit notes, add corrections, read own patients' history and the payments for their own visits |
| Doctor (Dr. Rahul Saxena, Paediatrician) | `dr.saxena@gomticare.test` | Same, for their own patients |
| Doctor (Dr. Farah Siddiqui, Dermatologist) | `dr.siddiqui@gomticare.test` | Same, for their own patients |
| Patient (Priya Sharma) | `patient@gomticare.test` | Book and cancel own visits, read own records and payments, edit name, phone, age, weight and height |

Everyone can edit their own name and phone on **My profile**.

---

## The problem

| Problem at a clinic | What goes wrong | How this app prevents it |
|---|---|---|
| Two people book the last 10:15 slot at the same time | Both get a confirmation; one is turned away at the door | The slot is claimed in **one atomic database step** (`findOneAndUpdate` with `isBooked: false`). A **unique index** on active appointments per slot is a second safety net. The loser gets `409 SLOT_TAKEN`. |
| A "Book" click is retried after a network drop | Two appointments for one visit | Booking carries an **Idempotency-Key**; a repeat returns the first answer and books nothing new |
| A receptionist or another doctor opens a patient's diagnosis | Privacy breach | Record access is checked on the server for every request: patient → own file only; doctor → only patients with an appointment with them; receptionist → `403` |
| Someone "fixes" a diagnosis by overwriting it | The original is lost, nobody knows what changed | Visit records are **append-only**: the model blocks every update and delete. A correction is a new record linked to the original |

## Features

- **One-click demo** — the **Open demo** button signs you in; the **Viewing as** menu switches between receptionist,
  doctor and patient instantly. A **Start here** page walks through the clinic in four steps.
- **Booking in three steps** — pick a doctor, pick a time, confirm. The time picker shows a 14-day strip with the
  number of free slots per day, taken times struck through, and full keyboard support (arrow keys).
- **Appointments board** — filter by date and status (Booked, Arrived, Done, No-show, Cancelled) with live counts;
  each role sees only the actions it is allowed to take.
- **Visit notes** — the doctor writes symptoms, diagnosis, prescription and a follow-up date; saving completes the visit.
- **Patient history** — a timeline of every past visit, newest first, with corrections shown next to the original.
- **Payments** — the reception desk records the consultation fee once a patient arrives (₹500 General Physician,
  ₹600 Paediatrician, ₹700 Dermatologist; cash, UPI or card). The fee is set by the clinic, never sent by the browser.
  Each payment gets a receipt number; a refund is a separate linked entry. Patients see their own payments, a doctor
  sees only payments for their own visits, reception sees everything.
- **My profile** — name and phone for everyone; patients also keep age, weight and height, which their doctors see.
- **Double-booking test (receptionist)** — fires 10 bookings at the same free slot at once and shows that exactly one
  succeeded, then undoes it.
- **Help assistant** — a "Need help?" chat that knows who is asking and which page they are on. Ask it to *do*
  something ("book me for 12 December at 12 pm") and it says whether your role can, where to do it, and whether the
  clinic is open then; a doctor is sent to reception instead. It is rule-based (keyword matching, no AI, no network
  calls), so it is free, instant and predictable.

**Design.** The interface was redesigned with the Hallmark and ui-ux-pro-max design skills: warm paper, one pharmacy
green, Schibsted Grotesk headings, Atkinson Hyperlegible body text (a typeface designed for legibility) and DM Mono for
times and receipt numbers. The booking day strip is styled like a pill organiser, one pale tint per weekday.
The slot picker and records timeline take their layout from two [21st.dev](https://21st.dev) components —
[Time Slot Picker](https://21st.dev/@klyv-ui/components/time-slot-picker) and a Timeline — rebuilt in plain CSS
with this app's colours, so no UI library was added.

## Technologies

| Layer | Choice |
|---|---|
| Database | MongoDB Atlas (replica set — needed for transactions), Mongoose 9 |
| API | Node.js 22, Express 5, Zod 4 validation, JWT in an httpOnly cookie, bcrypt |
| Security & ops | helmet, express-rate-limit, pino request logging, graceful shutdown |
| Frontend | React 19, React Router 8, Vite 8, plain CSS |
| Testing | Jest 30, Supertest, mongodb-memory-server (real MongoDB replica set in memory) |
| Quality | ESLint, Prettier, oxlint, GitHub Actions CI |
| Hosting | Render (one web service) + MongoDB Atlas |

## Architecture

```
Browser (React SPA)
   │  same origin, httpOnly cookie
   ▼
Express app (one Render service)
   ├─ /assets, /*          → built React app (client/dist)
   └─ /api/*               → helmet → rate limit → auth → role check → Zod validation → controller
                                                                               │
                             service: transaction { guarded slot claim + appointment + idempotency record }
                                                                               ▼
                                                                    MongoDB Atlas (replica set)
```

The server is split by **business area**, each folder holding its routes, validation, controller, service and model:

```
server/src/
  config/          env validation, DB connection, clinic constants (hours, slot length, booking window)
  middleware/      auth + roles, same-origin check, Zod validation, central error handler
  utils/           AppError, transactions, idempotency, clinic time (IST), append-only plugin
  modules/
    auth/          login, logout, me
    doctors/       list of doctors
    patients/      patient list (scoped by role), a patient's records
    slots/         15-minute slots, generated for the next 14 days at start-up
    appointments/  book, arrive, no-show, cancel, write notes — with a state machine
    records/       append-only VisitRecord model, corrections, access rules
    payments/      append-only Payment model, fees, refunds, who may see what
    profile/       read and edit your own details
    users/
  seed.js          idempotent demo data: doctors, patients, past visits with notes, upcoming bookings
client/src/
  pages/           Start, Book, Appointments, Records, Profile, Login
  components/      Layout, SlotPicker, NotesModal, Payments, DoubleBookingTest, Toast, shared UI
  help/            rule-based help assistant (answer.js, actions.js for "do it for me" requests, tests, HelpChat)
```

### Clinic rules

- Open **Monday to Saturday**, **10:00–13:00** and **17:00–19:00** (India time), in **15-minute** slots.
- Bookings open **14 days** ahead; past slots can't be booked.
- An appointment moves `BOOKED → ARRIVED → COMPLETED`, or `BOOKED → CANCELLED / NO_SHOW`. Anything else is refused
  with `409 INVALID_TRANSITION`. Cancelling frees the slot for someone else.

### Data model

| Collection | Key fields | Indexes |
|---|---|---|
| `slots` | doctor, startsAt, isBooked | **unique** (doctor, startsAt) |
| `appointments` | appointmentNo, slot, doctor, patient, startsAt, reason, status, active, history | **unique** slot where `active: true`; (doctor, startsAt); (patient, startsAt) |
| `visitrecords` | patient, doctor, appointment, symptoms, diagnosis, prescription, followUpDate, isCorrection, corrects | **unique** appointment where `isCorrection: false`; (patient, createdAt) |
| `payments` | receiptNo, kind (PAYMENT/REFUND), appointment, patient, doctor, amount, method, refundOf, reason | **unique** appointment where `kind: PAYMENT`; **unique** refundOf where `kind: REFUND`; (patient, createdAt) |
| `patients` | name, phone, age, gender, weightKg, heightCm | **unique** phone |
| `users` | email, role, phone, specialty (doctors), patient (patient logins) | **unique** email |
| `idempotencyrecords` | key, scope, requestHash, status, response | **unique** key, TTL 24 h |

### API

Booking, writing notes, adding a correction, recording a payment and refunding require an `Idempotency-Key` header.
A write whose `Origin` header names another website is refused with `403 CROSS_SITE_REQUEST`. Status changes (arrive, no-show,
cancel) only apply to an appointment in the right status, so a repeat changes nothing and returns `409`. Errors always
look like `{ "error": { "code", "message", "details?" } }`.

| Method & path | Who | What |
|---|---|---|
| `POST /api/auth/login` · `POST /api/auth/logout` · `GET /api/auth/me` | anyone / logged in | Session |
| `GET /api/doctors` | all roles | Doctors and specialties |
| `GET /api/slots/summary?doctor` | all roles | Free slots per day for the next 14 days |
| `GET /api/slots?doctor&date` | all roles | One day's slots (taken or free — never who booked them) |
| `GET /api/appointments?date&status` | all roles, scoped | Receptionist: all · doctor: own · patient: own |
| `POST /api/appointments` | receptionist, patient | Book (`409 SLOT_TAKEN` if someone got there first) |
| `POST /api/appointments/:id/arrive` · `/no-show` | receptionist | Check in / mark missed |
| `POST /api/appointments/:id/cancel` | receptionist, the patient | Cancel and free the slot |
| `POST /api/appointments/:id/record` | the treating doctor | Write visit notes and complete the visit |
| `POST /api/records/:id/correction` | the doctor who wrote the record | Add a linked correction |
| `POST /api/appointments/:id/payment` | receptionist | Record the fee (`{ method }`; 409 `ALREADY_PAID` or `NOT_READY_FOR_PAYMENT`) |
| `POST /api/payments/:id/refund` | receptionist | Refund a payment (`{ reason }`; 409 `ALREADY_REFUNDED`) |
| `GET /api/patients/:id/payments` | the patient, their doctors (own visits only), receptionist | Payment history |
| `GET /api/profile` · `PATCH /api/profile` | logged in | Your own details |
| `GET /api/patients` | all roles, scoped | Receptionist: all (contact only) · doctor: own patients · patient: self |
| `GET /api/patients/:id/records` | the patient, their doctors | Visit history (`403` for everyone else) |

## Setup and installation

**You need:** Node.js 22+, a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster (M0 is fine — it is a replica
set, which transactions need).

```bash
git clone https://github.com/UtkarshSahgal/gomti-care.git
cd gomti-care
npm install --prefix server
npm install --prefix client
cp server/.env.example server/.env
```

Fill in `server/.env`:

| Variable | Value |
|---|---|
| `MONGODB_URI` | Atlas → Connect → Drivers. Add the database name before `?`, e.g. `...mongodb.net/gomticare?retryWrites=true&w=majority` |
| `JWT_SECRET` | 32+ random characters: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `SEED_PASSWORD` | Password for the demo users (8+ characters) |

In Atlas → **Network Access**, allow your current IP.

## Running the application

```bash
npm run seed --prefix server   # 3 doctors, 8 patients, 23 past visits with notes and payments, 4 upcoming bookings (safe to re-run)
npm run dev --prefix server    # API on http://localhost:5000
npm run dev --prefix client    # app on http://localhost:5173 (calls to /api are proxied to :5000)
```

**Tests** (no Atlas needed — they start a real MongoDB replica set in memory):

```bash
npm test --prefix server       # 113 tests in 10 files, run in parallel
npm test --prefix client       # 31 tests for the help assistant (topics, role and page scope, date parsing)
```

What they cover: login and roles; booking, past slots and taken slots; **10 simultaneous bookings for one slot →
exactly 1 succeeds**; the unique index stopping a second active appointment even if the first guard is bypassed;
cancel frees the slot; idempotent replay; every allowed and forbidden status change; who may read which records;
a cancelled booking never opens a patient's history to a doctor; notes only by the treating doctor; corrections only by the author; 12 ways of trying to edit or delete a visit record;
one payment per visit even with 5 desks clicking at once; refunds; who may see which payments; profile rules;
cross-site writes refused; security headers and cookie flags; bad ids and bad input returning 4xx instead of 500.

### Deploying to Render

1. Push this repo to GitHub.
2. Render → **New → Blueprint** → pick the repo. `render.yaml` creates the service.
3. Set `MONGODB_URI` when asked. `JWT_SECRET` is generated for you.
4. In Atlas → Network Access, add `0.0.0.0/0` (Render's outbound IPs change on the free plan; access still needs the
   database password).
5. Seed the Atlas database once from your machine: `SEED_PASSWORD=GomtiCare@Demo1 npm run seed --prefix server`
   (with your `.env` pointing at the same Atlas database).

The free plan sleeps after 15 minutes idle; the first request then takes about 50 seconds.

## Screenshots

All taken from the live demo.

| | |
|---|---|
| ![Login page with one-click demo](docs/screenshots/login.jpg) | ![Booking: choose a doctor, a day and a free time](docs/screenshots/book.jpg) |
| **Login** — one click opens the demo | **Book** — doctor, day strip, free and taken times |
| ![Reception's appointments board](docs/screenshots/appointments.jpg) | ![A patient's visit history with a correction](docs/screenshots/visit-history.jpg) |
| **Appointments** — the day's bookings with status filters | **Visit history** — notes and corrections, newest first |
| ![A patient's payment history](docs/screenshots/payments.jpg) | ![Help chat telling a doctor to ask reception](docs/screenshots/help-chat.jpg) |
| **Payments** — receipts and total paid | **Help chat** — a doctor asking to book is sent to reception |

## AI development experience — Code0

The Code0 VS Code extension was used throughout development: to debug, to review security and privacy, to explain
existing code and to write test data. Every suggestion was checked by hand or by a test before it was kept.
**[codezero_usage.md](codezero_usage.md)** gives the details of each task.

| # | Task | How Code0 helped | Result |
|---|---|---|---|
| 1 | Debugging a test that failed only sometimes | Found that parallel test files shared one database and wiped each other's data | One-line fix: a separate test database per test process |
| 2 | Privacy review of medical records | Found that a cancelled booking still let a doctor read the patient's history, and wrote the failing test | Fixed with one shared list of statuses that count |
| 3 | Explaining double-booking protection | Walked through each layer and looked for gaps | Confirmed safe; 10 bookings at once gave exactly 1 success |
| 4 | Writing demo visit history | Wrote 10 realistic visits that fit the clinic rules | Added to the demo data |
| 5 | Reviewing payments, profile and help chat | Found 3 bugs and a list of misread help-chat sentences | Each one fixed test-first |

## Known limitations

- **Fixed clinic hours.** Opening hours, slot length and the three doctors are set in code and the seed; there is no
  admin screen for schedules, leave or holidays.
- **No online payment.** Payments are recorded at the desk; there is no card gateway, and refunds are always the full
  amount.
- **No reminders.** No SMS or e-mail is sent; the patient sees upcoming visits when they log in.
- **Seeded history is synthetic.** Past visits and their notes are inserted directly by the seed script so the
  timeline has data. Every visit recorded in the app afterwards goes through the normal rules.
- **Sessions cannot be revoked early.** A login lasts 8 hours; disabling a user takes effect when the token expires.
- **No self sign-up.** Patients and staff are created by the seed script.
- **Rate limits are per server instance** (kept in memory). Running several instances would need a shared store such
  as Redis.
- **Free hosting.** Render free sleeps when idle; Atlas M0 has shared CPU and a 512 MB limit — fine for a demo, not for
  a real hospital.

## Future work

- **A real AI model behind the help chat.** Today the helper matches keywords. A language model would understand free
  wording ("in the evening", typos, Hindi and Hinglish) and could answer from the user's own data. It must stay
  read-only and see only what that user's role may see, with the same server checks, and it should hand off to the desk
  when unsure. It must never give medical advice.
- **Smarter date and time reading** until then: "in the evening", "next week", and the date fixed to Indian time
  instead of the device's clock.
- **Case-insensitive staff names**, so "dr. farah siddiqui" counts as the same name as "Dr. Farah Siddiqui".
- **Admin screens** for doctors, schedules, leave and holidays.
- **Online payments and part refunds** through a payment gateway.
- **SMS or e-mail reminders** sent through a queue.
- **Revocable sessions:** short-lived access tokens with refresh tokens.
- **Ready for real patients:** a DPDP Act compliance review, consent capture, a log of every record read, a
  least-privilege Atlas user with an IP allow-list, backups, encryption at rest, an outside security audit, uptime
  alerts, and paid hosting (Redis for rate limits once there are several instances).

See **[project_doc.md](project_doc.md)** for how the app handles heavy traffic, harmful input and failures.
