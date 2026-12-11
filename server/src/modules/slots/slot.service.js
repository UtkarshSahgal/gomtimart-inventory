const { SESSIONS, SLOT_MINUTES, BOOKING_WINDOW_DAYS, ROLES } = require('../../config/constants');
const { clinicDay, clinicInstant, clinicDayRange, addDays, weekday } = require('../../utils/clinicTime');
const { User } = require('../users/user.model');
const { Slot } = require('./slot.model');

// Start times of every slot on a clinic day ('HH:MM'), or none on Sundays.
function slotTimes(day) {
  if (weekday(day) === 0) return [];
  const times = [];
  for (const { start, end } of SESSIONS) {
    const [sh, sm] = start.split(':').map(Number);
    const [eh, em] = end.split(':').map(Number);
    for (let m = sh * 60 + sm; m < eh * 60 + em; m += SLOT_MINUTES) {
      times.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
    }
  }
  return times;
}

// Makes sure every doctor has slots for today and the next BOOKING_WINDOW_DAYS days.
// Idempotent (upsert on the unique doctor+time index), so it is safe to run on every server start.
async function ensureSlots({ from = clinicDay(), days = BOOKING_WINDOW_DAYS } = {}) {
  const doctors = await User.find({ role: ROLES.DOCTOR }).select('_id').lean();
  const ops = [];
  for (let i = 0; i <= days; i++) {
    const day = addDays(from, i);
    for (const time of slotTimes(day)) {
      const startsAt = clinicInstant(day, time);
      for (const d of doctors) {
        ops.push({
          updateOne: {
            filter: { doctor: d._id, startsAt },
            update: { $setOnInsert: { doctor: d._id, startsAt, isBooked: false } },
            upsert: true,
          },
        });
      }
    }
  }
  if (ops.length) await Slot.bulkWrite(ops, { ordered: false });
  return ops.length;
}

// A doctor's slots for one clinic day. Who booked a slot is never exposed here.
async function list({ doctor, date }) {
  const { from, to } = clinicDayRange(date);
  const now = Date.now();
  const slots = await Slot.find({ doctor, startsAt: { $gte: from, $lt: to } })
    .sort({ startsAt: 1 })
    .select('startsAt isBooked')
    .lean();
  return slots.map((s) => ({ ...s, isPast: s.startsAt.getTime() <= now }));
}

// Free future slots per clinic day for one doctor, from today to the end of the booking window.
async function summary({ doctor }) {
  const now = new Date();
  const { to } = clinicDayRange(addDays(clinicDay(now), BOOKING_WINDOW_DAYS));
  const slots = await Slot.find({ doctor, isBooked: false, startsAt: { $gt: now, $lt: to } })
    .select('startsAt')
    .lean();
  const free = new Map();
  for (const s of slots) free.set(clinicDay(s.startsAt), (free.get(clinicDay(s.startsAt)) ?? 0) + 1);
  const days = [];
  for (let i = 0; i <= BOOKING_WINDOW_DAYS; i++) {
    const date = addDays(clinicDay(now), i);
    if (weekday(date) !== 0) days.push({ date, free: free.get(date) ?? 0 });
  }
  return days;
}

module.exports = { ensureSlots, list, summary, slotTimes };
