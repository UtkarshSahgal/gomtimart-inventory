const ROLES = Object.freeze({
  RECEPTIONIST: 'RECEPTIONIST',
  DOCTOR: 'DOCTOR',
  PATIENT: 'PATIENT',
});

// The clinic runs on Indian Standard Time (UTC+05:30, no daylight saving).
const CLINIC_UTC_OFFSET_MINUTES = 330;

// Consulting hours, Monday to Saturday, 15-minute slots.
const SESSIONS = Object.freeze([
  { start: '10:00', end: '13:00' },
  { start: '17:00', end: '19:00' },
]);
const SLOT_MINUTES = 15;
const BOOKING_WINDOW_DAYS = 14;

// Consultation fee in rupees, by specialty. Set by the clinic, never by the request.
const CONSULTATION_FEES = Object.freeze({ 'General Physician': 500, Paediatrician: 600, Dermatologist: 700 });
const DEFAULT_FEE = 500;

module.exports = {
  ROLES,
  CLINIC_UTC_OFFSET_MINUTES,
  SESSIONS,
  SLOT_MINUTES,
  BOOKING_WINDOW_DAYS,
  CONSULTATION_FEES,
  DEFAULT_FEE,
};
