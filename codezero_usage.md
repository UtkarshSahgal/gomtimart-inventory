# Code0 Usage

How the Code0 VS Code extension was used while building Gomti Care. For each task: what Code0 did, what was checked by
hand or by tests, and the final result. Nothing Code0 wrote was kept without being checked first.

| # | Task | Result |
|---|---|---|
| 1 | Find why a test failed only sometimes | Test setup fixed; tests now run in parallel safely |
| 2 | Check who can read medical notes | Found and fixed a real privacy hole |
| 3 | Explain how double booking is prevented | Confirmed safe; explanation added to the project document |
| 4 | Write realistic demo visit history | 10 new demo visits added |
| 5 | Review payments, profile editing and the help chat | 3 bugs fixed; the help chat now understands many more ways of asking |

---

## 1. Finding why a test failed only sometimes

**Problem:** The test that sends many bookings at the same moment passed when run alone, but failed when run together
with another test file. Data created at the start of the test disappeared in the middle of it.

**What I gave Code0:** the command that passes, the command that fails, what disappears, the files involved, and one
rule: do not change what the tests check.

**How Code0 helped**
- Found the cause: Jest runs test files at the same time in separate processes, and all of them used **the same test
  database**. One file's clean-up step deleted the other file's data while it was still running.
- Suggested the smallest fix: give each Jest process its own database (`gomticare_test_<process number>`), and named
  the slower alternative (run one file at a time).

**What I checked myself**
- Reproduced the failure before asking.
- Checked that the explanation fits both facts: it passes alone and fails only when files run together.
- Confirmed the fix changes only the test setup file (`server/tests/setup.js`), not the app itself.
- Ran the failing command 3 times after the fix: it passed every time. The full test suite now runs in parallel.

**Result:** fixed in one line. The booking race test can now be trusted: it fails only if the app really allows a
double booking.

---

## 2. Checking who can read medical notes

**Task:** Check the rules for reading medical records. Can a doctor read a patient they never treated? Can a patient
read someone else's file by changing the id in the web address? Write a test for any hole found.

**How Code0 helped**
- Confirmed the patient rule is safe: the server compares the id in the address with the id inside the signed login,
  so a changed id gets `403 Forbidden`.
- **Found a real hole:** for doctors, **any** appointment with the patient counted — even a cancelled one. A doctor could
  book a patient, cancel a minute later, and then read that patient's whole history, including other doctors' notes.
- Wrote a test that showed the hole (it got `200 OK` instead of `403`).
- Left the fix to me, because which appointments should count is a product decision.

**What I checked and decided**
- Ran the test and saw it fail.
- Decided that only **booked, arrived and completed** visits make someone a doctor's patient. A doctor can read the
  file before a visit, but a cancelled or missed booking gives no access.
- Put this list in one place (`CARE_STATUSES`), used both for reading records and for the doctor's patient list, so
  the two can never disagree.

**Result:** the hole is fixed, and a test makes sure it stays fixed.

---

## 3. Explaining how double booking is prevented

**Task:** Explain how the booking code and the database stop two people booking the same time, and look for any way it
could still happen.

**How Code0 helped**
- Walked through each layer: the "take it only if still free" database step, the transaction that saves the booking
  and the taken time together, and the database rule that allows only one active booking per time.
- Concluded that the app has no path to a double booking.
- Pointed out one risk outside the app: the demo-data script books times without the safety check, so running it on a
  busy live system could clash with a real booking. The database rule would then stop the script with an error, not
  create a double booking.

**What I checked myself**
- Matched each claim to the lines of code it pointed to.
- Sent 10 bookings for one time at the same moment to a local server: exactly 1 succeeded and 9 got "time taken".

**Result:** no code change needed. The explanation is in [project_doc.md](project_doc.md).

---

## 4. Writing realistic demo visit history

**Task:** Write five past visits each for the children's doctor and the skin doctor, in the demo-data format.

**How Code0 helped**
- Wrote ten visits with matching symptoms, diagnosis and medicine.
- Used the only child among the demo patients for all children's visits, including a follow-up that refers back to an
  earlier visit, so the history reads like a real one.
- Spaced the dates so no two visits for one doctor land on the same time, even with the rule that moves Sunday visits
  to Saturday.
- Warned that the medicine doses are not checked by a doctor and must not be used as medical advice.

**What I checked myself**
- Ran the demo-data script on an empty test database: all 23 past visits were saved with no clashes.
- Code style checks passed.

**Result:** all ten visits added. They are made-up demo data, not medical advice.

---

## 5. Reviewing payments, profile editing and the help chat

**Task:** Review the new payments, the profile page and the help chat for security holes, timing problems and
misunderstood questions, and suggest tests.

**How Code0 helped**
- **Payments:** found no way to change a price, pay twice or refund twice. It found two smaller issues: a rare clash
  between two receipt numbers would wrongly say "already paid", and no test tried several refunds at the same moment.
- **Profile:** confirmed that role and email cannot be changed. It found that a doctor could take another doctor's
  name, and that a patient's name was saved in two places without a transaction.
- **Help chat:** listed sentences the helper got wrong, for example:
  - "I want to cancel my appointment" was not seen as a request;
  - "I need my booking cancelled" was read as a new booking;
  - "I don't want to cancel, just book me" was read as a cancel;
  - dates and times like "25/12", "monday", "at 11", "10.30", "5 p.m." were missed, and "31 February" was accepted.

**What I checked myself**
- Wrote every suggestion as a test first and watched it fail for the reason Code0 gave.
- The test with five refunds at the same moment passed straight away: exactly one refund was saved.

**Result**
- Two staff members can no longer share a name. A patient's name is now saved in both places together, or not at all.
- A receipt-number clash now shows as an error instead of "already paid".
- The help chat now understands all the sentences above, plus reschedule and refund requests.
- All tests pass: 113 server tests and 31 help-chat tests.
- **Not fixed:** phrases like "in the evening", and other languages such as Hindi. These are listed as future work.
