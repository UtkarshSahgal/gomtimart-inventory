# Gomti Care — Project Document

This document explains, in plain words, how Gomti Care stays correct, safe and running. Each point names the file or
test that proves it, so anyone can check it.

**Gomti Care** is a booking app for a small clinic with three doctors. Patients and the front desk book 15-minute
appointments, doctors write visit notes, and the front desk records payments.

---

## 1. Two people can never get the same appointment time

This is the most important rule of the app.

| What could go wrong | How the app stops it | Proof |
|---|---|---|
| Two people click the same free time at the same moment | The app asks the database to "mark this time as taken **only if it is still free**" in one single step. The database lets only one request succeed; the other gets the message "someone just took this time" (`409 SLOT_TAKEN`). | `appointment.service.js` (`book`); `tests/race.test.js` sends 10 bookings at once and checks that exactly 1 succeeds |
| A bug somewhere skips the check above | A second lock in the database itself: a **unique index** allows only one active appointment per time. Cancelled bookings don't count, so the time can be booked again. | `appointment.model.js`; race test "the database itself refuses a second live appointment" |
| The app crashes halfway through a booking | Taking the time and saving the appointment happen together in one **transaction** (all steps happen, or none do). | `utils/transaction.js` |
| The internet drops and "Book" is sent twice | Every booking carries a one-time **Idempotency-Key** (a random id). If the same key comes again, the app returns the first answer and books nothing new. | `utils/idempotency.js`; replay tests |
| Two staff press "Arrived" at the same moment | A status change only works if the appointment is still in the expected status, so the second click gets `409` and changes nothing. | `appointments.test.js` |
| An appointment jumps to a wrong status (for example from Cancelled back to Booked) | Only these moves are allowed: Booked → Arrived → Completed, or Booked → Cancelled / No-show. Anything else is refused (`409 INVALID_TRANSITION`). | `appointment.stateMachine.js`; `appointmentStateMachine.test.js` |

## 2. Records and payments can never be changed or deleted

| Rule | How | Proof |
|---|---|---|
| Medical notes are permanent | A visit record can only be **added**. Every way of editing or deleting it is blocked in the code. A mistake is fixed by adding a **correction** that points to the original, so the full history stays visible. Only the doctor who wrote a record can correct it. | `utils/appendOnly.js`, `visitRecord.model.js`; `tests/visitRecord.model.test.js` tries 12 ways to change a record |
| Payments are permanent | Payments follow the same rule. A refund is a new entry linked to the payment. Each visit can be paid once, and each payment refunded once. | `payment.model.js`; `tests/payments.test.js` |

## 3. Privacy and security

| Risk | How the app protects against it |
|---|---|
| **Someone reads another person's medical notes** | The server checks every request. A patient sees only their own file. A doctor sees only patients who have a booked, arrived or completed visit with them; a cancelled booking does not count. The front desk never sees medical notes. |
| **Someone changes the price of a visit** | The fee comes from the server (based on the doctor), never from the browser. A request that sends its own amount is refused. Only the front desk can record payments and refunds. |
| **Someone edits another person's profile, or gives themselves a higher role** | The profile page only ever edits the logged-in person. Fields like role and email are refused. Phone, age, weight and height are checked on the server. |
| **Someone books or cancels for another patient** | A patient's booking always uses the id from their own login, not from the request. A patient can cancel only their own bookings. |
| **A stolen login** | The login is kept in an **httpOnly cookie** (page scripts cannot read it), sent only over HTTPS, and it expires after 8 hours. |
| **A harmful website sends requests using the user's login (CSRF)** | The cookie is not sent by browsers on requests from other websites, and the server also refuses any change request that comes from another website (`403 CROSS_SITE_REQUEST`). |
| **Guessing passwords** | After 10 failed logins from one address in 15 minutes, further tries are blocked. Passwords are stored only as **bcrypt hashes** (scrambled, cannot be turned back). |
| **Finding out which emails have accounts** | A wrong password and an unknown email give the same message and take the same time. |
| **Harmful or broken input** | Every input is checked against a strict **Zod schema** (a list of allowed fields and types) before use. Database tricks such as `{ "$gt": "" }` are refused. Requests larger than 100 KB are refused. |
| **Error messages leaking details** | In production, a server error shows only a general message; details go to the server log. |
| **Secrets in the code** | The database password and login secret are only in environment settings, never in the code. `.env` is not uploaded to GitHub. |

## 4. Heavy traffic

| Concern | How it is handled |
|---|---|
| Many people booking at once | Extra requests get a quick "time taken" answer; a double booking is still impossible. |
| Slow searches as data grows | Every frequent search has a database **index** (like a book's index). |
| Very large replies | A day has at most 20 times per doctor, and lists are capped at 300 rows. |
| Floods of requests | Each address may send 300 requests per 15 minutes; more get `429 Too Many Requests` before any database work. |
| More servers | The server keeps no login state in memory, so more copies can run side by side. |

## 5. Staying up

| Problem | What happens |
|---|---|
| An error in one request | One central error handler turns it into a clear error reply. The server keeps running. |
| Missing or wrong settings | The server checks its settings at start-up and stops with a clear message. |
| Database not reachable | The server stops after 10 seconds, and the hosting service restarts it. |
| A new version is deployed | The server finishes the requests in progress, then closes cleanly. |
| Monitoring | `GET /api/health` tells the hosting service the app is alive. Every request is logged. |

## 6. Code quality and testing

- **Structure:** the server code is grouped by topic: appointments, records, payments, profile and so on. Each folder
  holds its routes, input checks, logic and data model.
- **Tests:** 113 server tests run against a real MongoDB database in memory, plus 31 tests for the help chat.
- **Automatic checks:** on every push to GitHub, the code style, all tests, the build and a check for known
  security problems in dependencies run automatically.
- **Clear errors:** every error has the same shape, `{ error: { code, message } }`, with a fixed code such as
  `SLOT_TAKEN`.

## 7. Security checklist

| Item | Status |
|---|---|
| Hide API keys | No keys in the code or the browser. Secrets live only in environment settings. |
| Secure the database | The database needs a username and password. For real use: a limited database user, an IP allow-list and backups. |
| Enforce HTTPS | The hosting service only serves HTTPS; the login cookie is HTTPS-only. |
| Validate forms on the server | Every input is checked on the server, not only in the browser. |
| Protect against XSS | React escapes all text, and a Content-Security-Policy allows scripts only from this site. |
| Lock down admin routes | There is no admin panel. Every staff action checks the role on the server. |
| Safe database queries | MongoDB has no SQL. Inputs are checked first, so database tricks are refused. |
| Check environment settings | Checked at start-up; the server will not start with a missing or weak secret. |
| Rate limiting | 10 failed logins and 300 requests per 15 minutes per address. |
| Restrict CORS | No other website can read the app's replies. |
| Security headers | Added with `helmet` (CSP, HSTS and others). |
| Secure session cookies | httpOnly, HTTPS-only, SameSite, 8-hour expiry. |
| CSRF | Blocked by the cookie setting plus the same-website check. |
| Debug mode off in production | Yes; errors show no internal details. |
| Vulnerable dependencies | `npm audit` finds 0 known problems. |
| Unused packages | Removed. |
| Exposed files | Only the built app is served; no source code or `.env`. |

## 8. Limits today and future work

| Limit today | What would fix it |
|---|---|
| The help chat matches keywords only (no Hindi, no "in the evening") | A real AI model behind the chat. It must only read data the user is allowed to see, hand over to the front desk when unsure, and never give medical advice. |
| Staff-name check is case-sensitive; the chat uses the device's clock for dates | Compare names without case; compute dates in India time. |
| Clinic hours and doctors are fixed in the code | Admin screens for schedules, leave and holidays. |
| Payments are recorded at the desk only; refunds are always the full amount | An online payment gateway and part refunds. |
| No reminders | SMS or e-mail reminders. |
| A login cannot be ended early (it lasts 8 hours) | Short logins that renew automatically. |
| Request limits are counted per server | A shared counter (Redis) when running several servers. |
| Free hosting sleeps when idle and has little capacity | Paid hosting and a larger database with backups. |
| Real patient data has legal duties | Follow India's DPDP Act: patient consent, a log of every record read, a limited database user, encryption, backups and an outside security review. |
