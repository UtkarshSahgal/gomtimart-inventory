const { CLINIC_UTC_OFFSET_MINUTES } = require('../config/constants');

const OFFSET_MS = CLINIC_UTC_OFFSET_MINUTES * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

// 'YYYY-MM-DD' of the clinic's calendar day that contains `date`.
const clinicDay = (date = new Date()) => new Date(date.getTime() + OFFSET_MS).toISOString().slice(0, 10);

// The instant that clinic-local `day` (YYYY-MM-DD) at `time` (HH:MM) happens.
function clinicInstant(day, time = '00:00') {
  return new Date(Date.parse(`${day}T${time}:00Z`) - OFFSET_MS);
}

// [start, end) of a clinic calendar day, as instants.
function clinicDayRange(day) {
  const from = clinicInstant(day);
  return { from, to: new Date(from.getTime() + DAY_MS) };
}

const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

// 0 = Sunday … 6 = Saturday
const weekday = (day) => new Date(`${day}T00:00:00Z`).getUTCDay();

module.exports = { clinicDay, clinicInstant, clinicDayRange, addDays, weekday };
